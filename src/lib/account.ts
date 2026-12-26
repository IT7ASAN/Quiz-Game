import {
    collection,
    deleteDoc,
    doc,
    getDoc,
    getDocs,
    onSnapshot,
    query,
    serverTimestamp,
    setDoc,
    updateDoc,
    where,
} from 'firebase/firestore';
import { db } from './firebase';

export const ADMIN_USERNAME = 'it7asan';

export interface Profile {
    id: string;
    username: string;
    display_name: string;
    avatar_url: string | null;
    role?: 'admin' | 'user';
    banned?: boolean;
    created_at?: unknown;
}

export interface FriendRequest {
    id: string;
    requester_id: string;
    addressee_id: string;
    status: 'pending' | 'accepted';
    other?: Profile;
}

/** Synthetic email so username+password auth works without real email. */
export function usernameToEmail(username: string): string {
    return `${username.trim().toLowerCase()}@quizgame.local`;
}

function requireDb() {
    if (!db) throw new Error('Firebase not configured');
    return db;
}

async function getProfileDoc(uid: string): Promise<Profile | null> {
    const snap = await getDoc(doc(requireDb(), 'profiles', uid));
    return snap.exists() ? ({ ...(snap.data() as Profile), id: snap.id }) : null;
}

export async function getMyProfile(userId: string): Promise<Profile | null> {
    return getProfileDoc(userId);
}

export async function createProfile(
    userId: string,
    username: string,
    displayName: string,
): Promise<void> {
    const uname = username.trim().toLowerCase();
    await setDoc(doc(requireDb(), 'profiles', userId), {
        username: uname,
        display_name: displayName.trim() || username,
        avatar_url: null,
        role: uname === ADMIN_USERNAME ? 'admin' : 'user',
        banned: false,
        created_at: serverTimestamp(),
    });
}

export async function isUsernameTaken(username: string): Promise<boolean> {
    const q = query(
        collection(requireDb(), 'profiles'),
        where('username', '==', username.trim().toLowerCase()),
    );
    const snap = await getDocs(q);
    return !snap.empty;
}

export async function findUserByUsername(username: string): Promise<Profile | null> {
    const q = query(
        collection(requireDb(), 'profiles'),
        where('username', '==', username.trim().toLowerCase()),
    );
    const snap = await getDocs(q);
    if (snap.empty) return null;
    return { ...(snap.docs[0].data() as Profile), id: snap.docs[0].id };
}

export async function updateProfile(
    userId: string,
    patch: Partial<Pick<Profile, 'display_name' | 'avatar_url'>>,
): Promise<void> {
    await updateDoc(doc(requireDb(), 'profiles', userId), patch);
}

/** All friendship docs between two users (either direction). */
async function friendshipDocsBetween(a: string, b: string) {
    const col = collection(requireDb(), 'friendships');
    const [q1, q2] = await Promise.all([
        getDocs(query(col, where('requester_id', '==', a), where('addressee_id', '==', b))),
        getDocs(query(col, where('requester_id', '==', b), where('addressee_id', '==', a))),
    ]);
    return [...q1.docs, ...q2.docs];
}

export async function sendFriendRequest(
    requesterId: string,
    addresseeId: string,
): Promise<{ error?: string }> {
    if (requesterId === addresseeId) return { error: 'لا يمكنك إضافة نفسك' };

    const existing = await friendshipDocsBetween(requesterId, addresseeId);
    if (existing.length) {
        const st = existing[0].data().status as string;
        return {
            error:
                st === 'accepted' ? 'أنتما صديقان بالفعل' : 'يوجد طلب صداقة معلق',
        };
    }

    await setDoc(doc(collection(requireDb(), 'friendships')), {
        requester_id: requesterId,
        addressee_id: addresseeId,
        status: 'pending',
        created_at: serverTimestamp(),
    });
    return {};
}

export async function listFriends(userId: string): Promise<Profile[]> {
    const col = collection(requireDb(), 'friendships');
    const [asRequester, asAddressee] = await Promise.all([
        getDocs(query(col, where('requester_id', '==', userId), where('status', '==', 'accepted'))),
        getDocs(query(col, where('addressee_id', '==', userId), where('status', '==', 'accepted'))),
    ]);
    const ids = [
        ...asRequester.docs.map((d) => d.data().addressee_id as string),
        ...asAddressee.docs.map((d) => d.data().requester_id as string),
    ];
    const profiles = await Promise.all(ids.map((id) => getProfileDoc(id)));
    return profiles.filter((p): p is Profile => p !== null);
}

export async function listPendingRequests(userId: string): Promise<FriendRequest[]> {
    const q = query(
        collection(requireDb(), 'friendships'),
        where('addressee_id', '==', userId),
        where('status', '==', 'pending'),
    );
    const snap = await getDocs(q);
    const reqs: FriendRequest[] = [];
    for (const d of snap.docs) {
        const f = d.data();
        reqs.push({
            id: d.id,
            requester_id: f.requester_id,
            addressee_id: f.addressee_id,
            status: 'pending',
            other: (await getProfileDoc(f.requester_id)) ?? undefined,
        });
    }
    return reqs;
}

export async function respondFriendRequest(id: string, accept: boolean): Promise<void> {
    if (accept) {
        await updateDoc(doc(requireDb(), 'friendships', id), { status: 'accepted' });
    } else {
        await deleteDoc(doc(requireDb(), 'friendships', id));
    }
}

export async function removeFriend(userId: string, friendId: string): Promise<void> {
    const docs = await friendshipDocsBetween(userId, friendId);
    await Promise.all(docs.map((d) => deleteDoc(d.ref)));
}


// ---------- admin helpers ----------

/** Promote the it7asan account to admin (self-service, rules allow it). */
export async function ensureAdminRole(userId: string): Promise<void> {
    const p = await getProfileDoc(userId);
    if (p && p.username === ADMIN_USERNAME && p.role !== 'admin') {
        await updateDoc(doc(requireDb(), 'profiles', userId), { role: 'admin' });
    }
}

export async function setUserBanned(userId: string, banned: boolean): Promise<void> {
    await updateDoc(doc(requireDb(), 'profiles', userId), { banned });
}

export async function listAllProfiles(): Promise<Profile[]> {
    const snap = await getDocs(collection(requireDb(), 'profiles'));
    return snap.docs.map((d) => ({ ...(d.data() as Profile), id: d.id }));
}

/** Remove a user's profile + friendships + room entries (auth account remains). */
export async function deleteUserData(userId: string): Promise<void> {
    const dbi = requireDb();
    // friendships where user is requester or addressee
    const [asReq, asAdd] = await Promise.all([
        getDocs(query(collection(dbi, 'friendships'), where('requester_id', '==', userId))),
        getDocs(query(collection(dbi, 'friendships'), where('addressee_id', '==', userId))),
    ]);
    const roomSnap = await getDocs(
        query(collection(dbi, 'rooms'), where('host_id', '==', userId)),
    );
    await Promise.all([
        ...[...asReq.docs, ...asAdd.docs].map((d) => deleteDoc(d.ref)),
        ...roomSnap.docs.map((d) => deleteDoc(d.ref)),
        deleteDoc(doc(dbi, 'profiles', userId)),
    ]);
}


// ---------- challenge invites ----------

export interface ChallengeInvite {
    id: string;
    from: string;
    from_name: string;
    to: string;
    code: string;
    accepted?: boolean;
    created_at?: unknown;
}

export async function sendChallengeInvite(
    toUid: string,
    fromUid: string,
    fromName: string,
    code: string,
): Promise<void> {
    await setDoc(doc(collection(requireDb(), 'invites')), {
        from: fromUid,
        from_name: fromName,
        to: toUid,
        code,
        accepted: false,
        created_at: serverTimestamp(),
    });
}

/** Live feed of invites addressed to me. */
export function subscribeInvites(
    uid: string,
    cb: (invites: ChallengeInvite[]) => void,
): () => void {
    const q = query(collection(requireDb(), 'invites'), where('to', '==', uid));
    return onSnapshot(q, async (snap) => {
        const list: ChallengeInvite[] = [];
        for (const d of snap.docs) {
            list.push({ ...(d.data() as ChallengeInvite), id: d.id });
        }
        cb(list);
    });
}

export async function closeInvite(id: string): Promise<void> {
    await updateDoc(doc(requireDb(), 'invites', id), { accepted: true });
}

/** Live feed of pending friend requests addressed to me (with requester profile). */
export function subscribePendingRequests(
    uid: string,
    cb: (reqs: FriendRequest[]) => void,
): () => void {
    const q = query(
        collection(requireDb(), 'friendships'),
        where('addressee_id', '==', uid),
        where('status', '==', 'pending'),
    );
    return onSnapshot(q, async (snap) => {
        const reqs: FriendRequest[] = [];
        for (const d of snap.docs) {
            const f = d.data();
            reqs.push({
                id: d.id,
                requester_id: f.requester_id,
                addressee_id: f.addressee_id,
                status: 'pending',
                other: (await getProfileDoc(f.requester_id)) ?? undefined,
            });
        }
        cb(reqs);
    });
}
