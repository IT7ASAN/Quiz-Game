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
                    اختبر معلوماتك في 8 مجالات — فردي أو تحدٍّ جماعي عن بعد
                </p>
                <div className="mode-stats">
                    <span className="stat-pill"><i className="fas fa-layer-group" /> 8 مجالات</span>
                    <span className="stat-pill"><i className="fas fa-infinity" /> أسئلة لا نهائية</span>
                    <span className="stat-pill"><i className="fas fa-door-open" /> غرف لعب مباشرة</span>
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
                    <span className="mode-tag solo">فوري — بدون حساب</span>
                </button>

                <button
                    className="card mode-card mode-room mode-in"
                    style={{ animationDelay: '0.15s' }}
                    onClick={onOnline}
                >
                    <div className="room-inner">
                        <div className="room-icon">
                            <i className="fas fa-door-open" />
                            <span className="live-dot" />
                        </div>
                        <div className="room-text">
                            <div className="room-title">افتح غرفة للعب الجماعي</div>
                            <p className="mode-desc" style={{ marginTop: 4 }}>
                                تحدي 1 ضد 1 مع صديقك عن بعد — أنشئ غرفة وشارك الكود
                            </p>
                        </div>
                        <div className="room-cta">
                            <span>ادخل الغرفة</span>
                            <i className="fas fa-arrow-left" />
                        </div>
                    </div>
                </button>
            </div>

            <p className="foot-credit">
                <i className="fas fa-brain" /> تصميم حسن علاء (it7asan)
            </p>
        </section>
    );
}
