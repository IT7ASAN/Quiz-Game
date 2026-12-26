import type { GameMode } from '../types';

interface Props {
    onSelect: (mode: GameMode) => void;
    onOnline: () => void;
}

export default function ModeSelect({ onSelect, onOnline }: Props) {
    return (
        <section className="screen mode-screen">
            {/* floating decorative question marks */}
            <span className="float-q fq1">؟</span>
            <span className="float-q fq2">؟</span>
            <span className="float-q fq3">؟</span>

            <div className="mode-hero">
                <div className="hero-emblem">
                    <div className="emblem-ring" />
                    <i className="fas fa-trophy" />
                </div>
                <span className="kicker">
                    <i className="fas fa-bolt" /> لعبة الأسئلة السريعة
                </span>
                <h1 className="title-xl display">تحدي المعلومات</h1>
                <p className="subtitle">
                    اختبر معلوماتك في 8 مجالات — فردي أو تحدي ثنائي بين فريقين
                </p>
                <div className="mode-stats">
                    <span className="stat-pill"><i className="fas fa-layer-group" /> 8 مجالات</span>
                    <span className="stat-pill"><i className="fas fa-infinity" /> أسئلة لا نهائية</span>
                    <span className="stat-pill"><i className="fas fa-satellite-dish" /> لعب عن بعد</span>
                </div>
            </div>

            <div className="mode-grid">
                <button
                    className="card mode-card mode-in"
                    style={{ animationDelay: '0.05s' }}
                    onClick={() => onSelect('single')}
                >
                    <div className="mode-icon">
                        <i className="fas fa-user-astronaut" />
                    </div>
                    <div className="mode-title">لعبة فردية</div>
                    <p className="mode-desc">
                        العب بمفردك واجمع النقاط — وضع لا نهائي متاح
                    </p>
                    <span className="mode-tag solo">سريع ومرن</span>
                </button>

                <button
                    className="card mode-card dual mode-in"
                    style={{ animationDelay: '0.15s' }}
                    onClick={() => onSelect('dual')}
                >
                    <div className="mode-icon">
                        <i className="fas fa-people-arrows" />
                    </div>
                    <div className="mode-title">تحدي ثنائي</div>
                    <p className="mode-desc">
                        فريقان يتنافسان بالتناوب — من يجمع نقاطاً أكثر يفوز
                    </p>
                    <span className="mode-tag team">على نفس الجهاز</span>
                </button>

                <button
                    className="card mode-online mode-in"
                    style={{ animationDelay: '0.25s' }}
                    onClick={onOnline}
                >
                    <div className="online-inner">
                        <div className="mode-icon" style={{ margin: 0, background: 'linear-gradient(120deg,#22d3ee,#3b82f6)', boxShadow: '0 12px 34px rgba(34,211,238,0.4)' }}>
                            <i className="fas fa-globe" />
                        </div>
                        <div className="online-text">
                            <div className="online-title">
                                العب مع صديقك عن بعد
                                <span className="live-dot" />
                            </div>
                            <p className="mode-desc" style={{ marginTop: 4 }}>
                                تحدي 1 ضد 1 بين جهازين — أنشئ غرفة بكود وشاركها
                            </p>
                        </div>
                        <i className="fas fa-arrow-left online-arrow" />
                    </div>
                </button>
            </div>

            <p className="foot-credit">
                <i className="fas fa-brain" /> تصميم حسن علاء (it7asan)
            </p>
        </section>
    );
}
