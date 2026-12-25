// ============================================================
// Network / session transport layer
// ------------------------------------------------------------
// Today the app runs fully locally: `net.emit()` simply loops the
// event back to listeners inside this tab (single-device mode).
//
// To add remote multiplayer later, replace LocalTransport with a
// RemoteTransport (WebSocket / Firebase / Supabase Realtime) that
// broadcasts the same events to other players' browsers and feeds
// incoming peer events back through `net.receive()`.
// ============================================================

const listeners = new Map();

export const net = {
    /** Register a handler for a session event type. */
    on(type, fn) {
        if (!listeners.has(type)) listeners.set(type, []);
        listeners.get(type).push(fn);
    },

    /**
     * Emit a session event. Locally this dispatches to local
     * listeners; a remote transport would also broadcast it.
     */
    emit(type, payload = {}) {
        const fns = listeners.get(type);
        if (fns) fns.forEach((fn) => fn(payload));
    },

    /** Entry point for events arriving from a remote peer. */
    receive(type, payload = {}) {
        this.emit(type, payload);
    },
};

// TODO(multiplayer): wire `net.send(type, payload)` to a WebSocket
// or realtime backend and subscribe incoming messages to
// `net.receive(type, payload)`.
