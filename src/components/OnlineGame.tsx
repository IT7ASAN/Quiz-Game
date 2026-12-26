import { useCallback, useEffect, useRef, useState } from 'react';
import type { PeerSession, RosterEntry, RoomConfig } from '../net/peer';
import type { CategoryId, Question } from '../types';
import { questionsDB } from '../data/questions';
import { useAuth } from '../auth/AuthContext';
import { createDeck, drawQuestions } from '../game/engine';
import {
    playCorrectSound,
    playStartSound,
    playTimeOutSound,
    playWinSound,
    playWrongSound,
} from '../audio';
import type { OnlineMeta } from './OnlineSetup';
import { setRoomStatus } from '../lib/rooms';

const QUESTION_TIME = 30;
const REVEAL_MS = 2600;
const MAX_PLAYERS = 8;

interface Answer {
    option: string;
    elapsedMs: number;
}

interface Score {
    score: number;
    correct: number;
    wrong: number;
}

interface TeamLine {
    id: string;
    name: string;
    score: number;
    members: string[];
}

interface StandingLine extends TeamLine {
    correct: number;
    wrong: number;
    accuracy: number;
    playerStats: { id: string; name: string; score: number; correct: number; wrong: number }[];
}

interface PlayerLine {
    id: string;
    name: string;
    team: string;
    score: number;
    correct: number;
    wrong: number;
    left?: boolean;
}

interface WatchFeed {
    id: string;
    name: string;
    qid: number;
    question: string;
    options: string[];
    chosen: string | null;
    correctAnswer: string;
    isCorrect: boolean | null;
}

interface DealtQuestion {
    question: string;
    options: string[];
    difficulty: Question['difficulty'];
}

interface Props {
    session: PeerSession;
    role: 'host' | 'guest';
    myName: string;
    category: CategoryId;
    questionCount: number;
    roomCode: string;
    meta?: OnlineMeta;
    onExit: () => void;
}

type Phase = 'asking' | 'locked' | 'reveal' | 'ended';

const LETTERS = ['أ', 'ب', 'ج', 'د'];
const DIFF: Record<Question['difficulty'], string> = {
    easy: 'سهل',
    medium: 'متوسط',
    hard: 'صعب',
};

function speedBonus(elapsedMs: number): number {
    return Math.max(0, 5 - Math.floor(elapsedMs / 3000));
}

interface PlayerState {
    id: string;
    name: string;
    team: string;
    teamName: string;
    isHost: boolean;
    deck: Question[];
    score: Score;
    answer: Answer | null;
    left: boolean;
}

const emptyScore = (): Score => ({ score: 0, correct: 0, wrong: 0 });

export default function OnlineGame({
    session,
    role,
    myName,
    category,
    questionCount,
    roomCode,
    meta,
    onExit,
}: Props) {
    const isHost = role === 'host';
    const { profile } = useAuth();
    const myAvatar =
        profile?.avatar_url && myName === (profile.display_name || profile.username)
            ? profile.avatar_url
            : null;

    const config: RoomConfig =
        session.config ??
        meta?.config ??
        { format: 'ffa', teamCount: 1, teamSize: 1 };
    const isTeams = config.format === 'teams';

    // ---------- shared UI state ----------
    const [phase, setPhase] = useState<Phase>('asking');
    const [myDeck, setMyDeck] = useState<(Question | DealtQuestion)[]>([]);
    const [qid, setQid] = useState(0);
    const [deadline, setDeadline] = useState(0);
    const [now, setNow] = useState(Date.now());
    const [myAnswer, setMyAnswer] = useState<Answer | null>(null);
    const [correctAnswer, setCorrectAnswer] = useState('');
    const [myPoints, setMyPoints] = useState<number | null>(null);
    const [myScore, setMyScore] = useState<Score>(emptyScore());
    const [teams, setTeams] = useState<TeamLine[]>([]);
    const [players, setPlayers] = useState<PlayerLine[]>([]);
    const [feeds, setFeeds] = useState<Record<string, WatchFeed>>({});
    const [ended, setEnded] = useState<{ win: 'me' | 'opp' | 'tie' } | null>(null);
    const [standings, setStandings] = useState<StandingLine[]>([]);
    const [connLost, setConnLost] = useState(false);

    // ---------- refs ----------
    const mountedRef = useRef(true);
    const qidRef = useRef(0);
    const phaseRef = useRef<Phase>('asking');
    const myDeckRef = useRef<(Question | DealtQuestion)[]>([]);
    const myAnsRef = useRef<Answer | null>(null);
    const qStartRef = useRef(0);
    const advanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const resolvingRef = useRef(false);
    const playersRef = useRef<Map<string, PlayerState>>(new Map());
    const myIdRef = useRef('');
    const myTeamRef = useRef('');
    const scoresRef = useRef({ my: emptyScore(), teams: [] as TeamLine[] });

    const timeLeft = Math.max(0, Math.ceil((deadline - now) / 1000));
    const currentQ = myDeck[qid] as Question | DealtQuestion | undefined;

    const setPhaseBoth = (p: Phase) => {
        phaseRef.current = p;
        setPhase(p);
    };

    const markRoomEnded = useCallback((winner?: string) => {
        if (isHost) void setRoomStatus(roomCode, 'ended', winner).catch(() => {});
    }, [isHost, roomCode]);

    // ---------- clock ----------
    useEffect(() => {
        const id = setInterval(() => setNow(Date.now()), 200);
        return () => clearInterval(id);
    }, []);

    useEffect(() => {
        mountedRef.current = true;
        playStartSound();
        return () => {
            mountedRef.current = false;
            if (advanceTimer.current) clearTimeout(advanceTimer.current);
            session.close();
        };
    }, [session]);

    useEffect(() => {
        session.on('__close', () => setConnLost(true));
        session.on('__error', () => setConnLost(true));
        session.on('__leave', (_p, from) => {
            if (!isHost || !from) return;
            const pl = playersRef.current.get(from);
            if (pl) pl.left = true;
        });
    }, [session, isHost]);

    // ---------- helpers ----------
    const teamDisplayName = useCallback(
        (team: string | number, fallbackName?: string) => {
            if (isTeams) return `الفريق ${team}`;
            return fallbackName ?? String(team);
        },
        [isTeams],
    );

    const computeScores = useCallback(() => {
        // aggregate player scores into team lines
        const tmap = new Map<string, TeamLine>();
        const plines: PlayerLine[] = [];
        playersRef.current.forEach((p) => {
            plines.push({
                id: p.id, name: p.name, team: p.team,
                score: p.score.score, correct: p.score.correct,
                wrong: p.score.wrong, left: p.left,
            });
            const tn = p.teamName || teamDisplayName(p.team, p.name);
            const cur = tmap.get(p.team) ?? { id: p.team, name: tn, score: 0, members: [] };
            cur.score += p.score.score;
            cur.members.push(p.name);
            tmap.set(p.team, cur);
        });
        const tlines = [...tmap.values()].sort((a, b) => b.score - a.score);
        scoresRef.current = { my: playersRef.current.get(myIdRef.current)?.score ?? emptyScore(), teams: tlines };
        setMyScore(scoresRef.current.my);
        setTeams(tlines);
        setPlayers(plines);
        return tlines;
    }, [teamDisplayName]);

    const buildStandings = useCallback(() => {
        const tlines = computeScores();
        const max = tlines[0]?.score ?? 0;
        const winners = tlines.filter((t) => t.score === max && max > 0 || (max === 0 && tlines.length > 0)).map((t) => t.id);
        // detailed member stats per team
        const detailed: StandingLine[] = tlines.map((t) => {
            const pstats = [...playersRef.current.values()]
                .filter((p) => p.team === t.id)
                .map((p) => ({
                    id: p.id, name: p.name,
                    score: p.score.score, correct: p.score.correct, wrong: p.score.wrong,
                }));
            const tot = pstats.reduce(
                (a, m) => ({ correct: a.correct + m.correct, wrong: a.wrong + m.wrong }),
                { correct: 0, wrong: 0 },
            );
            const acc = tot.correct + tot.wrong > 0
                ? Math.round((tot.correct / (tot.correct + tot.wrong)) * 100)
                : 0;
            return { ...t, correct: tot.correct, wrong: tot.wrong, accuracy: acc, playerStats: pstats };
        });
        return { standings: detailed, winners, max };
    }, [computeScores]);

    // ============================================================
    // HOST — authoritative: decks, answers, scoring, relay
    // ============================================================
    const hostResolve = useCallback(() => {
        if (resolvingRef.current || phaseRef.current === 'ended') return;
        resolvingRef.current = true;

        const q = myDeckRef.current[qidRef.current] as Question | undefined;
        if (!q) return;

        playersRef.current.forEach((p) => {
            const pq = p.deck[qidRef.current];
            if (!pq) return;
            const a = p.answer;
            const ok = !!a && a.option === pq.answer;
            const pts = ok ? 10 + speedBonus(a!.elapsedMs) : 0;
            p.score = {
                score: p.score.score + pts,
                correct: p.score.correct + (ok ? 1 : 0),
                wrong: p.score.wrong + (ok ? 0 : 1),
            };
            if (p.isHost) {
                setCorrectAnswer(pq.answer);
                setMyPoints(pts);
                if (ok) playCorrectSound(); else playWrongSound();
            } else {
                session.send('reveal', {
                    qid: qidRef.current,
                    correctAnswer: pq.answer,
                    isCorrect: ok,
                    points: pts,
                }, p.id);
            }
        });

        setPhaseBoth('reveal');
        const tlines = computeScores();
        session.send('score', {
            players: [...playersRef.current.values()].map((p) => ({
                id: p.id, name: p.name, team: p.team,
                score: p.score.score, correct: p.score.correct, wrong: p.score.wrong,
                left: p.left,
            })),
            teams: tlines,
        });

        advanceTimer.current = setTimeout(() => {
            if (!mountedRef.current) return;
            const next = qidRef.current + 1;
            if (next >= questionCount) {
                const { standings: st, winners } = buildStandings();
                setStandings(st);
                const myTeam = myTeamRef.current;
                const myWin = winners.includes(myTeam);
                const oppWin = winners.some((w) => w !== myTeam);
                const win: 'me' | 'opp' | 'tie' =
                    myWin && oppWin ? 'tie' : myWin ? 'me' : 'opp';
                setEnded({ win });
                setPhaseBoth('ended');
                if (win === 'me') playWinSound();
                markRoomEnded(st[0]?.name);
                session.send('end', { standings: st, winners });
            } else {
                hostStartRound(next);
            }
        }, REVEAL_MS);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [questionCount, session, computeScores, buildStandings]);

    const hostStartRound = useCallback(
        (i: number) => {
            const myQ = myDeckRef.current[i] as Question | undefined;
            if (!myQ) return;
            qidRef.current = i;
            resolvingRef.current = false;
            qStartRef.current = Date.now();
            playersRef.current.forEach((p) => {
                p.answer = null;
            });

            const dl = Date.now() + QUESTION_TIME * 1000;
            setQid(i);
            setDeadline(dl);
            setNow(Date.now());
            setPhaseBoth('asking');
            setMyAnswer(null);
            setMyPoints(null);
            setCorrectAnswer('');
            setFeeds({});

            session.send('round', { qid: i, deadline: dl, total: questionCount });
        },
        [session, questionCount],
    );

    const allAnswered = useCallback(() => {
        for (const p of playersRef.current.values()) {
            if (!p.left && !p.answer) return false;
        }
        return true;
    }, []);

    // host mount: build every player's deck, deal guests theirs, start
    useEffect(() => {
        if (!isHost) return;

        const rosterMap = session.meta.roster as Map<string, { name: string; team: string | number }> | undefined;
        const roster: RosterEntry[] = meta?.roster?.length
            ? meta.roster
            : rosterMap
              ? [...rosterMap.entries()].map(([id, r]) => ({ id, ...r }))
              : [];
        const map = new Map<string, PlayerState>();
        const mkPlayer = (r: RosterEntry): PlayerState => {
            const deck = createDeck();
            drawQuestions(deck, category, 'single', questionCount);
            const teamKey = String(r.team);
            return {
                id: r.id,
                name: r.name || 'لاعب',
                team: teamKey,
                teamName: isTeams ? `الفريق ${r.team}` : (r.name || 'لاعب'),
                isHost: !!r.isHost,
                deck: deck.questions,
                score: emptyScore(),
                answer: null,
                left: false,
            };
        };

        // host first
        const hostEntry = roster.find((r) => r.isHost) ?? {
            id: 'host', name: myName, team: isTeams ? 1 : 'host', isHost: true,
        };
        const hostP = mkPlayer(hostEntry);
        hostP.id = 'host';
        map.set('host', hostP);
        myIdRef.current = 'host';
        myTeamRef.current = String(hostEntry.team);

        // guests — cap at MAX_PLAYERS
        roster
            .filter((r) => !r.isHost)
            .slice(0, MAX_PLAYERS - 1)
            .forEach((r) => {
                const p = mkPlayer(r);
                map.set(r.id, p);
                // deal stripped deck to that guest only
                session.send('deal', {
                    questions: p.deck.map((q) => ({
                        question: q.question,
                        options: q.options,
                        difficulty: q.difficulty,
                    })),
                }, r.id);
            });

        playersRef.current = map;
        myDeckRef.current = hostP.deck;
        setMyDeck(hostP.deck);
        computeScores();
        void setRoomStatus(roomCode, 'playing').catch(() => {});
        hostStartRound(0);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // host message handlers
    useEffect(() => {
        if (!isHost) return;

        session.on('answer', (p, from) => {
            const a = p as { qid?: number; option?: string; elapsedMs?: number };
            if (a.qid !== qidRef.current || typeof a.option !== 'string' || !from) return;
            const pl = playersRef.current.get(from);
            if (!pl || pl.isHost) return;
            pl.answer = {
                option: a.option,
                elapsedMs: typeof a.elapsedMs === 'number' ? a.elapsedMs : QUESTION_TIME * 1000,
            };
            if (allAnswered()) hostResolve();
        });

        session.on('watch', (p, from) => {
            const w = p as {
                qid?: number; question?: string; options?: string[];
                chosen?: string | null; correctAnswer?: string; isCorrect?: boolean;
            };
            if (w.qid !== qidRef.current || typeof w.question !== 'string') return;
            const sender = from ? playersRef.current.get(from) : undefined;
            const feed: WatchFeed = {
                id: from ?? 'host',
                name: sender?.name ?? 'مضيف',
                qid: w.qid,
                question: w.question,
                options: w.options ?? [],
                chosen: typeof w.chosen === 'string' ? w.chosen : null,
                correctAnswer: w.correctAnswer ?? '',
                isCorrect: typeof w.isCorrect === 'boolean' ? w.isCorrect : null,
            };
            // relay to every OTHER player
            session.peerIds().forEach((pid) => {
                if (pid !== from) session.send('watch', { ...w, _name: feed.name }, pid);
            });
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isHost, session]);

    // host: own answer
    const hostPick = (option: string) => {
        if (!isHost || phaseRef.current !== 'asking') return;
        const elapsed = Math.min(QUESTION_TIME * 1000, Date.now() - qStartRef.current);
        const hostP = playersRef.current.get('host');
        if (!hostP) return;
        hostP.answer = { option, elapsedMs: elapsed };
        const ans = hostP.answer;
        myAnsRef.current = ans;
        setMyAnswer(ans);
        setPhaseBoth('locked');

        const myQ = hostP.deck[qidRef.current] as Question;
        session.send('watch', {
            qid: qidRef.current,
            question: myQ.question,
            options: myQ.options,
            chosen: option,
            correctAnswer: myQ.answer,
            isCorrect: option === myQ.answer,
        });
        if (allAnswered()) hostResolve();
    };

    // host: deadline expiry → resolve even if players haven't answered
    useEffect(() => {
        if (!isHost || resolvingRef.current || !deadline) return;
        const p = phaseRef.current;
        if (p !== 'asking' && p !== 'locked') return;
        if (Date.now() >= deadline) {
            playTimeOutSound();
            const hostP = playersRef.current.get('host');
            if (hostP && !hostP.answer) {
                hostP.answer = { option: '', elapsedMs: QUESTION_TIME * 1000 };
                const myQ = hostP.deck[qidRef.current] as Question;
                session.send('watch', {
                    qid: qidRef.current,
                    question: myQ.question,
                    options: myQ.options,
                    chosen: null,
                    correctAnswer: myQ.answer,
                    isCorrect: false,
                });
            }
            hostResolve();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [now, isHost, deadline]);

    // ============================================================
    // GUEST — own dealt deck, synchronized rounds, watch feeds
    // ============================================================
    useEffect(() => {
        if (isHost) return;
        const meEntry = meta?.me ?? {
            id: session.myId(), name: myName,
            team: session.myId(),
        };
        myIdRef.current = meEntry.id;
        myTeamRef.current = String(meEntry.team);
        const roster = meta?.roster ?? [];
        const tmap = new Map<string, TeamLine>();
        roster.forEach((r) => {
            const t = String(r.team);
            const tn = isTeams ? `الفريق ${r.team}` : (r.name || 'لاعب');
            const cur = tmap.get(t) ?? { id: t, name: tn, score: 0, members: [] };
            cur.members.push(r.name);
            tmap.set(t, cur);
        });
        setTeams([...tmap.values()]);

        session.on('deal', (p) => {
            const d = p as { questions?: DealtQuestion[] };
            if (Array.isArray(d.questions)) {
                myDeckRef.current = d.questions;
                setMyDeck(d.questions);
            }
        });

        session.on('round', (p) => {
            const r = p as { qid?: number; deadline?: number; total?: number };
            if (typeof r.qid !== 'number' || typeof r.deadline !== 'number') return;
            qidRef.current = r.qid;
            myAnsRef.current = null;
            qStartRef.current = Date.now();
            setQid(r.qid);
            setDeadline(r.deadline);
            setNow(Date.now());
            setPhaseBoth('asking');
            setMyAnswer(null);
            setMyPoints(null);
            setCorrectAnswer('');
            setFeeds({});
        });

        session.on('reveal', (p) => {
            const r = p as { correctAnswer?: string; points?: number; isCorrect?: boolean };
            setCorrectAnswer(r.correctAnswer ?? '');
            setMyPoints(r.points ?? 0);
            setPhaseBoth('reveal');
            if (r.isCorrect) playCorrectSound();
            else playWrongSound();
        });

        session.on('score', (p) => {
            const s = p as { players?: PlayerLine[]; teams?: TeamLine[] };
            if (Array.isArray(s.players)) setPlayers(s.players);
            if (Array.isArray(s.teams)) setTeams(s.teams);
            const mine = s.players?.find((pl) => pl.id === meEntry.id);
            if (mine) setMyScore({ score: mine.score, correct: mine.correct, wrong: mine.wrong });
        });

        session.on('watch', (p, from) => {
            const w = p as {
                qid?: number; question?: string; options?: string[];
                chosen?: string | null; correctAnswer?: string; isCorrect?: boolean;
                _name?: string;
            };
            if (w.qid !== qidRef.current || typeof w.question !== 'string') return;
            const id = from ?? 'host';
            const name =
                (typeof w._name === 'string' && w._name) ||
                players.find((pl) => pl.id === id)?.name ||
                'لاعب';
            setFeeds((f) => ({
                ...f,
                [id]: {
                    id,
                    name,
                    qid: w.qid!,
                    question: w.question!,
                    options: w.options ?? [],
                    chosen: typeof w.chosen === 'string' ? w.chosen : null,
                    correctAnswer: w.correctAnswer ?? '',
                    isCorrect: typeof w.isCorrect === 'boolean' ? w.isCorrect : null,
                },
            }));
        });

        session.on('end', (p) => {
            const e = p as { standings?: StandingLine[]; winners?: string[] };
            const myTeam = myTeamRef.current;
            const winners = e.winners ?? [];
            const myWin = winners.includes(myTeam);
            const oppWin = winners.some((w) => w !== myTeam);
            setEnded({
                win: myWin && oppWin ? 'tie' : myWin ? 'me' : 'opp',
            });
            if (Array.isArray(e.standings)) setStandings(e.standings);
            setPhaseBoth('ended');
            if (myWin && !oppWin) playWinSound();
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isHost, session, meta, isTeams, myName]);

    const guestPick = (option: string) => {
        if (isHost || phaseRef.current !== 'asking') return;
        const myQ = myDeckRef.current[qidRef.current] as DealtQuestion | undefined;
        if (!myQ) return;
        const elapsed = Date.now() - qStartRef.current;
        const ans = { option, elapsedMs: elapsed };
        myAnsRef.current = ans;
        setMyAnswer(ans);
        setPhaseBoth('locked');
        session.send('answer', { qid: qidRef.current, option, elapsedMs: elapsed });
        session.send('watch', {
            qid: qidRef.current,
            question: myQ.question,
            options: myQ.options,
            chosen: option,
        });
    };

    // guest: local deadline → lock UI (host resolves anyway)
    useEffect(() => {
        if (isHost || phaseRef.current !== 'asking' || !deadline) return;
        if (Date.now() >= deadline) {
            playTimeOutSound();
            const myQ = myDeckRef.current[qidRef.current] as DealtQuestion | undefined;
            if (myQ) {
                session.send('watch', {
                    qid: qidRef.current,
                    question: myQ.question,
                    options: myQ.options,
                    chosen: null,
                });
            }
            setPhaseBoth('locked');
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [now, isHost, deadline]);

    const pick = isHost ? hostPick : guestPick;

    const feedList = Object.values(feeds).filter((f) => f.qid === qid);

    // ---------- render ----------
    if (ended) {
        const myStanding = standings.find((t) => t.id === String(meta?.me?.team ?? myTeamRef.current))
            ?? standings[0];
        return (
            <section className="screen">
                <div className="result-banner" style={{ marginBottom: 16 }}>
                    <div className="result-icon">
                        <i
                            className={`fas ${
                                ended.win === 'me' ? 'fa-trophy' : ended.win === 'tie' ? 'fa-handshake' : 'fa-flag-checkered'
                            }`}
                        />
                    </div>
                    <div className="result-title">
                        {ended.win === 'me' ? `مبروك ${myName}!` : ended.win === 'tie' ? 'تعادل!' : 'فريق الخصم يفوز!'}
                    </div>
                    {myStanding && (
                        <div className="result-score">
                            {myStanding.score} نقطة
                        </div>
                    )}
                </div>

                <div className="standings">
                    {standings.map((t, i) => (
                        <div
                            className={`standing-card${i === 0 ? ' first' : ''}`}
                            key={t.id}
                        >
                            <div className="standing-rank">#{i + 1}</div>
                            <div className="standing-main">
                                <div className="standing-name">
                                    {t.name}
                                    {t.members.length > 1 && (
                                        <span className="standing-members">({t.members.join('، ')})</span>
                                    )}
                                </div>
                                <div className="standing-sub">
                                    {t.correct} صحيحة • {t.wrong} خاطئة • دقة {t.accuracy ?? 0}%
                                </div>
                            </div>
                            <div className="standing-score">{t.score}</div>
                        </div>
                    ))}
                </div>

                <div className="btn-row">
                    <button className="btn btn-ghost" onClick={() => { markRoomEnded(); onExit(); }}>
                        <i className="fas fa-house" /> خروج
                    </button>
                </div>
            </section>
        );
    }

    if (!currentQ) return null;

    return (
        <section className="screen quiz-shell">
            {/* HUD */}
            <div className="quiz-topbar">
                <span className="hud-chip">
                    {myAvatar ? (
                        <img className="hud-avatar" src={myAvatar} alt="" />
                    ) : (
                        <i className="fas fa-user" />
                    )}{' '}
                    {myName}
                </span>
                <span className="hud-chip score">
                    <i className="fas fa-star" /> {myScore.score}
                </span>
                <span className="hud-chip correct">
                    <i className="fas fa-check" /> {myScore.correct}
                </span>
                <span className="hud-chip" style={{ color: 'var(--text-dim)' }}>
                    <i className="fas fa-users" /> {players.length || teams.length || '?'}
                </span>

                <div className="quiz-controls">
                    <button
                        className="ctrl-btn danger"
                        onClick={() => {
                            if (advanceTimer.current) clearTimeout(advanceTimer.current);
                            // early end: treat as finished round → jump to end
                            const { standings: st, winners } = buildStandings();
                            setStandings(st);
                            const myTeam = myTeamRef.current;
                            const myWin = winners.includes(myTeam);
                            const oppWin = winners.some((w) => w !== myTeam);
                            setEnded({ win: myWin && oppWin ? 'tie' : myWin ? 'me' : 'opp' });
                            setPhaseBoth('ended');
                            markRoomEnded(st[0]?.name);
                            if (isHost) session.send('end', { standings: st, winners });
                        }}
                        title="إنهاء المباراة"
                    >
                        <i className="fas fa-flag-checkered" />
                    </button>
                    <button className="ctrl-btn" onClick={() => { markRoomEnded(); onExit(); }} title="مغادرة الغرفة">
                        <i className="fas fa-door-open" />
                    </button>
                </div>
            </div>

            {/* team / player score strip */}
            {teams.length > 0 && (
                <div className="score-strip">
                    {teams.map((t) => (
                        <span
                            className={`score-chip${String(t.id) === myTeamRef.current ? ' mine' : ''}`}
                            key={t.id}
                        >
                            {isTeams ? `فريق ${t.id}` : t.name}
                            <b>{t.score}</b>
                        </span>
                    ))}
                </div>
            )}

            {/* Progress */}
            <div className="progress-track">
                <div className="progress-fill" style={{ width: `${((qid + 1) / questionCount) * 100}%` }} />
            </div>
            <div className="progress-meta">
                <span>
                    {questionsDB[category].name} — سؤال {qid + 1} من {questionCount} — غرفة {roomCode}
                </span>
                <span>{timeLeft}ث</span>
            </div>

            {/* Question */}
            <div className="question-card" key={qid}>
                <div className={`question-inner q-enter`}>
                    <div className="question-meta">
                        <span className={`q-badge ${currentQ.difficulty}`}>
                            {DIFF[currentQ.difficulty]}
                        </span>
                        <span className="q-counter">{qid + 1} / {questionCount}</span>
                        {phase !== 'ended' && (
                            <span className={`timer-pill ${timeLeft <= 10 ? 'danger' : timeLeft <= 20 ? 'warn' : ''}`}>
                                <i className="fas fa-clock" /> {timeLeft}
                            </span>
                        )}
                    </div>
                    <div className="question-text">{currentQ.question}</div>
                </div>
            </div>

            {/* Options */}
            <div className="options-grid">
                {currentQ.options.map((opt, i) => {
                    let cls = 'option-btn';
                    if (phase === 'reveal') {
                        if (opt === correctAnswer) cls += ' correct';
                        else if (opt === (myAnswer?.option ?? '') && opt !== correctAnswer) cls += ' wrong';
                        else cls += ' dim';
                    }
                    return (
                        <button
                            key={`${qid}-${i}`}
                            className={cls}
                            style={{ animationDelay: `${i * 70}ms` }}
                            disabled={phase !== 'asking'}
                            onClick={() => pick(opt)}
                        >
                            <span className="option-letter">{LETTERS[i]}</span>
                            <span>{opt}</span>
                        </button>
                    );
                })}
            </div>

            {phase === 'reveal' && (
                <div className="auto-advance">
                    <i className="fas fa-forward" /> {myPoints !== null ? `+${myPoints} نقطة — ` : ''}التالي تلقائياً...
                </div>
            )}

            {/* live friend screens */}
            {feedList.length > 0 && phase !== 'ended' && (
                <div className="watch-panel">
                    <div className="watch-title">
                        <i className="fas fa-eye" /> شاشات اللاعبين ({feedList.length})
                        <button className="ctrl-btn" style={{ width: 30, height: 30 }} onClick={() => setFeeds({})} title="مسح">
                            <i className="fas fa-eraser" style={{ fontSize: '0.75rem' }} />
                        </button>
                    </div>
                    <div className="watch-grid">
                        {feedList.map((f) => (
                            <div className="watch-card" key={f.id}>
                                <div className="watch-head">
                                    <span className="watch-name">{f.name}</span>
                                    {f.isCorrect === true && <span className="watch-ok">✓ صحيحة</span>}
                                    {f.isCorrect === false && <span className="watch-bad">✗ خاطئة</span>}
                                    {f.isCorrect === null && f.chosen && <span className="watch-think">إجابة ✓</span>}
                                    {f.isCorrect === null && !f.chosen && <span className="watch-think">يفكر...</span>}
                                </div>
                                <div className="watch-q">{f.question}</div>
                                {f.chosen && <div className="watch-chosen">اختار: {f.chosen}</div>}
                                {f.correctAnswer && (
                                    <div className="watch-correct">الصحيحة: {f.correctAnswer}</div>
                                )}
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {connLost && phase !== 'ended' && (
                <div className="panel" style={{ marginTop: 14, padding: '12px 16px', borderColor: 'rgba(239,68,68,0.4)', textAlign: 'center', fontSize: '0.85rem' }}>
                    <i className="fas fa-plug-circle-xmark" style={{ color: 'var(--red)' }} /> انقطع اتصال أحد اللاعبين
                </div>
            )}
        </section>
    );
}
