import { useState } from 'react';
import { useAuth } from '../auth/AuthContext';

interface Props {
    onGuest: () => void;
}

export default function AuthScreen({ onGuest }: Props) {
    const { login, signup, configured, loading } = useAuth();
    const [tab, setTab] = useState<'login' | 'signup'>('login');
    const [username, setUsername] = useState('');
    const [displayName, setDisplayName] = useState('');
    const [password, setPassword] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [ok, setOk] = useState('');

    const submit = async () => {
        setBusy(true);
        setError('');
        setOk('');
        const err =
            tab === 'login'
                ? await login(username, password)
                : await signup(username, password, displayName);
        setBusy(false);
        if (err) setError(err);
        else if (tab === 'signup') setOk('تم إنشاء الحساب — سجّل دخولك الآن');
    };

    if (loading) {
        return (
            <section className="screen">
                <div className="result-banner">
                    <div className="result-icon">
                        <i className="fas fa-spinner fa-spin" />
                    </div>
                    <div className="result-title">جاري التحميل...</div>
                </div>
            </section>
        );
    }

    return (
        <section className="screen">
            <span className="kicker">
                <i className="fas fa-user-shield" /> حساب اللاعب
            </span>
            <h2 className="title-lg display">سجّل دخولك</h2>
            <p className="subtitle">
                أنشئ حساباً لحفظ اسمك وصورتك وإضافة الأصدقاء والتحدي عن بعد
            </p>

            {!configured && (
                <div
                    className="panel"
                    style={{
                        margin: '18px auto',
                        padding: '14px 18px',
                        maxWidth: 460,
                        borderColor: 'rgba(245,158,11,0.4)',
                        fontSize: '0.85rem',
                    }}
                >
                    <i className="fas fa-triangle-exclamation" style={{ color: 'var(--amber)' }} />{' '}
                    خدمة الحسابات غير مفعّلة بعد — أضف مفاتيح Supabase في ملف <code>.env</code> ثم أعد البناء.
                    يمكنك المتابعة كضيف.
                </div>
            )}

            <div className="input-wrap" style={{ maxWidth: 420 }}>
                <div className="mode-grid" style={{ marginTop: 0, gridTemplateColumns: '1fr 1fr' }}>
                    <button
                        className={`card mode-card${tab === 'login' ? ' selected' : ''}`}
                        style={{ padding: '16px 10px' }}
                        onClick={() => setTab('login')}
                    >
                        <div className="mode-title" style={{ fontSize: '1rem' }}>دخول</div>
                    </button>
                    <button
                        className={`card mode-card${tab === 'signup' ? ' selected' : ''}`}
                        style={{ padding: '16px 10px' }}
                        onClick={() => setTab('signup')}
                    >
                        <div className="mode-title" style={{ fontSize: '1rem' }}>حساب جديد</div>
                    </button>
                </div>

                {tab === 'signup' && (
                    <input
                        className="field"
                        type="text"
                        maxLength={24}
                        placeholder="الاسم الظاهر (display name)"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        style={{ marginTop: 14 }}
                    />
                )}
                <input
                    className="field"
                    type="text"
                    maxLength={24}
                    placeholder="اسم المستخدم (username)"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    dir="ltr"
                    style={{ marginTop: 14, textAlign: 'center', fontFamily: 'Changa, sans-serif' }}
                />
                <input
                    className="field"
                    type="password"
                    maxLength={40}
                    placeholder="كلمة المرور"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && submit()}
                    style={{ marginTop: 12 }}
                />

                {error && (
                    <p style={{ color: 'var(--red)', textAlign: 'center', marginTop: 12, fontSize: '0.85rem', fontWeight: 700 }}>
                        <i className="fas fa-exclamation-circle" /> {error}
                    </p>
                )}
                {ok && (
                    <p style={{ color: 'var(--green)', textAlign: 'center', marginTop: 12, fontSize: '0.85rem', fontWeight: 700 }}>
                        <i className="fas fa-check-circle" /> {ok}
                    </p>
                )}

                <div className="btn-row">
                    <button className="btn btn-primary" disabled={busy || !configured} onClick={submit}>
                        {busy ? (
                            <><i className="fas fa-spinner fa-spin" /> جاري...</>
                        ) : tab === 'login' ? (
                            <><i className="fas fa-sign-in-alt" /> دخول</>
                        ) : (
                            <><i className="fas fa-user-plus" /> إنشاء حساب</>
                        )}
                    </button>
                </div>

                <div className="btn-row" style={{ marginTop: 8 }}>
                    <button className="btn btn-ghost" onClick={onGuest}>
                        <i className="fas fa-user-secret" /> المتابعة كضيف بدون حساب
                    </button>
                </div>
            </div>
        </section>
    );
}
