import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useState,
    type ReactNode,
} from 'react';
import {
    createUserWithEmailAndPassword,
    onAuthStateChanged,
    signInWithEmailAndPassword,
    signOut,
    type User,
} from 'firebase/auth';
import { auth, isFirebaseConfigured } from '../lib/firebase';
import {
    createProfile,
    ensureAdminRole,
    getMyProfile,
    isUsernameTaken,
    updateProfile,
    usernameToEmail,
    type Profile,
} from '../lib/account';

interface AuthState {
    configured: boolean;
    loading: boolean;
    user: User | null;
    profile: Profile | null;
    ready: boolean;
    login: (username: string, password: string) => Promise<string | null>;
    signup: (username: string, password: string, displayName: string) => Promise<string | null>;
    logout: () => Promise<void>;
    refreshProfile: () => Promise<void>;
    saveProfile: (patch: Partial<Pick<Profile, 'display_name' | 'avatar_url'>>) => Promise<void>;
}

const AuthCtx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [profile, setProfile] = useState<Profile | null>(null);
    const [loading, setLoading] = useState(isFirebaseConfigured);
    const [ready, setReady] = useState(!isFirebaseConfigured);

    const refreshProfile = useCallback(async () => {
        if (!user || !auth) {
            setProfile(null);
            return;
        }
        let p = await getMyProfile(user.uid);
        if (p?.username === 'it7asan' && p.role !== 'admin') {
            await ensureAdminRole(user.uid).catch(() => {});
            p = await getMyProfile(user.uid);
        }
        if (p?.banned) {
            await signOut(auth!).catch(() => {});
            setProfile(null);
            return;
        }
        if (!p) {
            // profile doc missing — create from auth metadata
            const username =
                (user.displayName ?? '').toLowerCase().replace(/\s+/g, '') ||
                user.email?.split('@')[0] ||
                'player';
            try {
                await createProfile(user.uid, username, user.displayName || username);
            } catch {
                /* username may already exist — retry read */
            }
            p = await getMyProfile(user.uid);
        }
        setProfile(p);
    }, [user]);

    useEffect(() => {
        if (!isFirebaseConfigured || !auth) {
            setReady(true);
            return;
        }
        const unsub = onAuthStateChanged(auth, (u) => {
            setUser(u);
            setLoading(false);
            setReady(true);
        });
        return unsub;
    }, []);

    useEffect(() => {
        void refreshProfile();
    }, [refreshProfile]);

    const login = useCallback(async (username: string, password: string) => {
        if (!auth) return 'الخدمة غير مفعّلة بعد';
        try {
            await signInWithEmailAndPassword(auth, usernameToEmail(username), password);
            return null;
        } catch (e) {
            return mapAuthError(e);
        }
    }, []);

    const signup = useCallback(
        async (username: string, password: string, displayName: string) => {
            if (!auth) return 'الخدمة غير مفعّلة بعد';
            const uname = username.trim().toLowerCase();
            if (uname.length < 3) return 'اسم المستخدم قصير جداً (3+ أحرف)';
            if (!/^[a-z0-9_.-]+$/.test(uname))
                return 'اسم المستخدم: أحرف إنجليزية صغيرة وأرقام و _ . - فقط';
            if (password.length < 6) return 'كلمة المرور قصيرة (6+ أحرف)';
            try {
                if (await isUsernameTaken(uname)) return 'اسم المستخدم محجوز — جرّب غيره';
            } catch {
                /* profiles read may fail if rules not deployed yet */
            }

            try {
                const cred = await createUserWithEmailAndPassword(
                    auth,
                    usernameToEmail(uname),
                    password,
                );
                await createProfile(
                    cred.user.uid,
                    uname,
                    displayName.trim() || uname,
                );
                return null;
            } catch (e) {
                return mapAuthError(e);
            }
        },
        [],
    );

    const logout = useCallback(async () => {
        if (auth) await signOut(auth);
        setProfile(null);
    }, []);

    const saveProfile = useCallback(
        async (patch: Partial<Pick<Profile, 'display_name' | 'avatar_url'>>) => {
            if (!user) return;
            await updateProfile(user.uid, patch);
            await refreshProfile();
        },
        [user, refreshProfile],
    );

    const value = useMemo<AuthState>(
        () => ({
            configured: isFirebaseConfigured,
            loading,
            user,
            profile,
            ready,
            login,
            signup,
            logout,
            refreshProfile,
            saveProfile,
        }),
        [loading, user, profile, ready, login, signup, logout, refreshProfile, saveProfile],
    );

    return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export function useAuth(): AuthState {
    const ctx = useContext(AuthCtx);
    if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
    return ctx;
}

function mapAuthError(e: unknown): string {
    const code = (e as { code?: string })?.code ?? '';
    const msg = String((e as { message?: string })?.message ?? e);
    const m = msg.toLowerCase();
    if (code === 'auth/invalid-credential' || m.includes('invalid-credential') || m.includes('invalid login'))
        return 'اسم المستخدم أو كلمة المرور غير صحيحة';
    if (code === 'auth/email-already-in-use' || m.includes('already in use'))
        return 'هذا الحساب مسجل مسبقاً — سجّل دخولك';
    if (code === 'auth/weak-password' || m.includes('weak'))
        return 'كلمة المرور ضعيفة (6+ أحرف)';
    if (code === 'auth/too-many-requests') return 'محاولات كثيرة — انتظر قليلاً';
    return msg;
}
