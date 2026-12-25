import type { GameMode } from '../types';

interface Props {
    onSelect: (mode: GameMode) => void;
    onOnline: () => void;
}

export default function ModeSelect({ onSelect, onOnline }: Props) {
    return (
        <section className="screen">
            <span className="kicker">
                <i className="fas fa-bolt" /> لعبة الأسئلة السريعة
            </span>
            <h1 className="title-xl display">تحدي المعلومات</h1>
            <p className="subtitle">
                اختبر معلوماتك في 8 مجالات — فردي أو تحدي ثنائي بين فريقين
            </p>

            <div className="mode-grid">
                <button className="card mode-card" onClick={() => onSelect('single')}>
                    <div className="mode-icon">
                        <i className="fas fa-user" />
                    </div>
                    <div className="mode-title">لعبة فردية</div>
                    <p className="mode-desc">
                        العب بمفردك واجمع النقاط — وضع لا نهائي متاح
                    </p>
                </button>

                <button className="card mode-card dual" onClick={() => onSelect('dual')}>
                    <div className="mode-icon">
                        <i className="fas fa-users" />
                    </div>
                    <div className="mode-title">تحدي ثنائي</div>
                    <p className="mode-desc">
                        فريقان يتنافسان بالتناوب — من يجمع نقاطاً أكثر يفوز
                    </p>
                </button>

                <button
                    className="card mode-card"
                    onClick={onOnline}
                    style={{ gridColumn: '1 / -1', padding: '22px' }}
                >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 18, justifyContent: 'center' }}>
                        <div className="mode-icon" style={{ margin: 0, background: 'linear-gradient(120deg,#22d3ee,#3b82f6)' }}>
                            <i className="fas fa-globe" />
                        </div>
                        <div style={{ textAlign: 'start' }}>
                            <div className="mode-title">العب مع صديقك عن بعد</div>
                            <p className="mode-desc" style={{ marginTop: 4 }}>
                                تحدي 1 ضد 1 بين جهازين — أنشئ غرفة بكود وشاركها
                            </p>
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
