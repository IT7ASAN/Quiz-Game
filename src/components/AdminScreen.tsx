import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import {
    deleteUserData,
    listAllProfiles,
    setUserBanned,
    type Profile,
} from '../lib/account';
import {
    removeRoom,
    setRoomStatus,
    subscribeRooms,
    type RoomEntry,
} from '../lib/rooms';

interface Props {
    onBack: () => void;
}

const STATUS_LABEL: Record<RoomEntry['status'], { text: string; color: string }> = {
    lobby: { text: 'في الردهة', color: 'var(--amber)' },
    playing: { text: 'تلعب الآن', color: 'var(--green)' },
    ended: { text: 'انتهت', color: 'var(--text-dim)' },
};

const FORMAT_LABEL: Record<string, string> = {
    ffa: 'كل ضد الكل',
    teams: 'فرق',
};

function timeAgo(ts: unknown): string {
    if (!ts || typeof ts !== 'object') return '';
    const t = (ts as { toDate?: () => Date }).toDate?.();
    if (!t) return '';
    const diff = Date.now() - t.getTime();
    const m = Math.floor(diff / 60000);
    if (m < 1) return 'الآن';
    if (m < 60) return `منذ ${m} د`;
    const h = Math.floor(m / 60);
    if (h < 24) return `منذ ${h} س`;
    return `منذ ${Math.floor(h / 24)} يوم`;
}

export default function AdminScreen({ onBack }: Props) {
    const { profile } = useAuth();
    const [tab, setTab] = useState<'rooms' | 'users'>('rooms');
    const [rooms, setRooms] = useState<RoomEntry[]>([]);
    const [users, setUsers] = useState<Profile[]>([]);
    const [msg, setMsg] = useState('');

    useEffect(() => {
        const unsub = subscribeRooms(setRooms);
        return unsub;
    }, []);

    useEffect(() => {
        listAllProfiles().then(setUsers).catch(() => {});
    }, []);

    useEffect(() => {
        if (tab === 'users') {
            listAllProfiles().then(setUsers).catch(() => {});
        }
    }, [tab]);

    if (profile?.role !== 'admin') {
        return (
            <section className="screen">
                <div className="panel" style={{ margin: '40px auto', padding: 30, maxWidth: 420, textAlign: 'center' }}>
                    <i className="fas fa-shield-halved" style={{ fontSize: '2rem', color: 'var(--red)' }} />
                    <h2 className="title-lg" style={{ marginTop: 12 }}>غير مصرح</h2>
                    <p className="subtitle">لوحة التحكم متاحة لحساب الأدمن فقط</p>
                    <button className="btn btn-ghost" onClick={onBack}>رجوع</button>
                </div>
            </section>
        );
    }

    const activeRooms = rooms.filter((r) => r.status !== 'ended');
    const totalPlayers = activeRooms.reduce((a, r) => a + r.players.length, 0);

    const flash = (t: string) => {
        setMsg(t);
        setTimeout(() => setMsg(''), 2500);
    };

    const endRoom = async (code: string) => {
        await setRoomStatus(code, 'ended').catch(() => {});
        flash(`تم إنهاء الغرفة ${code}`);
    };

    const delRoom = async (code: string) => {
        await removeRoom(code).catch(() => {});
        flash(`تم حذف الغرفة ${code}`);
    };

    const toggleBan = async (u: Profile) => {
        await setUserBanned(u.id, !u.banned).catch(() => flash('فشل التحديث'));
        setUsers(await listAllProfiles().catch(() => users));
        flash(u.banned ? `تم رفع الحظر عن ${u.username}` : `تم حظر ${u.username}`);
    };

    const wipeUser = async (u: Profile) => {
        if (!window.confirm(`حذف كل بيانات ${u.username}؟ (الملف + الصداقات + الغرف — الحساب نفسه يبقى)`)) return;
        await deleteUserData(u.id).catch(() => flash('فشل الحذف'));
        setUsers(await listAllProfiles().catch(() => users));
        flash(`تم مسح بيانات ${u.username}`);
    };

    return (
        <section className="screen">
            <span className="kicker">
                <i className="fas fa-shield-halved" style={{ color: 'var(--red)' }} /> لوحة تحكم الأدمن
            </span>
            <h2 className="title-lg display">إدارة اللعبة</h2>

            {/* stats */}
            <div className="mode-stats" style={{ marginTop: 18 }}>
                <span className="stat-pill"><i className="fas fa-users" /> {users.length || '…'} لاعب</span>
                <span className="stat-pill"><i className="fas fa-door-open" style={{ color: 'var(--green)' }} /> {activeRooms.length} غرفة نشطة</span>
                <span className="stat-pill"><i className="fas fa-gamepad" /> {totalPlayers} لاعب في الغرف</span>
                <span className="stat-pill"><i className="fas fa-clock-rotate-left" /> {rooms.length} غرفة إجمالاً</span>
            </div>

            {msg && <p style={{ textAlign: 'center', color: 'var(--cyan)', fontWeight: 700, marginTop: 10 }}>{msg}</p>}

            {/* actions legend */}
            <p className="admin-legend">
                <span><b>إنهاء</b>: تعليم الغرفة كمنتهية</span>
                <span><b>حذف</b>: إزالة سجل الغرفة</span>
                <span><b>حظر/رفع الحظر</b>: منع/السماح بالدخول</span>
                <span><b>مسح البيانات</b>: حذف ملف المستخدم وصداقاته وغرفه</span>
            </p>

            {/* tabs */}
            <div className="mode-grid" style={{ marginTop: 18, gridTemplateColumns: '1fr 1fr', maxWidth: 460, marginInline: 'auto' }}>
                <button className={`card mode-card${tab === 'rooms' ? ' selected' : ''}`} style={{ padding: '14px' }} onClick={() => setTab('rooms')}>
                    <div className="mode-title" style={{ fontSize: '1rem' }}><i className="fas fa-door-open" /> الغرف</div>
                </button>
                <button className={`card mode-card${tab === 'users' ? ' selected' : ''}`} style={{ padding: '14px' }} onClick={() => setTab('users')}>
                    <div className="mode-title" style={{ fontSize: '1rem' }}><i className="fas fa-users" /> اللاعبون</div>
                </button>
            </div>

            {tab === 'rooms' && (
                <div className="admin-list">
                    {rooms.length === 0 && (
                        <p className="subtitle">لا توجد غرف مسجلة بعد</p>
                    )}
                    {rooms.map((r) => {
                        const st = STATUS_LABEL[r.status];
                        return (
                            <div className="admin-row" key={r.code}>
                                <div className="admin-main">
                                    <div className="admin-title" dir="ltr">{r.code}</div>
                                    <div className="admin-sub">
                                        <i className="fas fa-crown" style={{ color: 'var(--amber)' }} /> {r.host_name}
                                        {' • '}{FORMAT_LABEL[r.format] ?? r.format}
                                        {r.format === 'teams' && ` ${r.teamCount}×${r.teamSize}`}
                                        {' • '}{r.players.length} لاعب
                                        {' • '}{timeAgo(r.created_at)}
                                        {r.winner && ` • الفائز: ${r.winner}`}
                                    </div>
                                    <div className="admin-players">
                                        {r.players.map((p) => (
                                            <span className="roster-chip" key={p.id} style={{ fontSize: '0.7rem', padding: '3px 10px' }}>
                                                {p.name}{r.format === 'teams' ? <em>فريق {p.team}</em> : null}
                                            </span>
                                        ))}
                                    </div>
                                </div>
                                <div className="admin-side">
                                    <span className="admin-status" style={{ color: st.color }}>{st.text}</span>
                                    {r.status !== 'ended' && (
                                        <>
                                            <button className="admin-act warn" title="إنهاء الغرفة — يعلّمها كمنتهية في السجل" onClick={() => void endRoom(r.code)}>
                                                <i className="fas fa-stop" /> إنهاء
                                            </button>
                                            <button className="admin-act danger" title="حذف سجل الغرفة نهائياً من قاعدة البيانات" onClick={() => void delRoom(r.code)}>
                                                <i className="fas fa-trash" /> حذف
                                            </button>
                                        </>
                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {tab === 'users' && (
                <div className="admin-list">
                    {users.map((u) => (
                        <div className="admin-row" key={u.id}>
                            <div className="admin-main">
                                <div className="admin-title">
                                    {u.display_name}
                                    {u.role === 'admin' && <span className="admin-badge admin">أدمن</span>}
                                    {u.banned && <span className="admin-badge banned">محظور</span>}
                                </div>
                                <div className="admin-sub" dir="ltr">@{u.username} • {u.id.slice(0, 8)}…</div>
                            </div>
                            <div className="admin-side">
                                <button
                                    className={`admin-act${u.banned ? ' ok' : ' danger'}`}
                                    title={u.banned ? 'رفع الحظر عن المستخدم — يستطيع الدخول مجدداً' : 'حظر المستخدم — يُسجَّل خروجه تلقائياً'}
                                    onClick={() => void toggleBan(u)}
                                >
                                    <i className={`fas ${u.banned ? 'fa-unlock' : 'fa-ban'}`} />
                                    {u.banned ? 'رفع الحظر' : 'حظر'}
                                </button>
                                <button className="admin-act danger" title="مسح بيانات المستخدم: ملفه + صداقاته + غرفه" onClick={() => void wipeUser(u)}>
                                    <i className="fas fa-user-slash" /> مسح البيانات
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            <div className="btn-row">
                <button className="btn btn-ghost" onClick={onBack}>
                    <i className="fas fa-arrow-right" /> رجوع
                </button>
            </div>
        </section>
    );
}
