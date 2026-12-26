import {
    collection,
    deleteDoc,
    doc,
    getDoc,
    getDocs,
    query,
    serverTimestamp,
    setDoc,
    updateDoc,
    where,
} from 'firebase/firestore';
import { db } from './firebase';

export interface Profile {
    id: string;
    username: string;
    display_name: string;
    avatar_url: string | null;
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
    await setDoc(doc(requireDb(), 'profiles', userId), {
        username: username.trim().toLowerCase(),
        display_name: displayName.trim() || username,
        avatar_url: null,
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
