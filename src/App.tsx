import { useCallback, useEffect, useState } from 'react';
import ModeSelect from './components/ModeSelect';
import NameInput from './components/NameInput';
import CategorySelect from './components/CategorySelect';
import QuizScreen from './components/QuizScreen';
import ResultsScreen from './components/ResultsScreen';
import { LIMITS } from './game/engine';
import { setSoundEnabled } from './audio';
import type {
    CategoryId,
    GameMode,
    GameResult,
    GameSettings,
    Screen,
} from './types';

export default function App() {
    const [screen, setScreen] = useState<Screen>('mode');
    const [mode, setMode] = useState<GameMode>('single');
    const [playerName, setPlayerName] = useState('');
    const [team1Name, setTeam1Name] = useState('');
    const [team2Name, setTeam2Name] = useState('');
    const [category, setCategory] = useState<CategoryId | null>(null);
    const [questionCount, setQuestionCount] = useState<number>(LIMITS.single.default);
    const [unlimited, setUnlimited] = useState(false);
    const [settings, setSettings] = useState<GameSettings>(() => ({
        theme: (localStorage.getItem('quizTheme') as GameSettings['theme']) || 'dark',
        timerActive: true,
        soundEnabled: true,
    }));
    const [result, setResult] = useState<GameResult | null>(null);
    const [round, setRound] = useState(0);

    // apply theme to <html>
    useEffect(() => {
        document.documentElement.dataset.theme = settings.theme;
        localStorage.setItem('quizTheme', settings.theme);
    }, [settings.theme]);

    useEffect(() => {
        setSoundEnabled(settings.soundEnabled);
    }, [settings.soundEnabled]);

    const selectMode = (m: GameMode) => {
        setMode(m);
        setQuestionCount(LIMITS[m].default);
        setScreen('name');
    };

    const continueFromNames = (p: string, t1: string, t2: string) => {
        setPlayerName(p);
        setTeam1Name(t1);
        setTeam2Name(t2);
        setScreen('category');
    };

    const startQuiz = useCallback(() => {
        if (!category) return;
        setResult(null);
        setScreen('quiz');
    }, [category]);

    const finishQuiz = useCallback((r: GameResult) => {
        setResult(r);
        setScreen('results');
    }, []);

    const replay = () => {
        setRound((r) => r + 1);
        setResult(null);
        setScreen('quiz');
    };

    const changeCategory = () => {
        setResult(null);
        setScreen('category');
    };

    const restart = () => {
        setCategory(null);
        setUnlimited(false);
        setResult(null);
        setScreen('mode');
    };

    const toggleTimer = () =>
        setSettings((s) => ({ ...s, timerActive: !s.timerActive }));
    const toggleSound = () =>
        setSettings((s) => ({ ...s, soundEnabled: !s.soundEnabled }));
    const toggleTheme = () =>
        setSettings((s) => ({ ...s, theme: s.theme === 'dark' ? 'light' : 'dark' }));

    return (
        <div className="page">
            <div className="arena" aria-hidden>
                <div className="blob b1" />
                <div className="blob b2" />
                <div className="blob b3" />
            </div>

            {screen === 'mode' && <ModeSelect onSelect={selectMode} />}

            {screen === 'name' && (
                <NameInput
                    mode={mode}
                    initialPlayer={playerName}
                    initialTeam1={team1Name}
                    initialTeam2={team2Name}
                    onBack={() => setScreen('mode')}
                    onContinue={continueFromNames}
                />
            )}

            {screen === 'category' && (
                <CategorySelect
                    mode={mode}
                    category={category}
                    questionCount={questionCount}
                    unlimited={unlimited}
                    onSelectCategory={setCategory}
                    onCountChange={(n) => {
                        const c = Math.min(LIMITS[mode].max, Math.max(LIMITS[mode].min, n));
                        setQuestionCount(c);
                    }}
                    onUnlimitedChange={setUnlimited}
                    onStart={startQuiz}
                    onBack={() => setScreen('name')}
                />
            )}

            {screen === 'quiz' && category && (
                <QuizScreen
                    key={round}
                    mode={mode}
                    category={category}
                    unlimited={unlimited}
                    questionCount={questionCount}
                    playerName={playerName}
                    team1Name={team1Name}
                    team2Name={team2Name}
                    settings={settings}
                    onToggleTheme={toggleTheme}
                    onToggleTimer={toggleTimer}
                    onToggleSound={toggleSound}
                    onFinish={finishQuiz}
                    onRestart={restart}
                />
            )}

            {screen === 'results' && result && (
                <ResultsScreen
                    result={result}
                    team1Name={team1Name}
                    team2Name={team2Name}
                    onReplay={replay}
                    onChangeCategory={changeCategory}
                    onRestart={restart}
                />
            )}
        </div>
    );
}
