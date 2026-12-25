import { questionsDB } from '../data/questions';
import { LIMITS } from '../game/engine';
import type { CategoryId, GameMode } from '../types';

interface Props {
    mode: GameMode;
    category: CategoryId | null;
    questionCount: number;
    unlimited: boolean;
    onSelectCategory: (id: CategoryId) => void;
    onCountChange: (n: number) => void;
    onUnlimitedChange: (v: boolean) => void;
    onStart: () => void;
    onBack: () => void;
}

export default function CategorySelect({
    mode,
    category,
    questionCount,
    unlimited,
    onSelectCategory,
    onCountChange,
    onUnlimitedChange,
    onStart,
    onBack,
}: Props) {
    const limits = LIMITS[mode];

    const clamp = (n: number) => Math.min(limits.max, Math.max(limits.min, n));

    return (
        <section className="screen">
            <span className="kicker">
                <i className="fas fa-layer-group" /> اختر مجال المعلومات
            </span>
            <h2 className="title-lg display">من أي عالم أسئلة؟</h2>
            <p className="subtitle">اختر المجال ثم حدد عدد الأسئلة وابدأ التحدي</p>

            <div className="category-grid">
                {(Object.keys(questionsDB) as CategoryId[]).map((id) => {
                    const cat = questionsDB[id];
                    return (
                        <button
                            key={id}
                            className={`card category-card${category === id ? ' selected' : ''}`}
                            onClick={() => onSelectCategory(id)}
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

            <div className="panel" style={{ marginTop: 22, padding: '18px 22px' }}>
                <div className="stepper">
                    <button
                        className="stepper-btn"
                        disabled={unlimited || questionCount <= limits.min}
                        onClick={() => onCountChange(clamp(questionCount - 1))}
                        aria-label="إنقاص"
                    >
                        <i className="fas fa-minus" />
                    </button>
                    <span className="count-value">
                        {unlimited ? '∞' : questionCount}
                    </span>
                    <button
                        className="stepper-btn"
                        disabled={unlimited || questionCount >= limits.max}
                        onClick={() => onCountChange(clamp(questionCount + 1))}
                        aria-label="زيادة"
                    >
                        <i className="fas fa-plus" />
                    </button>
                    <button
                        className={`unlimited-btn${unlimited ? ' active' : ''}`}
                        onClick={() => onUnlimitedChange(!unlimited)}
                        title="وضع لا نهائي — أسئلة تتجدد تلقائياً"
                    >
                        <i className="fas fa-infinity" /> لا نهائي
                    </button>
                </div>
                <p className="subtitle" style={{ marginTop: 10, fontSize: '0.75rem' }}>
                    {unlimited
                        ? 'أسئلة تتجدد من نفس المجال بلا نهاية — العدّاد يعرض دقة إجاباتك'
                        : `من ${limits.min} إلى ${limits.max} سؤالاً`}
                </p>
            </div>

            {!category && (
                <p
                    style={{
                        textAlign: 'center',
                        color: 'var(--red)',
                        marginTop: 14,
                        fontSize: '0.85rem',
                        fontWeight: 700,
                    }}
                >
                    <i className="fas fa-exclamation-triangle" /> يرجى اختيار مجال أولاً
                </p>
            )}

            <div className="btn-row">
                <button
                    className="btn btn-primary"
                    onClick={onStart}
                    disabled={!category}
                    style={!category ? { opacity: 0.5, cursor: 'not-allowed' } : undefined}
                >
                    <i className="fas fa-play" /> بدء الاختبار
                </button>
                <button className="btn btn-ghost" onClick={onBack}>
                    <i className="fas fa-arrow-right" /> رجوع
                </button>
            </div>
        </section>
    );
}
