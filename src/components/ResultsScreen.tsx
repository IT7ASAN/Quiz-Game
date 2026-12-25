import { useMemo, type CSSProperties } from 'react';
import type { GameResult } from '../types';

interface Props {
    result: GameResult;
    team1Name: string;
    team2Name: string;
    onReplay: () => void;
    onChangeCategory: () => void;
    onRestart: () => void;
}

const CONFETTI_COLORS = ['#8b5cf6', '#d946ef', '#22d3ee', '#10b981', '#f59e0b', '#ef4444', '#3b82f6'];

export function Confetti({ count = 60 }: { count?: number }) {
    const pieces = useMemo(
        () =>
            Array.from({ length: count }, (_, i) => ({
                id: i,
                left: Math.random() * 100,
                color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
                size: 4 + Math.random() * 7,
                delay: Math.random() * 0.8,
                duration: 2.6 + Math.random() * 2.2,
                round: Math.random() > 0.5,
            })),
        [count],
    );
    return (
        <div className="confetti-layer">
            {pieces.map((p) => (
                <span
                    key={p.id}
                    className="confetti-piece"
                    style={{
                        left: `${p.left}vw`,
                        width: p.size,
                        height: p.round ? p.size : p.size * 0.5,
                        background: p.color,
                        borderRadius: p.round ? '50%' : 3,
                        animationDelay: `${p.delay}s`,
                        animationDuration: `${p.duration}s`,
                    }}
                />
            ))}
        </div>
    );
}

function accuracyColor(acc: number): string {
    if (acc >= 70) return 'var(--green)';
    if (acc >= 50) return 'var(--amber)';
    return 'var(--red)';
}

export default function ResultsScreen({
    result,
    team1Name,
    team2Name,
    onReplay,
    onChangeCategory,
    onRestart,
}: Props) {
    const { mode, player, team1, team2, unlimited } = result;

    // single-player verdict
    const answered = player.correct + player.wrong;
    const percentage = unlimited
        ? player.accuracy
        : answered > 0
          ? (player.score / (answered * 10)) * 100
          : 0;

    const verdict =
        percentage >= 80
            ? { icon: 'fa-trophy', title: 'فوز رائع!', msg: 'أداء استثنائي', cls: '' }
            : percentage >= 60
              ? { icon: 'fa-medal', title: 'نجاح ممتاز!', msg: 'أداء قوي', cls: '' }
              : percentage >= 40
                ? { icon: 'fa-star', title: 'أداء جيد', msg: 'نتيجة محترمة', cls: 'tie' }
                : { icon: 'fa-rotate-right', title: 'حاول مرة أخرى', msg: 'لا تيأس', cls: 'loss' };

    const dualWinner =
        team1.score > team2.score ? 1 : team2.score > team1.score ? 2 : 0;
    const showConfetti =
        mode === 'single' ? player.score > 0 : team1.score > 0 || team2.score > 0;

    const teamCard = (team: typeof team1, num: 1 | 2, name: string) => (
        <div
            className={`team-card ${team.color}${dualWinner === num ? ' winner' : ''}`}
            key={num}
        >
            <div className="team-name">{name}</div>
            <div className="team-sub">الفريق {num === 1 ? 'الأول' : 'الثاني'}</div>
            <div className="team-stats-row">
                <div>
                    <div className="team-stat-v" style={{ color: 'var(--amber)' }}>{team.score}</div>
                    <div className="team-stat-l">النقاط</div>
                </div>
                <div>
                    <div className="team-stat-v" style={{ color: 'var(--green)' }}>{team.correct}</div>
                    <div className="team-stat-l">صحيحة</div>
                </div>
                <div>
                    <div className="team-stat-v" style={{ color: 'var(--red)' }}>{team.wrong}</div>
                    <div className="team-stat-l">خاطئة</div>
                </div>
            </div>
            <div
                className="accuracy-ring"
                style={{ '--acc': team.accuracy } as CSSProperties}
            >
                <span style={{ color: accuracyColor(team.accuracy) }}>{team.accuracy}%</span>
            </div>
            <div className="team-stat-l" style={{ marginTop: 8 }}>مستوى الدقة</div>
        </div>
    );

    return (
        <section className="screen">
            {showConfetti && <Confetti />}

            {mode === 'single' ? (
                <>
                    <div className={`result-banner ${verdict.cls}`}>
                        <div className="result-icon">
                            <i className={`fas ${verdict.icon}`} />
                        </div>
                        <div className="result-title">{verdict.title}</div>
                        <div className="result-message">{verdict.msg}</div>
                        <div className="result-score">
                            {player.name} — النقاط: {player.score} | الدقة: {player.accuracy}%
                            {unlimited && ' | وضع لا نهائي'}
                        </div>
                    </div>
                </>
            ) : (
                <>
                    <div
                        className={`result-banner ${
                            dualWinner === 1 ? '' : dualWinner === 2 ? 'tie' : 'loss'
                        }`}
                    >
                        <div className="result-icon">
                            <i
                                className={`fas ${
                                    dualWinner === 0 ? 'fa-handshake' : 'fa-trophy'
                                }`}
                            />
                        </div>
                        <div className="result-title">
                            {dualWinner === 0
                                ? 'تعادل!'
                                : `${dualWinner === 1 ? team1Name : team2Name} يفوز!`}
                        </div>
                        <div className="result-message">
                            {dualWinner === 0 ? 'كلا الفريقين متساويان' : 'تهانينا!'}
                        </div>
                        <div className="result-score">
                            {team1.score} - {team2.score}
                        </div>
                    </div>
                    <div className="team-results">
                        {teamCard(team1, 1, team1Name)}
                        {teamCard(team2, 2, team2Name)}
                    </div>
                </>
            )}

            <div className="btn-row">
                <button className="btn btn-primary" onClick={onReplay}>
                    <i className="fas fa-play" /> العب مجدداً
                </button>
                <button className="btn btn-ghost" onClick={onChangeCategory}>
                    <i className="fas fa-layer-group" /> تغيير المجال
                </button>
                <button className="btn btn-ghost" onClick={onRestart}>
                    <i className="fas fa-house" /> الرئيسية
                </button>
            </div>
        </section>
    );
}
