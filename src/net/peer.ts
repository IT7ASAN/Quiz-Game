// ============================================================
// PeerJS session — real-time multiplayer over WebRTC.
// Uses the free public PeerServer cloud broker (0.peerjs.com),
// so no backend is required: the static GitHub Pages site works.
//
// Topology: star. The host claims the room id on the broker
// (`quiz-arena-CODE`); every guest dials that id, so the host
// holds one DataConnection per player and relays/authoritates.
//
// Protocol (JSON messages over the data channels):
//   guest → host : 'hello' {name}
//   host  → guest: 'welcome' {playerId, name, team, config, roster}
//   host  → guest: 'deal'    {questions:[{question,options,difficulty}]}
//                           (per-player deck — answers stripped)
//   host  → all  : 'round'   {qid, deadline, total}
//   player→ host : 'answer'  {qid, option, elapsedMs}
//   player→ host : 'watch'   {qid, question, options, chosen, ...}
//   host  → all  : 'watch'   (relayed friend-screen feed, tagged by sender)
//   host  → each : 'reveal'  {qid, correctAnswer, isCorrect, points}
//   host  → all  : 'score'   {players, teams}
//   host  → all  : 'end'     {standings, winners}
// ============================================================

import { Peer, type DataConnection } from 'peerjs';

export type SessionHandler = (
    payload: Record<string, unknown>,
    from?: string,
) => void;

export interface RoomConfig {
    /** 'ffa' = free-for-all (every player vs everyone), 'teams' = team vs team */
    format: 'ffa' | 'teams';
    teamCount: number;
    teamSize: number;
}

export const ROOM_PREFIX = 'quiz-arena-';
export type SessionRole = 'host' | 'guest';

/** One seat in the room — shared with guests via 'welcome'/'start'. */
export interface RosterEntry {
    id: string;
    name: string;
    /** team id: number for 'teams' format, unique string for 'ffa'. */
    team: string | number;
    isHost?: boolean;
}

export class PeerSession {
    readonly role: SessionRole;
    readonly code: string;
    /** Room settings — set by the host at creation, delivered to guests. */
    config?: RoomConfig;
    /** App-level scratch space shared across lobby/setup/game. */
    meta: Record<string, unknown> = {};

    private peer: Peer | null = null;
    private conns = new Map<string, DataConnection>();
    private handlers = new Map<string, SessionHandler[]>();
    private readyPromise: Promise<void>;

    private constructor(role: SessionRole, code: string, config?: RoomConfig) {
        this.role = role;
        this.code = code;
        this.config = config;
        this.readyPromise = new Promise((resolve, reject) => {
            const timeout = setTimeout(
                () => reject(new Error('انتهت مهلة الاتصال — تحقق من الكود')),
                20000,
            );
            const fail = (err: unknown) => {
                clearTimeout(timeout);
                reject(err instanceof Error ? err : new Error(String(err)));
            };

            if (role === 'host') {
                // Host claims the room id on the broker
                this.peer = new Peer(ROOM_PREFIX + code, { debug: 0 });
                this.peer.on('open', () => {
                    clearTimeout(timeout);
                    resolve();
                });
                this.peer.on('connection', (conn) => {
                    const peerId = conn.peer;
                    this.attach(conn, peerId);
                    conn.on('open', () => this.dispatch('__join', { peerId }, peerId));
                });
                this.peer.on('error', fail);
            } else {
                // Guest: broker peer first, then dial the host's room id
                this.peer = new Peer({ debug: 0 });
                this.peer.on('open', () => {
                    const conn = this.peer!.connect(ROOM_PREFIX + code, {
                        reliable: true,
                    });
                    this.attach(conn, ROOM_PREFIX + code);
                    conn.on('open', () => {
                        clearTimeout(timeout);
                        resolve();
                    });
                    conn.on('error', fail);
                    conn.on('close', () => fail(new Error('انتهى الاتصال بالغرفة')));
                });
                this.peer.on('error', fail);
            }
        });
    }

    /** Wait until the session is established. */
    async ready(): Promise<void> {
        return this.readyPromise;
    }

    /** This client's own peer id (useful to match roster entries). */
    myId(): string {
        return this.peer?.id ?? '';
    }

    /** Remote peer ids currently connected (guests for host; [host] for guest). */
    peerIds(): string[] {
        return [...this.conns.keys()];
    }

    private attach(conn: DataConnection, peerId: string): void {
        this.conns.set(peerId, conn);
        conn.on('data', (raw) => {
            try {
                const msg = raw as { t?: string; p?: Record<string, unknown> };
                if (msg && typeof msg.t === 'string') {
                    this.dispatch(msg.t, msg.p ?? {}, peerId);
                }
            } catch {
                /* ignore malformed payloads */
            }
        });
        conn.on('close', () => {
            this.conns.delete(peerId);
            this.dispatch('__leave', { peerId }, peerId);
        });
        conn.on('error', () => this.dispatch('__error', { peerId }, peerId));
    }

    on(type: string, fn: SessionHandler): void {
        const fns = this.handlers.get(type);
        if (fns) fns.push(fn);
        else this.handlers.set(type, [fn]);
    }

    private dispatch(type: string, payload: Record<string, unknown>, from?: string): void {
        this.handlers.get(type)?.forEach((fn) => fn(payload, from));
    }

    /**
     * Send a typed message.
     * - `to` given: deliver only to that remote peer.
     * - omitted: broadcast to every connected remote peer
     *   (for a guest this is just the host — same as before).
     */
    send(type: string, payload: Record<string, unknown> = {}, to?: string): void {
        const msg = { t: type, p: payload };
        if (to !== undefined) {
            const c = this.conns.get(to);
            if (c?.open) c.send(msg);
            return;
        }
        this.conns.forEach((c) => {
            if (c.open) c.send(msg);
        });
    }

    close(): void {
        try {
            this.conns.forEach((c) => c.close());
            this.conns.clear();
            this.peer?.destroy();
        } catch {
            /* already closed */
        }
    }

    /** Host: create a room and return a session + short room code. */
    static async createRoom(
        config?: RoomConfig,
    ): Promise<{ session: PeerSession; code: string }> {
        const code = Math.random().toString(36).slice(2, 8).toUpperCase();
        const session = new PeerSession('host', code, config);
        await session.ready();
        return { session, code };
    }

    /** Guest: join an existing room by code. */
    static async joinRoom(code: string): Promise<PeerSession> {
        const normalized = code.trim().toUpperCase();
        const session = new PeerSession('guest', normalized);
        await session.ready();
        return session;
    }
}
