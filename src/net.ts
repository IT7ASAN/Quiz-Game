// ============================================================
// Network / session transport layer
// ------------------------------------------------------------
// Today the app runs fully locally: `net.emit()` simply loops the
// event back to listeners inside this tab (single-device mode).
//
// To add remote multiplayer later, replace the local dispatch with
// a RemoteTransport (WebSocket / Firebase / Supabase Realtime) that
// broadcasts the same events to other players' browsers and feeds
// incoming peer events back through `net.receive()`.
// ============================================================

export type NetHandler = (payload: Record<string, unknown>) => void;

const listeners = new Map<string, NetHandler[]>();

export const net = {
    /** Register a handler for a session event type. */
    on(type: string, fn: NetHandler): void {
        const fns = listeners.get(type);
        if (fns) fns.push(fn);
        else listeners.set(type, [fn]);
    },

    /**
     * Emit a session event. Locally this dispatches to local
     * listeners; a remote transport would also broadcast it.
     */
    emit(type: string, payload: Record<string, unknown> = {}): void {
        listeners.get(type)?.forEach((fn) => fn(payload));
    },

    /** Entry point for events arriving from a remote peer. */
    receive(type: string, payload: Record<string, unknown> = {}): void {
        this.emit(type, payload);
    },
};

// TODO(multiplayer): wire a `send(type, payload)` to a WebSocket or
// realtime backend and subscribe incoming messages to `net.receive()`.
