import { useEffect, useState } from 'react';
import { questionsDB } from '../data/questions';
import type { PeerSession } from '../net/peer';
import type { CategoryId } from '../types';

interface Props {
    session: PeerSession;
    role: 'host' | 'guest';
    roomCode: string;
    onStart: (category: CategoryId, count: number) => void;
    onExit: () => void;
}

export default function OnlineSetup({ session, role, roomCode, onStart, onExit }: Props) {
    const [category, setCategory] = useState<CategoryId | null>(null);
    const [count, setCount] = useState(10);
    const [oppJoined, setOppJoined] = useState(false);

    // Guest: wait for the host's 'start' message
    useEffect(() => {
        if (role !== 'guest') return;
        session.send('hello', { name: 'الضيف' });
        session.on('start', (p) => {
            const s = p as { category?: CategoryId; count?: number };
            if (s.category) onStart(s.category, s.count ?? 10);
        });
        session.on('hello', () => setOppJoined(true));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [session, role]);

    // Host: detect guest join / leave
    useEffect(() => {
        if (role !== 'host') return;
        session.on('hello', () => {
            setOppJoined(true);
            session.send('welcome', { name: 'المضيف' });
        });
        session.on('__close', () => setOppJoined(false));
        session.on('__error', () => setOppJoined(false));
    }, [session, role]);

    if (role === 'guest') {
        return (
            <section className="screen">
                <span className="kicker">
                    <i className="fas fa-hourglass-half" /> غرفة {roomCode}
                </span>
                <h2 className="title-lg display">بانتظار المضيف...</h2>
                <p className="subtitle">تم الاتصال بالغرفة — المضيف يختار المجال ويفتتح اللعبة</p>
                <div className="btn-row">
                    <button className="btn btn-ghost" onClick={onExit}>
                        <i className="fas fa-door-open" /> خروج
                    </button>
                </div>
            </section>
        );
    }

    return (
        <section className="screen">
            <span className="kicker">
                <i className="fas fa-wifi" /> أنت المضيف — غرفة {roomCode}
            </span>
            <h2 className="title-lg display">شارك الكود مع صديقك</h2>
            <p className="subtitle">
                {oppJoined
                    ? '✓ انضم صديقك — اختر المجال وابدأ'
                    : 'بانتظار انضمام صديقك... شارك هذا الكود:'}
            </p>

            <div
                className="panel"
                style={{ margin: '18px auto', padding: '20px', maxWidth: 340, textAlign: 'center' }}
            >
                <div
                    style={{
                        fontFamily: 'Changa, sans-serif',
                        fontSize: '2.4rem',
                        fontWeight: 800,
                        letterSpacing: '0.35em',
                        background: 'var(--grad)',
                        WebkitBackgroundClip: 'text',
                        backgroundClip: 'text',
                        color: 'transparent',
                        direction: 'ltr',
                    }}
                >
                    {roomCode}
                </div>
                <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 12, flexWrap: 'wrap' }}>
                    <button
                        className="btn btn-ghost"
                        style={{ padding: '8px 16px', fontSize: '0.82rem' }}
                        onClick={() => navigator.clipboard?.writeText(roomCode)}
                    >
                        <i className="fas fa-copy" /> نسخ الكود
                    </button>
                    <button
                        className="btn btn-primary"
                        style={{ padding: '8px 16px', fontSize: '0.82rem' }}
                        onClick={() => {
                            const url = `${window.location.origin}${window.location.pathname}?room=${roomCode}`;
                            void navigator.clipboard?.writeText(url);
                        }}
                    >
                        <i className="fas fa-link" /> نسخ رابط التحدي
                    </button>
                </div>
            </div>

            <div className="category-grid">
                {(Object.keys(questionsDB) as CategoryId[]).map((id) => {
                    const cat = questionsDB[id];
                    return (
                        <button
                            key={id}
                            className={`card category-card${category === id ? ' selected' : ''}`}
                            onClick={() => setCategory(id)}
                        >
                            <div className="category-icon">
                                <i className={`fas ${cat.icon}`} />
                            </div>
                            <div className="category-name">{cat.name}</div>
                            <div className="category-desc">{cat.description}</div>
                        </button>
                    );
                })}
            </div>

            <div className="stepper" style={{ marginTop: 20 }}>
                <button
                    className="stepper-btn"
                    disabled={count <= 5}
                    onClick={() => setCount((c) => Math.max(5, c - 1))}
                >
                    <i className="fas fa-minus" />
                </button>
                <span className="count-value">{count}</span>
                <button
                    className="stepper-btn"
                    disabled={count >= 20}
                    onClick={() => setCount((c) => Math.min(20, c + 1))}
                >
                    <i className="fas fa-plus" />
                </button>
                <span className="subtitle" style={{ margin: 0 }}>سؤالاً</span>
            </div>

            {!oppJoined && (
                <div
                    className="panel"
                    style={{
                        marginTop: 16,
                        padding: '14px 18px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 12,
                        borderColor: 'rgba(245,158,11,0.4)',
                    }}
                >
                    <i className="fas fa-user-clock" style={{ color: 'var(--amber)', fontSize: '1.2rem' }} />
                    <div style={{ fontSize: '0.85rem' }}>
                        <strong>اللاعب الآخر لم يدخل الغرفة بعد</strong>
                        <div style={{ color: 'var(--text-dim)', fontSize: '0.75rem', marginTop: 2 }}>
                            لا يمكن بدء اللعبة أو عرض الأسئلة حتى يتصل صديقك بالغرفة
                        </div>
                    </div>
                </div>
            )}

            <div className="btn-row">
                <button
                    className="btn btn-primary"
                    disabled={!category || !oppJoined}
                    style={!category || !oppJoined ? { opacity: 0.5, cursor: 'not-allowed' } : undefined}
                    onClick={() => {
                        if (!category || !oppJoined) return;
                        session.send('start', { category, count });
                        onStart(category, count);
                    }}
                >
                    <i className="fas fa-play" /> ابدأ التحدي
                </button>
                <button className="btn btn-ghost" onClick={onExit}>
                    <i className="fas fa-door-open" /> إنهاء الغرفة
                </button>
            </div>

            {!oppJoined && (
                <p className="subtitle" style={{ marginTop: 12, fontSize: '0.75rem' }}>
                    <i className="fas fa-lock" /> زر البدء مقفل حتى دخول صديقك
                </p>
            )}
        </section>
    );
}
