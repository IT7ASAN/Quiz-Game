import { useCallback, useEffect, useRef, useState } from 'react';
import type { PeerSession } from '../net/peer';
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

interface WatchFeed {
    qid: number;
    question: string;
    options: string[];
    chosen: string | null;
    correctAnswer: string;
    isCorrect: boolean | null; // null = not answered yet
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

function accuracy(s: Score): number {
    const t = s.correct + s.wrong;
    return t > 0 ? Math.round((s.correct / t) * 100) : 0;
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
    const { profile } = useAuth();
    const myAvatar =
        profile?.avatar_url && myName === (profile.display_name || profile.username)
            ? profile.avatar_url
            : null;

    // ---------- shared UI state ----------
    const [phase, setPhase] = useState<Phase>('asking');
    const [myDeck, setMyDeck] = useState<(Question | DealtQuestion)[]>([]);
    const [qid, setQid] = useState(0);
    const [deadline, setDeadline] = useState(0);
    const [now, setNow] = useState(Date.now());
    const [myAnswer, setMyAnswer] = useState<Answer | null>(null);
    const [correctAnswer, setCorrectAnswer] = useState('');
    const [myPoints, setMyPoints] = useState<number | null>(null);
    const [oppName, setOppName] = useState(isHost ? 'الضيف' : 'المضيف');
    const [oppScore, setOppScore] = useState<Score>({ score: 0, correct: 0, wrong: 0 });
    const [myScore, setMyScore] = useState<Score>({ score: 0, correct: 0, wrong: 0 });
    const [friendWatch, setFriendWatch] = useState<WatchFeed | null>(null);
    const [watchOpen, setWatchOpen] = useState(true);
    const [ended, setEnded] = useState<{ win: 'me' | 'opp' | 'tie' } | null>(null);
    const [oppLeft, setOppLeft] = useState(false);

    // ---------- refs (mutable game internals) ----------
    const mountedRef = useRef(true);
    const qidRef = useRef(0);
    const phaseRef = useRef<Phase>('asking');
    const myDeckRef = useRef<(Question | DealtQuestion)[]>([]);
    const oppDeckRef = useRef<Question[]>([]); // host only: guest's deck w/ answers
    const myAnsRef = useRef<Answer | null>(null);
    const oppAnsRef = useRef<Answer | null>(null);
    const resolvingRef = useRef(false);
    const qStartRef = useRef(0);
    const advanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const myScoreRef = useRef(myScore);
    const oppScoreRef = useRef(oppScore);
    myScoreRef.current = myScore;
    oppScoreRef.current = oppScore;

    const timeLeft = Math.max(0, Math.ceil((deadline - now) / 1000));
    const currentQ = myDeck[qid] as Question | DealtQuestion | undefined;

    const setPhaseBoth = (p: Phase) => {
        phaseRef.current = p;
        setPhase(p);
    };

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
        session.on('__close', () => setOppLeft(true));
        session.on('__error', () => setOppLeft(true));
    }, [session]);

    // ============================================================
    // HOST — owns the match: two decks, validates both answers
    // ============================================================
    const hostStartRound = useCallback(
        (i: number) => {
            const myQ = myDeckRef.current[i] as Question | undefined;
            if (!myQ) return;
            qidRef.current = i;
            myAnsRef.current = null;
            oppAnsRef.current = null;
            resolvingRef.current = false;
            qStartRef.current = Date.now();

            const dl = Date.now() + QUESTION_TIME * 1000;
            setQid(i);
            setDeadline(dl);
            setNow(Date.now());
            setPhaseBoth('asking');
            setMyAnswer(null);
            setMyPoints(null);
            setCorrectAnswer('');
            setFriendWatch(null);

            session.send('round', { qid: i, deadline: dl, total: questionCount });
        },
        [session, questionCount],
    );

    const hostResolve = useCallback(() => {
        if (resolvingRef.current || phaseRef.current === 'ended') return;
        resolvingRef.current = true;

        const myQ = myDeckRef.current[qidRef.current] as Question | undefined;
        const oppQ = oppDeckRef.current[qidRef.current];
        if (!myQ || !oppQ) return;

        const evalA = (a: Answer | null, correct: string) => {
            if (!a) return { ok: false, pts: 0 };
            const ok = a.option === correct;
            return { ok, pts: ok ? 10 + speedBonus(a.elapsedMs) : 0 };
        };

        const mine = evalA(myAnsRef.current, myQ.answer);
        const opps = evalA(oppAnsRef.current, oppQ.answer);

        if (mine.ok) playCorrectSound();
        else playWrongSound();

        setCorrectAnswer(myQ.answer);
        setMyPoints(mine.pts);
        setPhaseBoth('reveal');

        const nextMy: Score = {
            score: myScoreRef.current.score + mine.pts,
            correct: myScoreRef.current.correct + (mine.ok ? 1 : 0),
            wrong: myScoreRef.current.wrong + (mine.ok ? 0 : 1),
        };
        const nextOpp: Score = {
            score: oppScoreRef.current.score + opps.pts,
            correct: oppScoreRef.current.correct + (opps.ok ? 1 : 0),
            wrong: oppScoreRef.current.wrong + (opps.ok ? 0 : 1),
        };
        setMyScore(nextMy);
        setOppScore(nextOpp);

        // guest needs THEIR question's answer + points
        session.send('reveal', {
            qid: qidRef.current,
            correctAnswer: oppQ.answer,
            isCorrect: opps.ok,
            points: opps.pts,
        });
        session.send('score', { host: nextMy, guest: nextOpp });

        advanceTimer.current = setTimeout(() => {
            if (!mountedRef.current) return;
            const next = qidRef.current + 1;
            if (next >= questionCount) {
                setPhaseBoth('ended');
                const win =
                    nextMy.score > nextOpp.score
                        ? 'me'
                        : nextOpp.score > nextMy.score
                          ? 'opp'
                          : 'tie';
                setEnded({ win });
                if (win === 'me') playWinSound();
                session.send('end', {
                    win: nextMy.score > nextOpp.score ? 'host' : nextOpp.score > nextMy.score ? 'guest' : 'tie',
                    hostScore: nextMy,
                    guestScore: nextOpp,
                });
            } else {
                hostStartRound(next);
            }
        }, REVEAL_MS);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [questionCount, session, hostStartRound]);

    // host mount: build both decks, deal guest's, start round 0
    useEffect(() => {
        if (!isHost) return;
        const mine = createDeck();
        drawQuestions(mine, category, 'single', questionCount);
        const theirs = createDeck();
        drawQuestions(theirs, category, 'single', questionCount);
        myDeckRef.current = mine.questions;
        oppDeckRef.current = theirs.questions;
        setMyDeck(mine.questions);

        // send guest deck WITHOUT answers
        session.send('deal', {
            questions: theirs.questions.map((q) => ({
                question: q.question,
                options: q.options,
                difficulty: q.difficulty,
            })),
        });
        hostStartRound(0);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // host message handlers (subscribe once, read via refs)
    useEffect(() => {
        if (!isHost) return;

        session.on('hello', (p) => {
            if (typeof p.name === 'string' && p.name) setOppName(p.name);
            session.send('welcome', { name: myName });
        });

        session.on('answer', (p) => {
            const a = p as { qid?: number; option?: string; elapsedMs?: number };
            if (a.qid !== qidRef.current || typeof a.option !== 'string') return;
            oppAnsRef.current = {
                option: a.option,
                elapsedMs: typeof a.elapsedMs === 'number' ? a.elapsedMs : QUESTION_TIME * 1000,
            };
            // if I already answered → resolve now
            if (myAnsRef.current) hostResolve();
        });

        session.on('watch', (p) => {
            const w = p as {
                qid?: number;
                question?: string;
                options?: string[];
                chosen?: string | null;
            };
            if (w.qid !== qidRef.current || typeof w.question !== 'string') return;
            const oppQ = oppDeckRef.current[qidRef.current];
            const chosen = typeof w.chosen === 'string' ? w.chosen : null;
            setFriendWatch({
                qid: w.qid,
                question: w.question,
                options: w.options ?? [],
                chosen,
                correctAnswer: oppQ?.answer ?? '',
                isCorrect: chosen ? chosen === oppQ?.answer : null,
            });
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isHost, session, myName]);

    // host: answer own question
    const hostPick = (option: string) => {
        if (!isHost || phaseRef.current !== 'asking') return;
        const elapsed = Math.min(QUESTION_TIME * 1000, Date.now() - qStartRef.current);
        const myQ = myDeckRef.current[qidRef.current] as Question;
        const ans = { option, elapsedMs: elapsed };
        myAnsRef.current = ans;
        setMyAnswer(ans);
        setPhaseBoth('locked');

        // broadcast own Q&A so the friend can watch
        session.send('watch', {
            qid: qidRef.current,
            question: myQ.question,
            options: myQ.options,
            chosen: option,
            correctAnswer: myQ.answer,
            isCorrect: option === myQ.answer,
        });
        if (oppAnsRef.current) hostResolve();
    };

    // host: round timer expiry — resolves even while waiting on the guest
    useEffect(() => {
        if (!isHost || resolvingRef.current || !deadline) return;
        const p = phaseRef.current;
        if (p !== 'asking' && p !== 'locked') return;
        if (Date.now() >= deadline) {
            playTimeOutSound();
            if (!myAnsRef.current) {
                myAnsRef.current = { option: '', elapsedMs: QUESTION_TIME * 1000 };
                const myQ = myDeckRef.current[qidRef.current] as Question;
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
    // GUEST — own dealt deck, synchronized rounds, watch feed
    // ============================================================
    useEffect(() => {
        if (isHost) return;
        session.send('hello', { name: myName });

        session.on('welcome', (p) => {
            if (typeof p.name === 'string' && p.name) setOppName(p.name);
        });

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
            setFriendWatch(null);
        });

        session.on('reveal', (p) => {
            const r = p as {
                correctAnswer?: string;
                points?: number;
                isCorrect?: boolean;
            };
            setCorrectAnswer(r.correctAnswer ?? '');
            setMyPoints(r.points ?? 0);
            setPhaseBoth('reveal');
            if (r.isCorrect) playCorrectSound();
            else playWrongSound();
        });

        session.on('watch', (p) => {
            const w = p as {
                qid?: number;
                question?: string;
                options?: string[];
                chosen?: string | null;
                correctAnswer?: string;
                isCorrect?: boolean;
            };
            if (w.qid !== qidRef.current || typeof w.question !== 'string') return;
            setFriendWatch({
                qid: w.qid,
                question: w.question,
                options: w.options ?? [],
                chosen: typeof w.chosen === 'string' ? w.chosen : null,
                correctAnswer: w.correctAnswer ?? '',
                isCorrect: typeof w.isCorrect === 'boolean' ? w.isCorrect : null,
            });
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
            setPhaseBoth('ended');
            if (e.win === 'guest') playWinSound();
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isHost, session, myName]);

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

    // guest: local deadline → notify host we didn't answer + lock UI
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

    // ---------- render ----------
    if (ended) {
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
                        {ended.win === 'me' ? `مبروك ${myName}!` : ended.win === 'tie' ? 'تعادل!' : `${oppName} يفوز!`}
                    </div>
                    <div className="result-score">
                        {myScore.score} - {oppScore.score}
                    </div>
                </div>

                {/* match summary */}
                <div className="team-results" style={{ marginBottom: 8 }}>
                    {[
                        { name: myName, s: myScore, me: true },
                        { name: oppName, s: oppScore, me: false },
                    ].map(({ name, s, me }) => (
                        <div className={`team-card ${me ? 'blue' : 'pink'}`} key={name}>
                            <div className="team-name">{name}</div>
                            <div className="team-sub">{me ? 'أنت' : 'الخصم'}</div>
                            <div className="team-stats-row">
                                <div>
                                    <div className="team-stat-v" style={{ color: 'var(--amber)' }}>{s.score}</div>
                                    <div className="team-stat-l">النقاط</div>
                                </div>
                                <div>
                                    <div className="team-stat-v" style={{ color: 'var(--green)' }}>{s.correct}</div>
                                    <div className="team-stat-l">صحيحة</div>
                                </div>
                                <div>
                                    <div className="team-stat-v" style={{ color: 'var(--red)' }}>{s.wrong}</div>
                                    <div className="team-stat-l">خاطئة</div>
                                </div>
                            </div>
                            <div className="team-stat-v" style={{ color: accuracy(s) >= 70 ? 'var(--green)' : accuracy(s) >= 50 ? 'var(--amber)' : 'var(--red)', fontSize: '1.3rem' }}>
                                {accuracy(s)}%
                            </div>
                            <div className="team-stat-l">الدقة</div>
                        </div>
                    ))}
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
                    <span className="team-dot blue" />
                    {myAvatar && <img className="hud-avatar" src={myAvatar} alt="" />}
                    {myName}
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
                <button
                    className="ctrl-btn"
                    style={{ marginInlineStart: 'auto' }}
                    onClick={() => setWatchOpen((w) => !w)}
                    title="مشاهدة شاشة صديقك"
                >
                    <i className={`fas ${watchOpen ? 'fa-eye-slash' : 'fa-eye'}`} />
                </button>
                <button className="ctrl-btn danger" onClick={onExit} title="خروج">
                    <i className="fas fa-door-open" />
                </button>
            </div>

            <div className="progress-track">
                <div
                    className="progress-fill"
                    style={{
                        width: `${Math.min(100, ((qid + (phase === 'reveal' ? 1 : 0)) / questionCount) * 100)}%`,
                    }}
                />
            </div>
            <div className="progress-meta">
                <span>
                    {questionsDB[category].name} — غرفة {roomCode} — سؤال{' '}
                    {Math.min(qid + 1, questionCount)}/{questionCount}
                </span>
                <span>{timeLeft}ث</span>
            </div>

            {/* own question */}
            <div className="question-card" key={qid}>
                <div className="question-inner q-enter">
                    <div className="question-meta">
                        <span className={`q-badge ${currentQ?.difficulty ?? 'medium'}`}>
                            {DIFF[currentQ?.difficulty ?? 'medium']}
                        </span>
                        <span className="timer-pill" style={{ color: 'var(--cyan)' }}>
                            <i className="fas fa-clock" /> {timeLeft}
                        </span>
                        {phase === 'locked' && (
                            <span className="q-badge medium" style={{ marginInlineStart: 'auto' }}>
                                <i className="fas fa-lock" /> تم إرسال إجابتك
                            </span>
                        )}
                    </div>
                    <div className="question-text">{currentQ?.question ?? '...'}</div>
                </div>
            </div>

            {/* own options */}
            <div className="options-grid">
                {(currentQ?.options ?? []).map((opt, i) => {
                    let cls = 'option-btn';
                    const isMine = myAnswer?.option === opt;
                    if (phase === 'reveal') {
                        if (opt === correctAnswer) cls += ' correct';
                        else if (isMine) cls += ' wrong';
                        else cls += ' dim';
                    } else if (phase !== 'asking' && isMine) {
                        cls += ' correct';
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
                        <>
                            <i className="fas fa-bolt" /> +{myPoints} نقطة — إجابة صحيحة!
                        </>
                    ) : (
                        <>
                            <i className="fas fa-times" /> إجابة خاطئة — الإجابة:{' '}
                            {correctAnswer}
                        </>
                    )}
                </div>
            )}

            {/* friend's live screen */}
            {watchOpen && (
                <div className="panel" style={{ marginTop: 18, padding: '16px 18px' }}>
                    <div
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            marginBottom: 10,
                            fontWeight: 800,
                            fontSize: '0.85rem',
                        }}
                    >
                        <span className="team-dot pink" />
                        شاشة {oppName}
                        <span style={{ color: 'var(--text-dim)', fontWeight: 400, fontSize: '0.72rem', marginInlineStart: 'auto' }}>
                            أسئلة مختلفة عن أسئلتك
                        </span>
                    </div>
                    {friendWatch ? (
                        <div>
                            <div style={{ fontWeight: 700, fontSize: '0.92rem', lineHeight: 1.7 }}>
                                {friendWatch.question}
                            </div>
                            <div
                                style={{
                                    marginTop: 8,
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 8,
                                    flexWrap: 'wrap',
                                }}
                            >
                                <span
                                    className="q-badge"
                                    style={{
                                        background:
                                            friendWatch.isCorrect === true
                                                ? 'rgba(16,185,129,0.18)'
                                                : friendWatch.isCorrect === false
                                                  ? 'rgba(239,68,68,0.18)'
                                                  : 'rgba(148,163,184,0.18)',
                                        color:
                                            friendWatch.isCorrect === true
                                                ? 'var(--green)'
                                                : friendWatch.isCorrect === false
                                                  ? 'var(--red)'
                                                  : 'var(--text-dim)',
                                    }}
                                >
                                    {friendWatch.isCorrect === true
                                        ? '✓ إجابة صحيحة'
                                        : friendWatch.isCorrect === false
                                          ? friendWatch.chosen
                                              ? '✗ إجابة خاطئة'
                                              : 'لم يجب'
                                          : 'يفكر...'}
                                </span>
                                {friendWatch.chosen && (
                                    <span style={{ fontSize: '0.85rem', color: 'var(--text-dim)' }}>
                                        اختار: {friendWatch.chosen}
                                    </span>
                                )}
                                {friendWatch.isCorrect !== null && (
                                    <span style={{ fontSize: '0.78rem', color: 'var(--text-dim)' }}>
                                        الصحيحة: {friendWatch.correctAnswer}
                                    </span>
                                )}
                            </div>
                        </div>
                    ) : (
                        <div style={{ color: 'var(--text-dim)', fontSize: '0.82rem' }}>
                            <i className="fas fa-satellite-dish" /> بانتظار أول نشاط من {oppName}...
                        </div>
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
