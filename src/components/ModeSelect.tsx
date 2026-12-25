import type { GameMode } from '../types';

interface Props {
    onSelect: (mode: GameMode) => void;
}

export default function ModeSelect({ onSelect }: Props) {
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
            </div>

            <p className="foot-credit">
                <i className="fas fa-brain" /> تصميم حسن علاء (it7asan)
            </p>
        </section>
    );
}
