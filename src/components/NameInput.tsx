import { useState } from 'react';
import type { GameMode } from '../types';

interface Props {
    mode: GameMode;
    initialPlayer: string;
    initialTeam1: string;
    initialTeam2: string;
    onBack: () => void;
    onContinue: (playerName: string, team1Name: string, team2Name: string) => void;
}

export default function NameInput({
    mode,
    initialPlayer,
    initialTeam1,
    initialTeam2,
    onBack,
    onContinue,
}: Props) {
    const [player, setPlayer] = useState(initialPlayer);
    const [team1, setTeam1] = useState(initialTeam1);
    const [team2, setTeam2] = useState(initialTeam2);

    const submit = () => {
        if (mode === 'dual') {
            let t1 = team1.trim() || 'الفريق الأول';
            let t2 = team2.trim() || 'الفريق الثاني';
            if (t1 === t2) t2 = `${t2} (2)`;
            onContinue('', t1, t2);
        } else {
            onContinue(player.trim() || 'اللاعب', '', '');
        }
    };

    return (
        <section className="screen">
            <span className="kicker">
                <i className="fas fa-id-badge" />
                {mode === 'dual' ? 'أسماء الفريقين' : 'اسم اللاعب'}
            </span>
            <h2 className="title-lg display">
                {mode === 'dual' ? 'سمِّ فريقَيك' : 'ما اسمك؟'}
            </h2>
            <p className="subtitle">سيظهر اسمك في شاشة اللعب والنتائج</p>

            {mode === 'single' ? (
                <div className="input-wrap">
                    <input
                        className="field"
                        type="text"
                        maxLength={24}
                        placeholder="أدخل اسمك هنا"
                        value={player}
                        onChange={(e) => setPlayer(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && submit()}
                        autoFocus
                    />
                </div>
            ) : (
                <div className="input-wrap">
                    <div className="team-inputs">
                        <input
                            className="field"
                            type="text"
                            maxLength={20}
                            placeholder="الفريق الأول"
                            value={team1}
                            onChange={(e) => setTeam1(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && submit()}
                        />
                        <span className="vs">VS</span>
                        <input
                            className="field"
                            type="text"
                            maxLength={20}
                            placeholder="الفريق الثاني"
                            value={team2}
                            onChange={(e) => setTeam2(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && submit()}
                        />
                    </div>
                </div>
            )}

            <div className="btn-row">
                <button className="btn btn-primary" onClick={submit}>
                    متابعة <i className="fas fa-arrow-left" />
                </button>
                <button className="btn btn-ghost" onClick={onBack}>
                    <i className="fas fa-arrow-right" /> رجوع
                </button>
            </div>
        </section>
    );
}
