import { useCallback, useEffect, useRef, useState } from 'react';
import type { PeerSession } from '../net/peer';
import type { CategoryId, Question } from '../types';
import { questionsDB } from '../data/questions';
import { createDeck, drawQuestions } from '../game/engine';
import {
    playCorrectSound,
    playStartSound,
    playTimeOutSound,
    playWrongSound,
    playWinSound,
} from '../audio';

const QUESTION_TIME = 30;
const REVEAL_MS = 2600;

interface Answer {
    option: string;
    elapsedMs: number;
}

interface Score {
    score: number;
    correct: number;
    wrong: number;
}

interface Props {
    session: PeerSession;
    role: 'host' | 'guest';
    myName: string;
    category: CategoryId;
    questionCount: number;
    roomCode: string;
    onExit: () => void;
}

type Phase = 'asking' | 'locked' | 'reveal' | 'ended';

interface RemoteQuestion {
    qid: number;
    question: string;
    options: string[];
    difficulty: Question['difficulty'];
    deadline: number;
}

const LETTERS = ['أ', 'ب', 'ج', 'د'];
const DIFF: Record<Question['difficulty'], string> = { easy: 'سهل', medium: 'متوسط', hard: 'صعب' };

function speedBonus(elapsedMs: number): number {
    // up to +5 pts for fast answers (1 pt per 3s under 15s)
    return Math.max(0, 5 - Math.floor(elapsedMs / 3000));
}

export default function OnlineGame({
    session,
    role,
    myName,
    category,
    questionCount,
    roomCode,
    onExit,
}: Props) {
    const isHost = role === 'host';

    // shared UI state
    const [phase, setPhase] = useState<Phase>('asking');
    const [questionText, setQuestionText] = useState('');
    const [options, setOptions] = useState<string[]>([]);
    const [difficulty, setDifficulty] = useState<Question['difficulty']>('medium');
    const [qid, setQid] = useState(0);
    const [deadline, setDeadline] = useState(0);
    const [now, setNow] = useState(Date.now());
    const [myAnswer, setMyAnswer] = useState<Answer | null>(null);
    const [correctAnswer, setCorrectAnswer] = useState('');
    const [myPoints, setMyPoints] = useState<number | null>(null);
    const [oppName, setOppName] = useState(isHost ? 'الضيف' : 'المضيف');
    const [oppScore, setOppScore] = useState<Score>({ score: 0, correct: 0, wrong: 0 });
    const [myScore, setMyScore] = useState<Score>({ score: 0, correct: 0, wrong: 0 });
    const [ended, setEnded] = useState<{ win: 'me' | 'opp' | 'tie' } | null>(null);
    const [oppLeft, setOppLeft] = useState(false);

    // host-only refs
    const deckRef = useRef(createDeck());
    const hostQRef = useRef<Question | null>(null);
    const resolvingRef = useRef(false);
    const hostAnsRef = useRef<Answer | null>(null);
    const guestAnsRef = useRef<Answer | null>(null);
    const qStartRef = useRef(0);
    const advanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const mountedRef = useRef(true);

    // guest-only refs
    const lastQidRef = useRef(-1);
    const gStartRef = useRef(0);

    const timeLeft = Math.max(0, Math.ceil((deadline - now) / 1000));

    // ---------- ticking clock for countdown ----------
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

    // ---------- shared: disconnect ----------
    useEffect(() => {
        session.on('__close', () => setOppLeft(true));
        session.on('__error', () => setOppLeft(true));
    }, [session]);

    // ============================================================
    // HOST
    // ============================================================
    const hostSendQuestion = useCallback(
        (i: number) => {
            const q = deckRef.current.questions[i];
            if (!q) return;
            hostQRef.current = q;
            hostAnsRef.current = null;
            guestAnsRef.current = null;
            resolvingRef.current = false;
            qStartRef.current = Date.now();

            const dl = Date.now() + QUESTION_TIME * 1000;
            setQid(i);
            setQuestionText(q.question);
            setOptions(q.options);
            setDifficulty(q.difficulty);
            setDeadline(dl);
            setNow(Date.now());
            setPhase('asking');
            setMyAnswer(null);
            setMyPoints(null);
            setCorrectAnswer('');

            session.send('question', {
                qid: i,
                question: q.question,
                options: q.options,
                difficulty: q.difficulty,
                deadline: dl,
                total: questionCount,
            });
        },
        [session, questionCount],
    );

    const hostResolve = useCallback(() => {
        const q = hostQRef.current;
        if (!q || resolvingRef.current || phase === 'ended') return;
        resolvingRef.current = true;

        const ha = hostAnsRef.current;
        const ga = guestAnsRef.current;
        const evalAnswer = (a: Answer | null) => {
            if (!a) return { ok: false, pts: 0, ans: '' };
            const ok = a.option === q.answer;
            return { ok, pts: ok ? 10 + speedBonus(a.elapsedMs) : 0, ans: a.option };
        };
        const h = evalAnswer(ha);
        const g = evalAnswer(ga);

        if (h.ok) playCorrectSound();
        else if (h.ans || ga) playWrongSound();

        setCorrectAnswer(q.answer);
        setMyPoints(h.pts);
        setPhase('reveal');

        // scoring update
        setMyScore((s) => ({
            score: s.score + h.pts,
            correct: s.correct + (h.ok ? 1 : 0),
            wrong: s.wrong + (h.ok ? 0 : 1),
        }));
        setOppScore((s) => ({
            score: s.score + g.pts,
            correct: s.correct + (g.ok ? 1 : 0),
            wrong: s.wrong + (g.ok ? 0 : 1),
        }));

        const nextMy = {
            score: myScore.score + h.pts,
            correct: myScore.correct + (h.ok ? 1 : 0),
            wrong: myScore.wrong + (h.ok ? 0 : 1),
        };
        const nextOpp = {
            score: oppScore.score + g.pts,
            correct: oppScore.correct + (g.ok ? 1 : 0),
            wrong: oppScore.wrong + (g.ok ? 0 : 1),
        };

        session.send('reveal', {
            qid,
            correctAnswer: q.answer,
            points: { host: h.pts, guest: g.pts },
            isCorrect: { host: h.ok, guest: g.ok },
        });
        session.send('score', { host: nextMy, guest: nextOpp });

        advanceTimer.current = setTimeout(() => {
            if (!mountedRef.current) return;
            const next = qid + 1;
            if (next >= questionCount) {
                // game over
                setPhase('ended');
                const win =
                    nextMy.score > nextOpp.score
                        ? 'me'
                        : nextOpp.score > nextMy.score
                          ? 'opp'
                          : 'tie';
                setEnded({ win });
                if (win === 'me') playWinSound();
                session.send('end', {
                    win: win === 'me' ? 'guest' : win === 'opp' ? 'host' : 'tie',
                    hostScore: nextMy,
                    guestScore: nextOpp,
                });
            } else {
                hostSendQuestion(next);
            }
        }, REVEAL_MS);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [phase, qid, questionCount, session, myScore, oppScore, hostSendQuestion]);

    // host: init deck + start first question
    useEffect(() => {
        if (!isHost) return;
        const deck = createDeck();
        drawQuestions(deck, category, 'single', questionCount);
        deckRef.current = deck;
        hostSendQuestion(0);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // host: guest hello → learn name; guest answer → record & maybe resolve
    useEffect(() => {
        if (!isHost) return;
        session.on('hello', (p) => {
            if (typeof p.name === 'string') setOppName(p.name);
            session.send('welcome', { name: myName });
        });
        session.on('answer', (p) => {
            if (resolvingRef.current) return; // late answer after reveal
            const a = p as { qid?: number; option?: string; elapsedMs?: number };
            if (a.qid !== qid || typeof a.option !== 'string') return;
            guestAnsRef.current = {
                option: a.option,
                elapsedMs: typeof a.elapsedMs === 'number' ? a.elapsedMs : QUESTION_TIME * 1000,
            };
            if (hostAnsRef.current) hostResolve();
        });
        // host's own timer expiry
        if (phase === 'asking' && timeLeft <= 0) {
            hostAnsRef.current = hostAnsRef.current ?? { option: '', elapsedMs: QUESTION_TIME * 1000 };
            playTimeOutSound();
            hostResolve();
        }
    }, [isHost, session, qid, phase, timeLeft, myName, hostResolve]);

    // host: local countdown hits zero → resolve (guest may still answer late)
    useEffect(() => {
        if (!isHost || phase !== 'asking') return;
        if (deadline && Date.now() >= deadline) {
            playTimeOutSound();
            hostResolve();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [now, isHost, phase, deadline]);

    const hostPick = (option: string) => {
        if (!isHost || phase !== 'asking') return;
        const elapsed = Math.min(QUESTION_TIME * 1000, Date.now() - qStartRef.current);
        hostAnsRef.current = { option, elapsedMs: elapsed };
        setMyAnswer(hostAnsRef.current);
        setPhase('locked');
        if (guestAnsRef.current) hostResolve();
    };

    // ============================================================
    // GUEST
    // ============================================================
    useEffect(() => {
        if (isHost) return;
        session.send('hello', { name: myName });

        session.on('welcome', (p) => {
            if (typeof p.name === 'string') setOppName(p.name);
        });

        session.on('question', (p) => {
            const q = p as unknown as RemoteQuestion;
            if (q.qid <= lastQidRef.current) return; // ignore duplicates/replays
            lastQidRef.current = q.qid;
            gStartRef.current = Date.now();
            setQid(q.qid);
            setQuestionText(q.question);
            setOptions(q.options);
            setDifficulty(q.difficulty);
            setDeadline(q.deadline);
            setNow(Date.now());
            setPhase('asking');
            setMyAnswer(null);
            setMyPoints(null);
            setCorrectAnswer('');
        });

        session.on('reveal', (p) => {
            const r = p as {
                correctAnswer?: string;
                points?: { host?: number; guest?: number };
            };
            setCorrectAnswer(r.correctAnswer ?? '');
            setMyPoints(r.points?.guest ?? 0);
            setPhase('reveal');
        });

        session.on('score', (p) => {
            const s = p as { host?: Score; guest?: Score };
            if (s.host) setOppScore(s.host);
            if (s.guest) setMyScore(s.guest);
        });

        session.on('end', (p) => {
            const e = p as { win?: 'host' | 'guest' | 'tie' };
            setEnded({
                win: e.win === 'guest' ? 'me' : e.win === 'host' ? 'opp' : 'tie',
            });
            setPhase('ended');
            if (e.win === 'guest') playWinSound();
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isHost, session, myName]);

    const guestPick = (option: string) => {
        if (isHost || phase !== 'asking') return;
        const elapsed = Date.now() - gStartRef.current;
        const ans = { option, elapsedMs: elapsed };
        setMyAnswer(ans);
        setPhase('locked');
        session.send('answer', { qid, option, elapsedMs: elapsed });
    };

    // guest: local timer expiry
    useEffect(() => {
        if (isHost || phase !== 'asking' || !deadline) return;
        if (Date.now() >= deadline) {
            playTimeOutSound();
            setPhase('locked'); // stays locked until host's reveal arrives
        }
    }, [now, isHost, phase, deadline]);

    const pick = isHost ? hostPick : guestPick;

    // ---------- render ----------

    if (ended) {
        return (
            <section className="screen">
                <div className="result-banner" style={{ marginBottom: 20 }}>
                    <div className="result-icon">
                        <i className={`fas ${ended.win === 'me' ? 'fa-trophy' : ended.win === 'tie' ? 'fa-handshake' : 'fa-flag-checkered'}`} />
                    </div>
                    <div className="result-title">
                        {ended.win === 'me' ? `مبروك ${myName}!` : ended.win === 'tie' ? 'تعادل!' : `${oppName} يفوز!`}
                    </div>
                    <div className="result-score">
                        {myScore.score} - {oppScore.score}
                    </div>
                    <div className="result-message" style={{ marginTop: 10 }}>
                       correct: {myScore.correct} | أخطاء: {myScore.wrong} — دقة{' '}
                        {myScore.correct + myScore.wrong > 0
                            ? Math.round((myScore.correct / (myScore.correct + myScore.wrong)) * 100)
                            : 0}
                        %
                    </div>
                </div>
                <div className="btn-row">
                    <button className="btn btn-ghost" onClick={onExit}>
                        <i className="fas fa-house" /> خروج
                    </button>
                </div>
                {oppLeft && (
                    <p className="subtitle" style={{ color: 'var(--red)' }}>
                        <i className="fas fa-plug-circle-xmark" /> انقطع اتصال الخصم
                    </p>
                )}
            </section>
        );
    }

    return (
        <section className="screen quiz-shell">
            {/* top bar */}
            <div className="quiz-topbar">
                <span className="hud-chip">
                    <span className="team-dot blue" /> {myName}
                </span>
                <span className="hud-chip score">
                    <i className="fas fa-star" /> {myScore.score}
                </span>
                <span className="hud-chip" style={{ color: 'var(--text-dim)' }}>
                    VS
                </span>
                <span className="hud-chip">
                    <span className="team-dot pink" /> {oppName}
                </span>
                <span className="hud-chip score">
                    <i className="fas fa-star" /> {oppScore.score}
                </span>
                <button className="ctrl-btn danger" style={{ marginInlineStart: 'auto' }} onClick={onExit} title="خروج">
                    <i className="fas fa-door-open" />
                </button>
            </div>

            <div className="progress-track">
                <div
                    className="progress-fill"
                    style={{ width: `${Math.min(100, ((qid + (phase === 'reveal' ? 1 : 0)) / questionCount) * 100)}%` }}
                />
            </div>
            <div className="progress-meta">
                <span>
                    {questionsDB[category].name} — غرفة {roomCode} — سؤال{' '}
                    {Math.min(qid + 1, questionCount)}/{questionCount}
                </span>
                <span>{timeLeft}ث</span>
            </div>

            {/* question */}
            <div className="question-card" key={qid}>
                <div className="question-inner q-enter">
                    <div className="question-meta">
                        <span className={`q-badge ${difficulty}`}>{DIFF[difficulty]}</span>
                        <span className="timer-pill" style={{ color: 'var(--cyan)' }}>
                            <i className="fas fa-clock" /> {timeLeft}
                        </span>
                        {phase === 'locked' && (
                            <span className="q-badge medium" style={{ marginInlineStart: 'auto' }}>
                                <i className="fas fa-lock" /> تم إرسال إجابتك
                            </span>
                        )}
                    </div>
                    <div className="question-text">{questionText || '...'}</div>
                </div>
            </div>

            {/* options */}
            <div className="options-grid">
                {options.map((opt, i) => {
                    let cls = 'option-btn';
                    const isMine = myAnswer?.option === opt;
                    if (phase === 'reveal') {
                        if (opt === correctAnswer) cls += ' correct';
                        else if (isMine) cls += ' wrong';
                        else cls += ' dim';
                    } else if (phase !== 'asking' && isMine) {
                        cls += ' correct'; // locked preview of own pick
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

            {phase === 'reveal' && myPoints !== null && (
                <div className="auto-advance">
                    {myPoints > 0 ? (
                        <><i className="fas fa-bolt" /> +{myPoints} نقطة — إجابة صحيحة!</>
                    ) : (
                        <><i className="fas fa-times" /> إجابة خاطئة — الإجابة: {correctAnswer}</>
                    )}
                </div>
            )}
            {oppLeft && (
                <p className="subtitle" style={{ color: 'var(--red)', marginTop: 10 }}>
                    <i className="fas fa-plug-circle-xmark" /> انقطع اتصال الخصم
                </p>
            )}
        </section>
    );
}
