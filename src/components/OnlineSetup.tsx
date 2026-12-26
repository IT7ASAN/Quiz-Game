import { useEffect, useRef, useState } from 'react';
import { questionsDB } from '../data/questions';
import type { PeerSession, RosterEntry, RoomConfig } from '../net/peer';
import type { CategoryId } from '../types';
import { updateRoomPlayers } from '../lib/rooms';
import { notify } from '../lib/notify';

export interface OnlineMeta {
    config: RoomConfig;
    roster: RosterEntry[];
    me: RosterEntry;
}

interface Props {
    session: PeerSession;
    role: 'host' | 'guest';
    roomCode: string;
    name: string;
    onStart: (category: CategoryId, count: number, meta?: OnlineMeta) => void;
    onExit: () => void;
}

const FORMAT_LABEL: Record<RoomConfig['format'], string> = {
    ffa: 'كل ضد الكل',
    teams: 'فريق ضد فريق',
};

export default function OnlineSetup({ session, role, roomCode, name, onStart, onExit }: Props) {
    const [category, setCategory] = useState<CategoryId | null>(null);
    const [count, setCount] = useState(10);
    const [roster, setRoster] = useState<RosterEntry[]>([]);
    const [me, setMe] = useState<RosterEntry | null>(null);

    const isHost = role === 'host';
    const config = session.config;

    // ---------- guest: say hello, learn our seat ----------
    useEffect(() => {
        if (isHost) return;
        session.send('hello', { name });
        session.on('welcome', (p) => {
            const w = p as {
                playerId?: string; name?: string; team?: string | number;
                config?: RoomConfig; roster?: RosterEntry[];
            };
            if (w.config) session.config = w.config;
            const myId = w.playerId ?? session.myId();
            const entry: RosterEntry = { id: myId, name, team: w.team ?? myId };
            setMe(entry);
            session.meta.me = entry;
            if (Array.isArray(w.roster)) setRoster(w.roster);
        });
        session.on('start', (p) => {
            const s = p as {
                category?: CategoryId; count?: number;
                config?: RoomConfig; roster?: RosterEntry[];
            };
            if (!s.category) return;
            if (s.config) session.config = s.config;
            if (Array.isArray(s.roster)) setRoster(s.roster);
            onStart(s.category, s.count ?? 10, {
                config: s.config ?? session.config ?? { format: 'ffa', teamCount: 1, teamSize: 1 },
                roster: s.roster ?? [],
                me: (session.meta.me as RosterEntry) ?? { id: session.myId(), name, team: session.myId() },
            });
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [session, isHost]);

    // ---------- host: assign seats, welcome each guest ----------
    const rosterRef = useRef(new Map<string, RosterEntry>());
    const joinOrderRef = useRef<string[]>([]);
    const [, forceRender] = useState(0);

    const hostTeam = (): string | number =>
        config?.format === 'teams' ? 1 : 'host';

    const publishRoster = () => {
        const all: RosterEntry[] = [
            { id: 'host', name, team: hostTeam(), isHost: true },
            ...rosterRef.current.values(),
        ];
        setRoster(all);
        session.meta.roster = rosterRef.current;
        return all;
    };

    useEffect(() => {
        if (!isHost) return;

        session.on('__join', (_p, from) => {
            if (from && !rosterRef.current.has(from) && !joinOrderRef.current.includes(from)) {
                joinOrderRef.current.push(from);
                forceRender((n) => n + 1);
            }
        });

        session.on('hello', (p, from) => {
            if (!from) return;
            const pname = typeof p.name === 'string' && p.name ? p.name : 'لاعب';
            if (!joinOrderRef.current.includes(from)) joinOrderRef.current.push(from);
            const idx = joinOrderRef.current.indexOf(from);
            const team =
                config?.format === 'teams'
                    ? (idx % (config.teamCount || 2)) + 1
                    : from;
            rosterRef.current.set(from, { id: from, name: pname, team });
            publishRoster();

            session.send(
                'welcome',
                {
                    playerId: from,
                    name,
                    team,
                    config: session.config,
                    roster: publishRoster(),
                },
                from,
            );
        });

        session.on('__leave', (_p, from) => {
            if (from && rosterRef.current.delete(from)) {
                joinOrderRef.current = joinOrderRef.current.filter((id) => id !== from);
                publishRoster();
            }
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [session, isHost, config, name]);

    // ---------- keep the admin room registry in sync + join toasts ----------
    const prevRosterRef = useRef(new Map<string, string>());
    useEffect(() => {
        if (!isHost) return;
        void updateRoomPlayers(
            roomCode,
            roster.map((r) => ({ id: r.id, name: r.name, team: r.team })),
        ).catch(() => {});
        const prev = prevRosterRef.current;
        roster.forEach((r) => {
            if (!prev.has(r.id)) notify(`👤 ${r.name} انضم إلى الغرفة`);
        });
        prev.forEach((name, id) => {
            if (!roster.some((r) => r.id === id)) notify(`👋 ${name} غادر الغرفة`);
        });
        prevRosterRef.current = new Map(roster.map((r) => [r.id, r.name]));
    }, [isHost, roster, roomCode]);

    // ---------- shared render helpers ----------
    const neededGuests =
        config?.format === 'teams'
            ? Math.max(0, (config.teamCount || 2) * (config.teamSize || 1) - 1)
            : 1;
    const enoughPlayers = isHost
        ? config?.format === 'teams'
            ? roster.length >= (config.teamCount || 2) * (config.teamSize || 1)
            : roster.length >= 2
        : !!me;

    const rosterList = (
        <div className="roster-list">
            {roster.map((r) => (
                <span className={`roster-chip${r.isHost ? ' host' : ''}`} key={r.id}>
                    <i className="fas fa-user" /> {r.name}
                    {config?.format === 'teams' && (
                        <em>فريق {r.team}</em>
                    )}
                </span>
            ))}
            {isHost && roster.length === 0 && (
                <span className="roster-chip empty"><i className="fas fa-hourglass-half" /> بانتظار اللاعبين...</span>
            )}
        </div>
    );

    const configLine = config && (
        <p className="subtitle" style={{ fontSize: '0.8rem' }}>
            <i className="fas fa-sliders" /> {FORMAT_LABEL[config.format]}
            {config.format === 'teams' && ` — ${config.teamCount} فرق × ${config.teamSize} لاعبين`}
            {' '}• الغرفة <strong dir="ltr">{roomCode}</strong>
        </p>
    );

    if (!isHost) {
        return (
            <section className="screen">
                <span className="kicker">
                    <i className="fas fa-hourglass-half" /> غرفة {roomCode}
                </span>
                <h2 className="title-lg display">بانتظار المضيف...</h2>
                <p className="subtitle">
                    تم الاتصال بالغرفة — {roster.length > 0 ? `${roster.length} لاعب في الغرفة` : 'المضيف يجهّز اللعب'}
                </p>
                {configLine}
                {rosterList}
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
            <h2 className="title-lg display">جهّز غرفتك وابدأ</h2>
            <p className="subtitle">
                {enoughPlayers
                    ? 'اكتمل العدد — اختر المجال وابدأ التحدي'
                    : `شارک الكود — يلزم ${neededGuests > 0 ? neededGuests : 1}+ لاعبين في الغرفة`}
            </p>
            {configLine}

            <div
                className="panel"
                style={{ margin: '14px auto', padding: '18px', maxWidth: 380, textAlign: 'center' }}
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
                        <i className="fas fa-link" /> نسخ رابط الغرفة
                    </button>
                </div>
            </div>

            {rosterList}

            <div className="category-grid" style={{ marginTop: 16 }}>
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
                <span className="subtitle" style={{ margin: 0 }}>سؤالاً لكل لاعب</span>
            </div>

            {!enoughPlayers && (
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
                        <strong>اللاعبون لم يكتملوا بعد</strong>
                        <div style={{ color: 'var(--text-dim)', fontSize: '0.75rem', marginTop: 2 }}>
                            لا يمكن بدء اللعبة أو عرض الأسئلة حتى يكتمل عدد الغرفة
                        </div>
                    </div>
                </div>
            )}

            <div className="btn-row">
                <button
                    className="btn btn-primary"
                    disabled={!category || !enoughPlayers}
                    style={!category || !enoughPlayers ? { opacity: 0.5, cursor: 'not-allowed' } : undefined}
                    onClick={() => {
                        if (!category || !enoughPlayers) return;
                        const all = publishRoster();
                        const meEntry: RosterEntry = { id: 'host', name, team: hostTeam(), isHost: true };
                        session.send('start', {
                            category,
                            count,
                            config: session.config,
                            roster: all,
                        });
                        onStart(category, count, {
                            config: session.config ?? { format: 'ffa', teamCount: 1, teamSize: 1 },
                            roster: all,
                            me: meEntry,
                        });
                    }}
                >
                    <i className="fas fa-play" /> ابدأ التحدي
                </button>
                <button className="btn btn-ghost" onClick={onExit}>
                    <i className="fas fa-door-open" /> إنهاء الغرفة
                </button>
            </div>

            {!enoughPlayers && (
                <p className="subtitle" style={{ marginTop: 12, fontSize: '0.75rem' }}>
                    <i className="fas fa-lock" /> زر البدء مقفل حتى اكتمال عدد اللاعبين
                </p>
            )}
        </section>
    );
}
