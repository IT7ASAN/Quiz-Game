// ============================================================
// PeerJS session — real-time 1v1 multiplayer over WebRTC.
// Uses the free public PeerServer cloud broker (0.peerjs.com),
// so no backend is required: the static GitHub Pages site works.
//
// Protocol (JSON messages over the data channel):
//   guest → host : 'hello' {name}
//   host  → guest: 'welcome' {name}
//   host  → guest: 'deal'    {questions:[{question,options,difficulty}]}
//                           (guest's own deck — answers stripped)
//   host  → guest: 'round'   {qid, deadline, total}
//   either→ host : 'answer'  {qid, option, elapsedMs}
//   either→ other: 'watch'   {qid, question, options, chosen, correctAnswer?, isCorrect?}
//                           (live "friend's screen" feed)
//   host  → guest: 'reveal'  {qid, correctAnswer, points}
//   host  → guest: 'score'   {host, guest}        (running totals)
//   host  → guest: 'end'     {win, hostScore, guestScore}
// ============================================================

import { Peer, type DataConnection } from 'peerjs';

export type SessionHandler = (payload: Record<string, unknown>) => void;

const ROOM_PREFIX = 'quiz-arena-';

export type SessionRole = 'host' | 'guest';

export class PeerSession {
    readonly role: SessionRole;
    readonly code: string;
    private peer: Peer | null = null;
    private conn: DataConnection | null = null;
    private handlers = new Map<string, SessionHandler[]>();
    private readyPromise: Promise<void>;

    private constructor(role: SessionRole, code: string) {
        this.role = role;
        this.code = code;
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
                this.peer.on('connection', (conn) => this.attach(conn));
                this.peer.on('error', fail);
            } else {
                // Guest: broker peer first, then dial the host's room id
                this.peer = new Peer({ debug: 0 });
                this.peer.on('open', () => {
                    const conn = this.peer!.connect(ROOM_PREFIX + code, {
                        reliable: true,
                    });
                    conn.on('open', () => {
                        clearTimeout(timeout);
                        resolve();
                    });
                    conn.on('error', fail);
                    conn.on('close', () => fail(new Error('انتهى الاتصال بالغرفة')));
                    this.attach(conn);
                });
                this.peer.on('error', fail);
            }
        });
    }

    /** Wait until the session is established. */
    async ready(): Promise<void> {
        return this.readyPromise;
    }

    private attach(conn: DataConnection): void {
        this.conn = conn;
        conn.on('data', (raw) => {
            try {
                const msg = raw as { t?: string; p?: Record<string, unknown> };
                if (msg && typeof msg.t === 'string') {
                    this.dispatch(msg.t, msg.p ?? {});
                }
            } catch {
                /* ignore malformed payloads */
            }
        });
        conn.on('close', () => this.dispatch('__close', {}));
        conn.on('error', () => this.dispatch('__error', {}));
    }

    on(type: string, fn: SessionHandler): void {
        const fns = this.handlers.get(type);
        if (fns) fns.push(fn);
        else this.handlers.set(type, [fn]);
    }

    private dispatch(type: string, payload: Record<string, unknown>): void {
        this.handlers.get(type)?.forEach((fn) => fn(payload));
    }

    /** Send a typed message to the peer. No-op if not connected. */
    send(type: string, payload: Record<string, unknown> = {}): void {
        if (this.conn && this.conn.open) {
            this.conn.send({ t: type, p: payload });
        }
    }

    close(): void {
        try {
            this.conn?.close();
            this.peer?.destroy();
        } catch {
            /* already closed */
        }
    }

    /** Host: create a room and return a session + short room code. */
    static async createRoom(): Promise<{ session: PeerSession; code: string }> {
        const code = Math.random().toString(36).slice(2, 8).toUpperCase();
        const session = new PeerSession('host', code);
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
