import { useState } from 'react';
import { PeerSession, type SessionRole } from '../net/peer';

interface Props {
    onReady: (session: PeerSession, role: SessionRole, name: string) => void;
    onBack: () => void;
    initialName?: string;
}

export default function OnlineLobby({ onReady, onBack, initialName }: Props) {
    const roomParam = new URLSearchParams(window.location.search).get('room');
    const [name, setName] = useState(initialName ?? '');
    const [code, setCode] = useState(roomParam ?? '');
    const [tab, setTab] = useState<'create' | 'join'>(roomParam ? 'join' : 'create');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const create = async () => {
        setBusy(true);
        setError('');
        try {
            const { session, code: roomCode } = await PeerSession.createRoom();
            onReady(session, 'host', name.trim() || 'المضيف');
            // stash code on session for the UI
            (session as unknown as { roomCode?: string }).roomCode = roomCode;
        } catch (e) {
            setError(e instanceof Error ? e.message : 'تعذر إنشاء الغرفة');
            setBusy(false);
        }
    };

    const join = async () => {
        if (code.trim().length < 4) {
            setError('أدخل كود الغرفة كاملاً');
            return;
        }
        setBusy(true);
        setError('');
        try {
            const session = await PeerSession.joinRoom(code);
            onReady(session, 'guest', name.trim() || 'الضيف');
        } catch {
            setError('لم يتم العثور على الغرفة — تأكد من الكود وأن المضيف بانتظار');
            setBusy(false);
        }
    };

    return (
        <section className="screen">
            <span className="kicker">
                <i className="fas fa-globe" /> لعب جماعي عن بعد
            </span>
            <h2 className="title-lg display">العب مع صديقك — أي جهازين</h2>
            <p className="subtitle">
                أنشئ غرفة بكود قصير وشاركه، أو أدخل كود صديقك للانضمام.
                اللعب مباشر بين جهازين بدون وسيط.
            </p>

            <div className="input-wrap" style={{ maxWidth: 420 }}>
                <input
                    className="field"
                    type="text"
                    maxLength={20}
                    placeholder="اسمك (اختياري)"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                />

                <div className="mode-grid" style={{ marginTop: 16, gridTemplateColumns: '1fr 1fr' }}>
                    <button
                        className={`card mode-card${tab === 'create' ? ' selected' : ''}`}
                        style={{ padding: '18px 10px' }}
                        onClick={() => setTab('create')}
                    >
                        <div className="mode-title" style={{ fontSize: '1rem' }}>
                            <i className="fas fa-plus" /> إنشاء غرفة
                        </div>
                    </button>
                    <button
                        className={`card mode-card${tab === 'join' ? ' selected' : ''}`}
                        style={{ padding: '18px 10px' }}
                        onClick={() => setTab('join')}
                    >
                        <div className="mode-title" style={{ fontSize: '1rem' }}
                        >
                            <i className="fas fa-sign-in-alt" /> انضم بكود
                        </div>
                    </button>
                </div>

                {tab === 'join' && (
                    <input
                        className="field"
                        type="text"
                        maxLength={8}
                        placeholder="كود الغرفة"
                        value={code}
                        onChange={(e) => setCode(e.target.value.toUpperCase())}
                        style={{ marginTop: 14, letterSpacing: '0.4em', fontFamily: 'Changa, sans-serif', fontWeight: 800, fontSize: '1.3rem', textTransform: 'uppercase' }}
                        dir="ltr"
                    />
                )}

                {error && (
                    <p style={{ color: 'var(--red)', textAlign: 'center', marginTop: 12, fontSize: '0.85rem', fontWeight: 700 }}>
                        <i className="fas fa-exclamation-circle" /> {error}
                    </p>
                )}

                <div className="btn-row">
                    <button
                        className="btn btn-primary"
                        disabled={busy}
                        onClick={tab === 'create' ? create : join}
                    >
                        {busy ? (
                            <><i className="fas fa-spinner fa-spin" /> جاري الاتصال...</>
                        ) : tab === 'create' ? (
                            <><i className="fas fa-wifi" /> أنشئ غرفتي</>
                        ) : (
                            <><i className="fas fa-plug" /> اتصل بالغرفة</>
                        )}
                    </button>
                    <button className="btn btn-ghost" onClick={onBack}>
                        <i className="fas fa-arrow-right" /> رجوع
                    </button>
                </div>
            </div>
        </section>
    );
}
