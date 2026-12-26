import { useState } from 'react';
import { PeerSession, type RoomConfig, type SessionRole } from '../net/peer';
import { useAuth } from '../auth/AuthContext';
import { registerRoom } from '../lib/rooms';

interface Props {
    onReady: (session: PeerSession, role: SessionRole, name: string) => void;
    onBack: () => void;
    initialName?: string;
}

const FORMATS: { id: RoomConfig['format']; title: string; desc: string; icon: string }[] = [
    { id: 'ffa', title: 'كل ضد الكل', desc: 'كل لاعب يجيب بمفرده — الأعلى نقاطاً يفوز', icon: 'fa-user-secret' },
    { id: 'teams', title: 'فريق ضد فريق', desc: 'فرقاء يتعاونون — مجموع النقاط يحسم النتيجة', icon: 'fa-people-group' },
];

export default function OnlineLobby({ onReady, onBack, initialName }: Props) {
    const roomParam = new URLSearchParams(window.location.search).get('room');
    const [name, setName] = useState(initialName ?? '');
    const [code, setCode] = useState(roomParam ?? '');
    const [tab, setTab] = useState<'create' | 'join'>(roomParam ? 'join' : 'create');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    // room settings — host only, locked once the room is created
    const { user } = useAuth();
    const [format, setFormat] = useState<RoomConfig['format']>('ffa');
    const [teamCount, setTeamCount] = useState(2);
    const [teamSize, setTeamSize] = useState(2);

    const totalPlayers = format === 'teams' ? teamCount * teamSize : null;

    const create = async () => {
        setBusy(true);
        setError('');
        try {
            const config: RoomConfig =
                format === 'teams'
                    ? { format, teamCount, teamSize }
                    : { format, teamCount: 1, teamSize: 1 };
            const { session, code: roomCode } = await PeerSession.createRoom(config);
            const hostName = name.trim() || 'المضيف';
            if (user?.uid) {
                void registerRoom(roomCode, user.uid, hostName, config).catch(() => {});
            }
            onReady(session, 'host', hostName);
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
            <h2 className="title-lg display">افتح غرفة وتحدَّ</h2>
            <p className="subtitle">
                أنشئ غرفة، حدّد نظام اللعب وعدد اللاعبين، وشارك الكود — أو انضم بكود صديقك.
            </p>

            <div className="input-wrap" style={{ maxWidth: 460 }}>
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
                        <div className="mode-title" style={{ fontSize: '1rem' }}>
                            <i className="fas fa-sign-in-alt" /> انضم بكود
                        </div>
                    </button>
                </div>

                {tab === 'create' && (
                    <div className="panel" style={{ marginTop: 14, padding: '16px 18px', textAlign: 'start' }}>
                        <div style={{ fontWeight: 800, fontSize: '0.85rem', marginBottom: 10, color: 'var(--text-dim)' }}>
                            <i className="fas fa-sliders" /> إعدادات الغرفة — للمضيف فقط
                        </div>

                        <div className="mode-grid" style={{ marginTop: 0, gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                            {FORMATS.map((f) => (
                                <button
                                    key={f.id}
                                    className={`card mode-card${format === f.id ? ' selected' : ''}`}
                                    style={{ padding: '14px 10px', textAlign: 'center' }}
                                    onClick={() => setFormat(f.id)}
                                >
                                    <div className="mode-icon" style={{ width: 52, height: 52, fontSize: '1.2rem', margin: '0 auto 8px', borderRadius: 14 }}>
                                        <i className={`fas ${f.icon}`} />
                                    </div>
                                    <div className="mode-title" style={{ fontSize: '0.95rem' }}>{f.title}</div>
                                    <div className="mode-desc" style={{ fontSize: '0.7rem', marginTop: 4 }}>{f.desc}</div>
                                </button>
                            ))}
                        </div>

                        {format === 'teams' && (
                            <div style={{ display: 'flex', gap: 18, justifyContent: 'center', marginTop: 14, flexWrap: 'wrap' }}>
                                <div className="stepper">
                                    <span className="subtitle" style={{ margin: 0, fontSize: '0.8rem' }}>عدد الفرق</span>
                                    <button className="stepper-btn" disabled={teamCount <= 2} onClick={() => setTeamCount((c) => Math.max(2, c - 1))}><i className="fas fa-minus" /></button>
                                    <span className="count-value">{teamCount}</span>
                                    <button className="stepper-btn" disabled={teamCount >= 4} onClick={() => setTeamCount((c) => Math.min(4, c + 1))}><i className="fas fa-plus" /></button>
                                </div>
                                <div className="stepper">
                                    <span className="subtitle" style={{ margin: 0, fontSize: '0.8rem' }}>لاعب لكل فريق</span>
                                    <button className="stepper-btn" disabled={teamSize <= 1} onClick={() => setTeamSize((c) => Math.max(1, c - 1))}><i className="fas fa-minus" /></button>
                                    <span className="count-value">{teamSize}</span>
                                    <button className="stepper-btn" disabled={teamSize >= 4 || teamCount * (teamSize + 1) > 8} onClick={() => setTeamSize((c) => Math.min(4, c + 1))}><i className="fas fa-plus" /></button>
                                </div>
                            </div>
                        )}

                        <p style={{ textAlign: 'center', marginTop: 12, fontSize: '0.8rem', color: 'var(--text-dim)' }}>
                            {format === 'ffa'
                                ? 'أي عدد من اللاعبين (2+) — كل لاعب يجيب على أسئلته بنفسه'
                                : `إجمالي ${totalPlayers} لاعبين (${teamCount} فرق × ${teamSize}) — التوزيع تلقائي بترتيب الانضمام`}
                        </p>
                    </div>
                )}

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
