import {
    collection,
    deleteDoc,
    doc,
    limit,
    onSnapshot,
    orderBy,
    query,
    serverTimestamp,
    setDoc,
    updateDoc,
} from 'firebase/firestore';
import { db } from './firebase';
import type { RoomConfig } from '../net/peer';

export interface RoomPlayer {
    id: string;
    name: string;
    team: string | number;
}

export interface RoomEntry {
    code: string;
    host_id: string;
    host_name: string;
    format: RoomConfig['format'];
    teamCount: number;
    teamSize: number;
    status: 'lobby' | 'playing' | 'ended';
    players: RoomPlayer[];
    winner?: string;
    created_at?: unknown;
    updated_at?: unknown;
}

function requireDb() {
    if (!db) throw new Error('Firebase not configured');
    return db;
}

/** Host registers a freshly created room (lobby phase). */
export async function registerRoom(
    code: string,
    hostUid: string,
    hostName: string,
    config: RoomConfig,
): Promise<void> {
    await setDoc(doc(requireDb(), 'rooms', code), {
        code,
        host_id: hostUid,
        host_name: hostName,
        format: config.format,
        teamCount: config.format === 'teams' ? config.teamCount : 0,
        teamSize: config.format === 'teams' ? config.teamSize : 0,
        status: 'lobby',
        players: [{ id: 'host', name: hostName, team: config.format === 'teams' ? 1 : 'host' }],
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
    });
}

/** Host pushes the current roster (called as players join/leave). */
export async function updateRoomPlayers(code: string, players: RoomPlayer[]): Promise<void> {
    await updateDoc(doc(requireDb(), 'rooms', code), {
        players,
        updated_at: serverTimestamp(),
    });
}

export async function setRoomStatus(
    code: string,
    status: RoomEntry['status'],
    winner?: string,
): Promise<void> {
    await updateDoc(doc(requireDb(), 'rooms', code), {
        status,
        ...(winner ? { winner } : {}),
        updated_at: serverTimestamp(),
    });
}

/** Admin: remove a room entry entirely. */
export async function removeRoom(code: string): Promise<void> {
    await deleteDoc(doc(requireDb(), 'rooms', code));
}

/** Admin: live subscription to all rooms (newest first, max 60). */
export function subscribeRooms(cb: (rooms: RoomEntry[]) => void): () => void {
    const q = query(
        collection(requireDb(), 'rooms'),
        orderBy('created_at', 'desc'),
        limit(60),
    );
    return onSnapshot(q, (snap) => {
        cb(snap.docs.map((d) => ({ ...(d.data() as RoomEntry), code: d.id })));
    });
}
