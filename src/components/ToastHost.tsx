import { useEffect, useState } from 'react';
import { onNotify, type ToastAction } from '../lib/notify';

interface Toast {
    id: number;
    msg: string;
    action?: ToastAction;
}

export default function ToastHost() {
    const [toasts, setToasts] = useState<Toast[]>([]);

    useEffect(
        () =>
            onNotify((msg, action) => {
                const id = Date.now() + Math.random();
                setToasts((t) => [...t.slice(-3), { id, msg, action }]);
                setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 6000);
            }),
        [],
    );

    if (!toasts.length) return null;

    return (
        <div className="toast-host">
            {toasts.map((t) => (
                <div className="toast" key={t.id}>
                    <i className="fas fa-bell" />
                    <span>{t.msg}</span>
                    {t.action && (
                        <button
                            className="toast-action"
                            onClick={() => {
                                t.action!.run();
                                setToasts((x) => x.filter((y) => y.id !== t.id));
                            }}
                        >
                            {t.action.label}
                        </button>
                    )}
                </div>
            ))}
        </div>
    );
}
