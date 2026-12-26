import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import {
    findUserByUsername,
    listFriends,
    listPendingRequests,
    removeFriend,
    respondFriendRequest,
    sendFriendRequest,
    type FriendRequest,
    type Profile,
} from '../lib/account';
import { requestNotifyPermission } from '../lib/notify';

interface Props {
    onChallenge: (friend: Profile) => void;
    onAdmin: () => void;
    onBack: () => void;
}

function Avatar({ profile, size = 52 }: { profile: Profile | null; size?: number }) {
    const label = (profile?.display_name || profile?.username || '?').slice(0, 1);
    if (profile?.avatar_url) {
        return (
            <img
                src={profile.avatar_url}
                alt={profile.display_name}
                style={{
                    width: size,
                    height: size,
                    borderRadius: '50%',
                    objectFit: 'cover',
                    border: '2px solid var(--violet)',
                    flex: 'none',
                }}
            />
        );
    }
    return (
        <div
            style={{
                width: size,
                height: size,
                borderRadius: '50%',
                background: 'var(--grad)',
                display: 'grid',
                placeItems: 'center',
                fontFamily: 'Changa, sans-serif',
                fontWeight: 800,
                fontSize: size * 0.42,
                color: '#fff',
                flex: 'none',
            }}
        >
            {label}
        </div>
    );
}

function fileToAvatar(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
        const img = new Image();
        const url = URL.createObjectURL(file);
        img.onload = () => {
            const canvas = document.createElement('canvas');
            const s = 160;
            canvas.width = s;
            canvas.height = s;
            const ctx = canvas.getContext('2d')!;
            const side = Math.min(img.width, img.height);
            ctx.drawImage(
                img,
                (img.width - side) / 2,
                (img.height - side) / 2,
                side,
                side,
                0,
                0,
                s,
                s,
            );
            URL.revokeObjectURL(url);
            resolve(canvas.toDataURL('image/jpeg', 0.82));
        };
        img.onerror = reject;
        img.src = url;
    });
}

export default function ProfileScreen({ onChallenge, onAdmin, onBack }: Props) {
    const { profile, saveProfile, logout, user } = useAuth();
    const [displayName, setDisplayName] = useState(profile?.display_name ?? '');
    const [friends, setFriends] = useState<Profile[]>([]);
    const [requests, setRequests] = useState<FriendRequest[]>([]);
    const [addUsername, setAddUsername] = useState('');
    const [msg, setMsg] = useState('');
    const [busy, setBusy] = useState(false);
    const fileRef = useRef<HTMLInputElement>(null);

    const reload = async () => {
        if (!user) return;
        setFriends(await listFriends(user.uid));
        setRequests(await listPendingRequests(user.uid));
    };

    useEffect(() => {
        void reload();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user]);

    useEffect(() => {
        setDisplayName(profile?.display_name ?? '');
    }, [profile]);

    const saveName = async () => {
        const name = displayName.trim();
        if (!name) return;
        await saveProfile({ display_name: name });
        setMsg('تم حفظ الاسم');
        setTimeout(() => setMsg(''), 2000);
    };

    const pickAvatar = async (file: File | undefined) => {
        if (!file) return;
        setBusy(true);
        try {
            const dataUrl = await fileToAvatar(file);
            await saveProfile({ avatar_url: dataUrl });
        } finally {
            setBusy(false);
        }
    };

    const addFriend = async () => {
        if (!user) return;
        const uname = addUsername.trim().toLowerCase();
        if (!uname) return;
        setBusy(true);
        setMsg('');
        const target = await findUserByUsername(uname);
        if (!target) {
            setMsg('لا يوجد مستخدم بهذا الاسم');
            setBusy(false);
            return;
        }
        const res = await sendFriendRequest(user.uid, target.id);
        setMsg(res.error ?? `تم إرسال طلب الصداقة إلى ${target.display_name}`);
        setAddUsername('');
        await reload();
        setBusy(false);
    };

    const respond = async (req: FriendRequest, accept: boolean) => {
        await respondFriendRequest(req.id, accept);
        await reload();
    };

    return (
        <section className="screen">
            <span className="kicker">
                <i className="fas fa-id-card" /> حسابي
            </span>
            <h2 className="title-lg display">ملفي</h2>

            {/* profile card */}
            <div className="panel" style={{ margin: '20px auto', padding: 24, maxWidth: 460, textAlign: 'center' }}>
                <div style={{ display: 'flex', justifyContent: 'center' }}>
                    <Avatar profile={profile} size={84} />
                </div>
                <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={(e) => void pickAvatar(e.target.files?.[0])}
                />
                <button
                    className="btn btn-ghost"
                    style={{ marginTop: 12, padding: '8px 18px', fontSize: '0.82rem' }}
                    disabled={busy}
                    onClick={() => fileRef.current?.click()}
                >
                    <i className="fas fa-camera" /> تغيير الصورة
                </button>

                <div style={{ display: 'flex', gap: 10, marginTop: 18, justifyContent: 'center' }}>
                    <input
                        className="field"
                        style={{ maxWidth: 240, textAlign: 'center' }}
                        maxLength={24}
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="الاسم الظاهر"
                    />
                    <button className="btn btn-primary" style={{ padding: '12px 20px' }} onClick={() => void saveName()}>
                        <i className="fas fa-check" />
                    </button>
                </div>
                <p style={{ color: 'var(--text-dim)', fontSize: '0.8rem', marginTop: 10 }} dir="ltr">
                    @{profile?.username}
                </p>
                {msg && (
                    <p style={{ color: 'var(--cyan)', fontSize: '0.82rem', marginTop: 8 }}>{msg}</p>
                )}
            </div>

            {/* admin panel shortcut */}
            {profile?.role === 'admin' && (
                <div className="panel" style={{ margin: '0 auto 16px', padding: 18, maxWidth: 520, borderColor: 'rgba(239,68,68,0.4)' }}>
                    <button className="btn btn-danger" style={{ width: '100%' }} onClick={onAdmin}>
                        <i className="fas fa-shield-halved" /> لوحة تحكم الأدمن
                    </button>
                </div>
            )}

            {/* pending requests */}
            {requests.length > 0 && (
                <div className="panel" style={{ margin: '0 auto 16px', padding: 18, maxWidth: 520 }}>
                    <div style={{ fontWeight: 800, marginBottom: 12, fontSize: '0.9rem' }}>
                        <i className="fas fa-user-plus" style={{ color: 'var(--amber)' }} /> طلبات الصداقة
                    </div>
                    {requests.map((r) => (
                        <div key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 0' }}>
                            <Avatar profile={r.other ?? null} size={40} />
                            <div style={{ flex: 1, textAlign: 'start' }}>
                                <div style={{ fontWeight: 700 }}>{r.other?.display_name}</div>
                                <div style={{ color: 'var(--text-dim)', fontSize: '0.75rem' }} dir="ltr">@{r.other?.username}</div>
                            </div>
                            <button className="btn btn-primary" style={{ padding: '8px 16px', fontSize: '0.8rem' }} onClick={() => void respond(r, true)}>
                                قبول
                            </button>
                            <button className="btn btn-ghost" style={{ padding: '8px 16px', fontSize: '0.8rem' }} onClick={() => void respond(r, false)}>
                                رفض
                            </button>
                        </div>
                    ))}
                </div>
            )}

            {/* add friend */}
            <div className="panel" style={{ margin: '0 auto 16px', padding: 18, maxWidth: 520 }}>
                <div style={{ fontWeight: 800, marginBottom: 12, fontSize: '0.9rem' }}>
                    <i className="fas fa-user-plus" style={{ color: 'var(--cyan)' }} /> إضافة صديق
                </div>
                <div style={{ display: 'flex', gap: 10 }}>
                    <input
                        className="field"
                        style={{ flex: 1, textAlign: 'center' }}
                        dir="ltr"
                        maxLength={24}
                        placeholder="username"
                        value={addUsername}
                        onChange={(e) => setAddUsername(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && void addFriend()}
                    />
                    <button className="btn btn-primary" style={{ padding: '12px 22px' }} disabled={busy} onClick={() => void addFriend()}>
                        <i className="fas fa-plus" /> إرسال
                    </button>
                </div>
            </div>

            {/* friends list */}
            <div className="panel" style={{ margin: '0 auto 20px', padding: 18, maxWidth: 520 }}>
                <div style={{ fontWeight: 800, marginBottom: 12, fontSize: '0.9rem' }}>
                    <i className="fas fa-users" style={{ color: 'var(--green)' }} /> أصدقائي ({friends.length})
                </div>
                {friends.length === 0 && (
                    <p style={{ color: 'var(--text-dim)', fontSize: '0.82rem', textAlign: 'center', padding: '10px 0' }}>
                        لا أصدقاء بعد — أضفهم باسم المستخدم
                    </p>
                )}
                {friends.map((f) => (
                    <div key={f.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 0' }}>
                        <Avatar profile={f} size={40} />
                        <div style={{ flex: 1, textAlign: 'start' }}>
                            <div style={{ fontWeight: 700 }}>{f.display_name}</div>
                            <div style={{ color: 'var(--text-dim)', fontSize: '0.75rem' }} dir="ltr">@{f.username}</div>
                        </div>
                        <button
                            className="btn btn-primary"
                            style={{ padding: '8px 16px', fontSize: '0.8rem' }}
                            onClick={() => onChallenge(f)}
                        >
                            <i className="fas fa-gamepad" /> تحدَّ
                        </button>
                        <button
                            className="btn btn-ghost"
                            style={{ padding: '8px 12px', fontSize: '0.8rem' }}
                            onClick={() => user && void removeFriend(user.uid, f.id).then(reload)}
                            title="حذف الصديق"
                        >
                            <i className="fas fa-user-minus" />
                        </button>
                    </div>
                ))}
            </div>

            <div className="panel" style={{ margin: '0 auto 16px', padding: 18, maxWidth: 520, textAlign: 'center' }}>
                <button
                    className="btn btn-ghost"
                    style={{ width: '100%' }}
                    onClick={async () => {
                        const ok = await requestNotifyPermission();
                        setMsg(ok ? 'تم تفعيل الإشعارات' : 'الإشعارات غير متاحة أو مرفوضة');
                        setTimeout(() => setMsg(''), 2500);
                    }}
                >
                    <i className="fas fa-bell" /> تفعيل إشعارات المتصفح
                </button>
                <p style={{ color: 'var(--text-dim)', fontSize: '0.72rem', marginTop: 8 }}>
                    تصلك إشعارات طلبات الصداقة وتحديات الأصدقاء أثناء استخدام التطبيق
                </p>
            </div>

            <div className="btn-row">
                <button className="btn btn-ghost" onClick={onBack}>
                    <i className="fas fa-arrow-right" /> رجوع
                </button>
                <button className="btn btn-danger" onClick={() => void logout()}>
                    <i className="fas fa-sign-out-alt" /> تسجيل الخروج
                </button>
            </div>
        </section>
    );
}
