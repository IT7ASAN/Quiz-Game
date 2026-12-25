import type { Session, User } from '@supabase/supabase-js';
import { supabase } from './supabase';

export interface Profile {
    id: string;
    username: string;
    display_name: string;
    avatar_url: string | null;
    created_at?: string;
}

/** Synthetic email so username+password auth works without real email. */
export function usernameToEmail(username: string): string {
    return `${username.trim().toLowerCase()}@quizgame.local`;
}

export async function getMyProfile(userId: string): Promise<Profile | null> {
    if (!supabase) return null;
    const { data } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle();
    return (data as Profile) ?? null;
}

export async function isUsernameTaken(username: string): Promise<boolean> {
    if (!supabase) return false;
    const { data } = await supabase
        .from('profiles')
        .select('id')
        .eq('username', username.trim().toLowerCase())
        .maybeSingle();
    return Boolean(data);
}

export async function findUserByUsername(username: string): Promise<Profile | null> {
    if (!supabase) return null;
    const { data } = await supabase
        .from('profiles')
        .select('*')
        .eq('username', username.trim().toLowerCase())
        .maybeSingle();
    return (data as Profile) ?? null;
}

export async function updateProfile(
    userId: string,
    patch: Partial<Pick<Profile, 'display_name' | 'avatar_url'>>,
): Promise<void> {
    if (!supabase) return;
    await supabase.from('profiles').update(patch).eq('id', userId);
}

export interface FriendRequest {
    id: string;
    requester_id: string;
    addressee_id: string;
    status: 'pending' | 'accepted';
    created_at?: string;
    other?: Profile; // joined profile of the counterpart
}

export async function sendFriendRequest(addresseeId: string): Promise<{ error?: string }> {
    if (!supabase) return { error: 'non-configured' };
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { error: 'غير مسجل الدخول' };
    if (user.id === addresseeId) return { error: 'لا يمكنك إضافة نفسك' };

    // already friends or pending?
    const { data: existing } = await supabase
        .from('friendships')
        .select('*')
        .or(
            `and(requester_id.eq.${user.id},addressee_id.eq.${addresseeId}),and(requester_id.eq.${addresseeId},addressee_id.eq.${user.id})`,
        )
        .maybeSingle();
    if (existing) {
        return {
            error:
                existing.status === 'accepted'
                    ? 'أنتما صديقان بالفعل'
                    : 'يوجد طلب صداقة معلق',
        };
    }

    const { error } = await supabase.from('friendships').insert({
        requester_id: user.id,
        addressee_id: addresseeId,
        status: 'pending',
    });
    return error ? { error: error.message } : {};
}

export async function listFriends(userId: string): Promise<Profile[]> {
    if (!supabase) return [];
    const { data } = await supabase
        .from('friendships')
        .select('requester_id, addressee_id')
        .eq('status', 'accepted')
        .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`);
    if (!data?.length) return [];
    const ids = data.map((f) => (f.requester_id === userId ? f.addressee_id : f.requester_id));
    const { data: profiles } = await supabase.from('profiles').select('*').in('id', ids);
    return (profiles as Profile[]) ?? [];
}

export async function listPendingRequests(userId: string): Promise<FriendRequest[]> {
    if (!supabase) return [];
    const { data } = await supabase
        .from('friendships')
        .select('*')
        .eq('addressee_id', userId)
        .eq('status', 'pending');
    const reqs = (data as FriendRequest[]) ?? [];
    if (!reqs.length) return [];
    const ids = reqs.map((r) => r.requester_id);
    const { data: profiles } = await supabase.from('profiles').select('*').in('id', ids);
    const byId = new Map((profiles as Profile[] ?? []).map((p) => [p.id, p]));
    return reqs.map((r) => ({ ...r, other: byId.get(r.requester_id) }));
}

export async function respondFriendRequest(id: string, accept: boolean): Promise<void> {
    if (!supabase) return;
    if (accept) {
        await supabase.from('friendships').update({ status: 'accepted' }).eq('id', id);
    } else {
        await supabase.from('friendships').delete().eq('id', id);
    }
}

export async function removeFriend(friendId: string): Promise<void> {
    if (!supabase) return;
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    await supabase
        .from('friendships')
        .delete()
        .or(
            `and(requester_id.eq.${user.id},addressee_id.eq.${friendId}),and(requester_id.eq.${friendId},addressee_id.eq.${user.id})`,
        );
}

export function onAuthChange(cb: (session: Session | null, user: User | null) => void) {
    if (!supabase) return () => {};
    const { data } = supabase.auth.onAuthStateChange((_e, session) => {
        cb(session, session?.user ?? null);
    });
    return () => data.subscription.unsubscribe();
}
