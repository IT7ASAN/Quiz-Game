import { useCallback, useEffect, useState } from 'react';
import ModeSelect from './components/ModeSelect';
import NameInput from './components/NameInput';
import CategorySelect from './components/CategorySelect';
import QuizScreen from './components/QuizScreen';
import ResultsScreen from './components/ResultsScreen';
import OnlineLobby from './components/OnlineLobby';
import OnlineSetup, { type OnlineMeta } from './components/OnlineSetup';
import OnlineGame from './components/OnlineGame';
import AuthScreen from './components/AuthScreen';
import ProfileScreen from './components/ProfileScreen';
import AdminScreen from './components/AdminScreen';
import ToastHost from './components/ToastHost';
import { useAuth } from './auth/AuthContext';
import { notify } from './lib/notify';
import {
    closeInvite,
    sendChallengeInvite,
    subscribeInvites,
    subscribePendingRequests,
    type ChallengeInvite,
} from './lib/account';
import type { Profile } from './lib/account';
import { PeerSession, type SessionRole } from './net/peer';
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
    const { user, profile, ready } = useAuth();
    const [guestMode, setGuestMode] = useState(
        () => localStorage.getItem('quizGuest') === '1',
    );
    const enterGuestMode = useCallback(() => {
        localStorage.setItem('quizGuest', '1');
        setGuestMode(true);
    }, []);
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

    // online session state
    const [session, setSession] = useState<PeerSession | null>(null);
    const [onlineRole, setOnlineRole] = useState<SessionRole>('host');
    const [onlineName, setOnlineName] = useState('');
    const [roomCode, setRoomCode] = useState('');
    const [onlineCategory, setOnlineCategory] = useState<CategoryId | null>(null);
    const [onlineCount, setOnlineCount] = useState(10);
    const [onlineMeta, setOnlineMeta] = useState<OnlineMeta | null>(null);
    const [updateAvail, setUpdateAvail] = useState(false);

    // apply theme to <html>
    useEffect(() => {
        document.documentElement.dataset.theme = settings.theme;
        localStorage.setItem('quizTheme', settings.theme);
    }, [settings.theme]);

    useEffect(() => {
        setSoundEnabled(settings.soundEnabled);
    }, [settings.soundEnabled]);

    const profileName = profile?.display_name || profile?.username || '';

    const selectMode = (m: GameMode) => {
        setMode(m);
        setQuestionCount(LIMITS[m].default);
        if (user) {
            const name = profileName || 'اللاعب';
            setPlayerName(name);
            setTeam1Name('');
            setTeam2Name('');
            setScreen('category');
        } else {
            setScreen('name');
        }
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

    // ---------- online flow ----------
    const onlineReady = (s: PeerSession, role: SessionRole, name: string) => {
        setSession(s);
        setOnlineRole(role);
        setOnlineName(name);
        setRoomCode(s.code);
        setOnlineCategory(null);
        setScreen('online-setup');
    };

    const onlineStart = (cat: CategoryId, count: number, meta?: OnlineMeta) => {
        setOnlineCategory(cat);
        setOnlineCount(count);
        setOnlineMeta(meta ?? null);
        setScreen('online-game');
    };

    const onlineExit = () => {
        session?.close();
        setSession(null);
        setOnlineCategory(null);
        setScreen('mode');
    };

    const toggleTimer = () =>
        setSettings((s) => ({ ...s, timerActive: !s.timerActive }));
    const toggleSound = () =>
        setSettings((s) => ({ ...s, soundEnabled: !s.soundEnabled }));
    const toggleTheme = () =>
        setSettings((s) => ({ ...s, theme: s.theme === 'dark' ? 'light' : 'dark' }));

    // ---------- account gate ----------
    // Show the auth screen until the user logs in or chooses guest play.
    // When Firebase isn't configured yet the screen explains that and
    // still offers guest play.
    const needsAuth = ready && !user && !guestMode;
    const showSplash = !ready;

    // deep link: ?room=CODE → jump straight to the online lobby
    useEffect(() => {
        const room = new URLSearchParams(window.location.search).get('room');
        if (room) {
            enterGuestMode();
            setScreen('online-lobby');
        }
    }, [enterGuestMode]);

    // ---------- friend challenge (creates a room as host) ----------
    const challengeFriend = useCallback(async (friend: Profile) => {
        const { session: s, code } = await PeerSession.createRoom({ format: 'ffa', teamCount: 1, teamSize: 1 });
        setSession(s);
        setOnlineRole('host');
        setOnlineName(profile?.display_name || profile?.username || 'المضيف');
        setRoomCode(code);
        setOnlineCategory(null);
        setScreen('online-setup');
        if (user?.uid && friend.id !== user.uid) {
            void sendChallengeInvite(
                friend.id,
                user.uid,
                profile?.display_name || profile?.username || 'صديق',
                code,
            ).catch(() => {});
        }
    }, [profile, user]);

    // ---------- update check: poll version.json, banner when newer build exists ----------
    useEffect(() => {
        const check = async () => {
            try {
                const r = await fetch(`${import.meta.env.BASE_URL}version.json?_=${Date.now()}`, {
                    cache: 'no-store',
                });
                if (!r.ok) return;
                const v = (await r.json()) as { builtAt?: string };
                if (v.builtAt && v.builtAt > __BUILD_TIME__) setUpdateAvail(true);
            } catch {
                /* offline or not deployed yet */
            }
        };
        void check();
        const id = setInterval(check, 60000);
        const onVis = () => {
            if (document.visibilityState === 'visible') void check();
        };
        document.addEventListener('visibilitychange', onVis);
        return () => {
            clearInterval(id);
            document.removeEventListener('visibilitychange', onVis);
        };
    }, []);

    // ---------- friend request notifications ----------
    useEffect(() => {
        if (!user) return;
        const seen = new Set<string>();
        let first = true;
        return subscribePendingRequests(user.uid, (reqs) => {
            reqs.forEach((r) => {
                if (seen.has(r.id)) return;
                seen.add(r.id);
                if (first) return;
                const name = r.other?.display_name || r.other?.username || 'لاعب';
                notify(`📩 طلب صداقة جديد من ${name}`);
            });
            first = false;
        });
    }, [user]);

    // ---------- challenge invite notifications ----------
    const joinInvite = useCallback(
        async (inv: ChallengeInvite) => {
            try {
                const session = await PeerSession.joinRoom(inv.code);
                void closeInvite(inv.id).catch(() => {});
                onlineReady(session, 'guest', profileName || 'لاعب');
            } catch {
                notify('تعذر الانضمام — الغرفة قد تكون ممتلئة أو منتهية');
            }
        },
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [profileName],
    );

    useEffect(() => {
        if (!user) return;
        const seen = new Set<string>();
        let first = true;
        return subscribeInvites(user.uid, (invites) => {
            invites.forEach((inv) => {
                if (inv.accepted || seen.has(inv.id)) return;
                seen.add(inv.id);
                if (first) return;
                notify(`⚔️ ${inv.from_name} يتحداك للعب!`, {
                    label: 'انضم للغرفة',
                    run: () => void joinInvite(inv),
                });
            });
            first = false;
        });
    }, [user, joinInvite]);

    return (
        <div className="page">
            <div className="arena" aria-hidden>
                <div className="blob b1" />
                <div className="blob b2" />
                <div className="blob b3" />
            </div>

            {showSplash && (
                <div className="splash">
                    <div className="hero-emblem">
                        <i className="fa-solid fa-trophy" />
                    </div>
                    <h1 className="splash-title">تحدي المعلومات</h1>
                </div>
            )}

            {needsAuth && <AuthScreen onGuest={enterGuestMode} />}

            {!needsAuth && screen === 'mode' && (
                <ModeSelect
                    onSelect={selectMode}
                    onOnline={() => setScreen('online-lobby')}
                />
            )}

            {/* profile shortcut */}
            {user && !needsAuth && ['mode', 'online-lobby', 'online-setup', 'name', 'category'].includes(screen) && (
                <button
                    className="ctrl-btn"
                    style={{ position: 'fixed', top: 'calc(16px + env(safe-area-inset-top, 0px))', insetInlineEnd: 16, zIndex: 50, width: 46, height: 46, borderRadius: '50%' }}
                    onClick={() => setScreen('profile')}
                    title="حسابي"
                >
                    {profile?.avatar_url ? (
                        <img src={profile.avatar_url} alt="" style={{ width: '100%', height: '100%', borderRadius: '50%', objectFit: 'cover' }} />
                    ) : (
                        <i className="fas fa-user" />
                    )}
                </button>
            )}

            {!needsAuth && screen === 'profile' && (
                <ProfileScreen
                    onChallenge={(f) => void challengeFriend(f)}
                    onAdmin={() => setScreen('admin')}
                    onBack={() => setScreen('mode')}
                />
            )}

            {!needsAuth && screen === 'name' && !user && (
                <NameInput
                    mode={mode}
                    initialPlayer={playerName}
                    initialTeam1={team1Name}
                    initialTeam2={team2Name}
                    onBack={() => setScreen('mode')}
                    onContinue={continueFromNames}
                />
            )}

            {!needsAuth && screen === 'category' && (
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
                    onBack={() => setScreen(user ? 'mode' : 'name')}
                />
            )}

            {!needsAuth && screen === 'quiz' && category && (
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

            {!needsAuth && screen === 'online-lobby' && (
                <OnlineLobby
                    onReady={onlineReady}
                    onBack={() => setScreen('mode')}
                    initialName={profileName}
                />
            )}

            {!needsAuth && screen === 'online-setup' && session && (
                <OnlineSetup
                    session={session}
                    role={onlineRole}
                    roomCode={roomCode}
                    name={onlineName}
                    onStart={onlineStart}
                    onExit={onlineExit}
                />
            )}

            {!needsAuth && screen === 'online-game' && session && onlineCategory && (
                <OnlineGame
                    session={session}
                    role={onlineRole}
                    myName={onlineName}
                    category={onlineCategory}
                    questionCount={onlineCount}
                    roomCode={roomCode}
                    meta={onlineMeta ?? undefined}
                    onExit={onlineExit}
                />
            )}

            {!needsAuth && screen === 'admin' && (
                <AdminScreen onBack={() => setScreen('mode')} />
            )}

            <ToastHost />

            {updateAvail && (
                <div className="update-banner">
                    <i className="fas fa-arrows-rotate" />
                    <span>تحديث جديد متوفر للعبة</span>
                    <button onClick={() => window.location.reload()}>حدّث الآن</button>
                </div>
            )}

            {!needsAuth && screen === 'results' && result && (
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
