// Tiny in-app notification bus — toasts rendered by <ToastHost/> in App.
// Also mirrors to OS notifications when permission was granted.

export interface ToastAction {
    label: string;
    run: () => void;
}

const listeners = new Set<(msg: string, action?: ToastAction) => void>();

export function notify(msg: string, action?: ToastAction): void {
    listeners.forEach((fn) => fn(msg, action));

    // OS-level notification when the page is hidden & permission granted
    if (
        typeof Notification !== 'undefined' &&
        Notification.permission === 'granted' &&
        document.hidden
    ) {
        try {
            const n = new Notification('تحدي المعلومات', { body: msg });
            if (action) n.onclick = () => { action.run(); n.close(); };
        } catch { /* ignore */ }
    }
}

export function onNotify(fn: (msg: string, action?: ToastAction) => void): () => void {
    listeners.add(fn);
    return () => listeners.delete(fn);
}

export async function requestNotifyPermission(): Promise<boolean> {
    if (typeof Notification === 'undefined') return false;
    if (Notification.permission === 'granted') return true;
    if (Notification.permission === 'denied') return false;
    return (await Notification.requestPermission()) === 'granted';
}
