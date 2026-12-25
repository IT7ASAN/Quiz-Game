import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useState,
    type ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import {
    getMyProfile,
    isUsernameTaken,
    onAuthChange,
    updateProfile,
    usernameToEmail,
    type Profile,
} from '../lib/account';

interface AuthState {
    configured: boolean;
    loading: boolean;
    user: User | null;
    session: Session | null;
    profile: Profile | null;
    /** true once we know whether a session exists */
    ready: boolean;
    login: (username: string, password: string) => Promise<string | null>;
    signup: (username: string, password: string, displayName: string) => Promise<string | null>;
    logout: () => Promise<void>;
    refreshProfile: () => Promise<void>;
    saveProfile: (patch: Partial<Pick<Profile, 'display_name' | 'avatar_url'>>) => Promise<void>;
}

const AuthCtx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
    const [session, setSession] = useState<Session | null>(null);
    const [user, setUser] = useState<User | null>(null);
    const [profile, setProfile] = useState<Profile | null>(null);
    const [loading, setLoading] = useState(isSupabaseConfigured);
    const [ready, setReady] = useState(!isSupabaseConfigured);

    const refreshProfile = useCallback(async () => {
        if (!user) {
            setProfile(null);
            return;
        }
        const p = await getMyProfile(user.id);
        setProfile(p);
        // auto-create profile row if missing (e.g. trigger failed)
        if (!p && supabase) {
            const username = user.email?.split('@')[0] ?? 'player';
            await supabase.from('profiles').upsert({
                id: user.id,
                username,
                display_name: username,
            });
            setProfile(await getMyProfile(user.id));
        }
    }, [user]);

    useEffect(() => {
        if (!isSupabaseConfigured || !supabase) {
            setReady(true);
            return;
        }
        // initial session
        supabase.auth.getSession().then(({ data }) => {
            setSession(data.session);
            setUser(data.session?.user ?? null);
            setLoading(false);
            setReady(true);
        });
        const unsub = onAuthChange((s, u) => {
            setSession(s);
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
        if (!supabase) return 'الخدمة غير مفعّلة بعد';
        const { error } = await supabase.auth.signInWithPassword({
            email: usernameToEmail(username),
            password,
        });
        return error ? mapAuthError(error.message) : null;
    }, []);

    const signup = useCallback(
        async (username: string, password: string, displayName: string) => {
            if (!supabase) return 'الخدمة غير مفعّلة بعد';
            const uname = username.trim().toLowerCase();
            if (uname.length < 3) return 'اسم المستخدم قصير جداً (3+ أحرف)';
            if (password.length < 6) return 'كلمة المرور قصيرة (6+ أحرف)';
            if (await isUsernameTaken(uname)) return 'اسم المستخدم محجوز — جرّب غيره';

            const { data, error } = await supabase.auth.signUp({
                email: usernameToEmail(uname),
                password,
                options: {
                    data: { username: uname, display_name: displayName.trim() || uname },
                },
            });
            if (error) return mapAuthError(error.message);
            if (!data.session) {
                return 'تم إنشاء الحساب — فعّل البريد أو تحقق من إعدادات Supabase (تأكيد البريد)' ;
            }
            return null;
        },
        [],
    );

    const logout = useCallback(async () => {
        await supabase?.auth.signOut();
        setProfile(null);
    }, []);

    const saveProfile = useCallback(
        async (patch: Partial<Pick<Profile, 'display_name' | 'avatar_url'>>) => {
            if (!user) return;
            await updateProfile(user.id, patch);
            await refreshProfile();
        },
        [user, refreshProfile],
    );

    const value = useMemo<AuthState>(
        () => ({
            configured: isSupabaseConfigured,
            loading,
            user,
            session,
            profile,
            ready,
            login,
            signup,
            logout,
            refreshProfile,
            saveProfile,
        }),
        [loading, user, session, profile, ready, login, signup, logout, refreshProfile, saveProfile],
    );

    return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export function useAuth(): AuthState {
    const ctx = useContext(AuthCtx);
    if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
    return ctx;
}

function mapAuthError(msg: string): string {
    const m = msg.toLowerCase();
    if (m.includes('invalid login')) return 'اسم المستخدم أو كلمة المرور غير صحيحة';
    if (m.includes('already registered')) return 'هذا الحساب مسجل مسبقاً — سجّل دخولك';
    if (m.includes('password')) return 'كلمة المرور غير صحيحة أو ضعيفة';
    return msg;
}
