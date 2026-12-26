import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    AUTO_ADVANCE_MS,
    POINTS_PER_ANSWER,
    QUESTION_TIME,
    createDeck,
    drawQuestions,
    initialStats,
} from '../game/engine';
import {
    playCorrectSound,
    playStartSound,
    playTimeOutSound,
    playWrongSound,
} from '../audio';
import { net } from '../net';
import type {
    CategoryId,
    GameMode,
    GameResult,
    GameSettings,
    Question,
    TeamStats,
} from '../types';
import { questionsDB } from '../data/questions';
import { useAuth } from '../auth/AuthContext';

interface Props {
    mode: GameMode;
    category: CategoryId;
    unlimited: boolean;
    questionCount: number;
    playerName: string;
    team1Name: string;
    team2Name: string;
    settings: GameSettings;
    onToggleTheme: () => void;
    onToggleTimer: () => void;
    onToggleSound: () => void;
    onFinish: (result: GameResult) => void;
    onRestart: () => void;
}

const LETTERS = ['أ', 'ب', 'ج', 'د'];
const DIFFICULTY_LABEL: Record<Question['difficulty'], string> = {
    easy: 'سهل',
    medium: 'متوسط',
    hard: 'صعب',
};

export default function QuizScreen(props: Props) {
    const { mode, category, unlimited, questionCount, settings } = props;
    const { profile } = useAuth();
    const myDisplayName = profile?.display_name || profile?.username || '';

    // ---- deck & position ----
    const [queue, setQueue] = useState<Question[]>(() => {
        const deck = createDeck();
        const count = unlimited
            ? questionsDB[category].questions.length
            : questionCount;
        drawQuestions(deck, category, mode, count);
        return deck.questions;
    });
    const [index, setIndex] = useState(0);

    // ---- players ----
    const [player, setPlayer] = useState(() => initialStats(props.playerName));
    const [team1, setTeam1] = useState<TeamStats>(() => ({
        ...initialStats(props.team1Name),
        color: 'blue',
        active: true,
    }));
    const [team2, setTeam2] = useState<TeamStats>(() => ({
        ...initialStats(props.team2Name),
        color: 'pink',
        active: false,
    }));
    const [currentTeam, setCurrentTeam] = useState<1 | 2>(1);

    // ---- per-question ----
    const [phase, setPhase] = useState<'asking' | 'revealed'>('asking');
    const [selected, setSelected] = useState<string | null>(null);
    const [timer, setTimer] = useState(QUESTION_TIME);
    const [gameActive, setGameActive] = useState(true);

    const advanceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const finishedRef = useRef(false);

    const current = queue[index];

    // ---------- helpers ----------
    const refill = useCallback(() => {
        const deck = createDeck();
        deck.questions = [...queue];
        deck.lastQuestion = queue[queue.length - 1]?.question ?? null;
        drawQuestions(deck, category, mode, questionsDB[category].questions.length);
        setQueue(deck.questions);
    }, [queue, category, mode]);

    const finish = useCallback(() => {
        if (finishedRef.current) return;
        finishedRef.current = true;
        setGameActive(false);

        const calc = (s: { correct: number; wrong: number }) => {
            const t = s.correct + s.wrong;
            return t > 0 ? Math.round((s.correct / t) * 100) : 0;
        };
        const p = { ...player, accuracy: calc(player) };
        const t1 = { ...team1, accuracy: calc(team1) };
        const t2 = { ...team2, accuracy: calc(team2) };

        net.emit('game:ended', {
            mode,
            category,
            player: p,
            team1: t1,
            team2: t2,
            answered: index,
        });

        props.onFinish({
            mode,
            category,
            unlimited,
            player: p,
            team1: t1,
            team2: t2,
            answered: index,
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [player, team1, team2, index, mode, category, unlimited]);

    const nextQuestion = useCallback(() => {
        if (advanceRef.current) {
            clearTimeout(advanceRef.current);
            advanceRef.current = null;
        }
        const nextIndex = index + 1;
        if (nextIndex >= queue.length) {
            if (unlimited) {
                refill();
                setIndex(nextIndex);
            } else {
                finish();
                return;
            }
        } else {
            setIndex(nextIndex);
        }
        if (mode === 'dual') setCurrentTeam((t) => (t === 1 ? 2 : 1));
        setPhase('asking');
        setSelected(null);
        setTimer(QUESTION_TIME);
    }, [index, queue.length, unlimited, refill, finish, mode]);

    const endGameEarly = useCallback(() => {
        if (advanceRef.current) clearTimeout(advanceRef.current);
        finish();
    }, [finish]);

    // ---------- answer ----------
    const selectAnswer = useCallback(
        (option: string, correctAnswer: string) => {
            if (!gameActive || !current || current.answered) return;

            const isCorrect = option === correctAnswer;

            // mark question answered (immutable update)
            setQueue((q) =>
                q.map((item, i) =>
                    i === index
                        ? { ...item, answered: true, selectedAnswer: option, isCorrect }
                        : item,
                ),
            );
            setSelected(option);
            setPhase('revealed');

            net.emit('answer:result', {
                mode,
                index,
                isCorrect,
                selectedAnswer: option,
                correctAnswer,
            });

            if (isCorrect) {
                playCorrectSound();
            } else {
                playWrongSound();
            }

            // scoring
            if (mode === 'single') {
                setPlayer((p) => ({
                    ...p,
                    score: p.score + (isCorrect ? POINTS_PER_ANSWER : 0),
                    correct: p.correct + (isCorrect ? 1 : 0),
                    wrong: p.wrong + (isCorrect ? 0 : 1),
                }));
            } else {
                const teamNum = current.team ?? currentTeam;
                const setter = teamNum === 1 ? setTeam1 : setTeam2;
                setter((t) => ({
                    ...t,
                    score: t.score + (isCorrect ? POINTS_PER_ANSWER : 0),
                    correct: t.correct + (isCorrect ? 1 : 0),
                    wrong: t.wrong + (isCorrect ? 0 : 1),
                }));
            }

            advanceRef.current = setTimeout(nextQuestion, AUTO_ADVANCE_MS);
        },
        [gameActive, current, index, mode, currentTeam, nextQuestion],
    );

    // ---------- timer ----------
    useEffect(() => {
        if (!gameActive || phase !== 'asking' || !settings.timerActive || !current) return;
        const id = setInterval(() => {
            setTimer((t) => {
                if (t <= 1) {
                    clearInterval(id);
                    playTimeOutSound();
                    selectAnswer('', current.answer);
                    return 0;
                }
                return t - 1;
            });
        }, 1000);
        return () => clearInterval(id);
    }, [gameActive, phase, index, settings.timerActive, current, selectAnswer]);

    // ---------- start ----------
    useEffect(() => {
        net.emit('game:started', {
            mode,
            category,
            unlimited,
            totalQuestions: unlimited ? null : questionCount,
            playerName: mode === 'single' ? props.playerName : `${props.team1Name} vs ${props.team2Name}`,
        });
        playStartSound();
        return () => {
            if (advanceRef.current) clearTimeout(advanceRef.current);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // team active flags are derived at render time via currentTeam

    // ---------- derived ----------
    const answeredCount =
        mode === 'single'
            ? player.correct + player.wrong
            : team1.correct + team1.wrong + team2.correct + team2.wrong;
    const correctTotal =
        mode === 'single' ? player.correct : team1.correct + team2.correct;

    const progress = useMemo(() => {
        if (unlimited) {
            return answeredCount > 0 ? Math.round((correctTotal / answeredCount) * 100) : 0;
        }
        return queue.length > 0 ? Math.round((index / questionCount) * 100) : 0;
    }, [unlimited, answeredCount, correctTotal, index, questionCount, queue.length]);

    const activeTeam = currentTeam === 1 ? team1 : team2;
    const displayName = mode === 'single' ? player.name : activeTeam.name;
    const showAvatar =
        !!profile?.avatar_url && displayName === myDisplayName;
    const displayScore = mode === 'single' ? player.score : activeTeam.score;
    const displayCorrect = mode === 'single' ? player.correct : activeTeam.correct;

    const timerClass =
        timer <= 10 ? 'danger' : timer <= 20 ? 'warn' : '';

    if (!current) return null;

    return (
        <section className="screen quiz-shell">
            {/* HUD */}
            <div className="quiz-topbar">
                <span className="hud-chip">
                    {showAvatar ? (
                        <img className="hud-avatar" src={profile!.avatar_url!} alt="" />
                    ) : (
                        <i className="fas fa-user" />
                    )}{' '}
                    {displayName}
                </span>
                {unlimited && (
                    <span className="hud-chip endless">
                        <i className="fas fa-infinity" /> لا نهائي
                    </span>
                )}
                <span className="hud-chip score">
                    <i className="fas fa-star" /> {displayScore}
                </span>
                <span className="hud-chip correct">
                    <i className="fas fa-check" /> {displayCorrect}
                </span>

                <div className="quiz-controls">
                    <button
                        className="ctrl-btn"
                        onClick={props.onToggleTheme}
                        title="تبديل الوضع"
                    >
                        <i className={`fas ${settings.theme === 'light' ? 'fa-sun' : 'fa-moon'}`} />
                    </button>
                    <button
                        className="ctrl-btn"
                        onClick={props.onToggleTimer}
                        title="إيقاف/تشغيل المؤقت"
                    >
                        <i className={`fas ${settings.timerActive ? 'fa-pause' : 'fa-play'}`} />
                    </button>
                    <button
                        className="ctrl-btn"
                        onClick={props.onToggleSound}
                        title="إيقاف/تشغيل الصوت"
                    >
                        <i className={`fas ${settings.soundEnabled ? 'fa-volume-up' : 'fa-volume-mute'}`} />
                    </button>
                    <button
                        className="ctrl-btn danger"
                        onClick={endGameEarly}
                        title="إنهاء الاختبار"
                    >
                        <i className="fas fa-flag-checkered" />
                    </button>
                    <button
                        className="ctrl-btn"
                        onClick={props.onRestart}
                        title="إعادة البدء"
                    >
                        <i className="fas fa-rotate-right" />
                    </button>
                </div>
            </div>

            {/* Progress */}
            <div className="progress-track">
                <div className="progress-fill" style={{ width: `${progress}%` }} />
            </div>
            <div className="progress-meta">
                <span>
                    {questionsDB[category].name} —{' '}
                    {unlimited ? 'وضع لا نهائي' : `سؤال ${index + 1} من ${questionCount}`}
                </span>
                <span>{progress}%</span>
            </div>

            {/* Question */}
            <div className="question-card" key={index}>
                <div
                    className={`question-inner q-enter ${mode === 'dual' ? `team${currentTeam}` : ''}`}
                >
                    <div className="question-meta">
                        <span className={`q-badge ${current.difficulty}`}>
                            {DIFFICULTY_LABEL[current.difficulty]}
                        </span>
                        <span className="q-counter">
                            {unlimited ? `#${index + 1}` : `${index + 1} / ${questionCount}`}
                        </span>
                        {settings.timerActive && (
                            <span className={`timer-pill ${timerClass}`}>
                                <i className="fas fa-clock" /> {timer}
                            </span>
                        )}
                    </div>
                    <div className="question-text">{current.question}</div>
                </div>
            </div>

            {/* Options */}
            <div className="options-grid">
                {current.options.map((opt, i) => {
                    let cls = 'option-btn';
                    if (phase === 'revealed') {
                        if (opt === current.answer) cls += ' correct';
                        else if (opt === selected && opt !== current.answer) cls += ' wrong';
                        else cls += ' dim';
                    }
                    return (
                        <button
                            key={`${index}-${i}`}
                            className={cls}
                            style={{ animationDelay: `${i * 70}ms` }}
                            disabled={phase === 'revealed'}
                            onClick={() => selectAnswer(opt, current.answer)}
                        >
                            <span className="option-letter">{LETTERS[i]}</span>
                            <span>{opt}</span>
                        </button>
                    );
                })}
            </div>

            {phase === 'revealed' && (
                <div className="auto-advance">
                    <i className="fas fa-forward" /> التالي تلقائياً...
                </div>
            )}
        </section>
    );
}
