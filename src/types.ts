export type GameMode = 'single' | 'dual';

export type Screen =
    | 'mode'
    | 'name'
    | 'category'
    | 'quiz'
    | 'results'
    | 'online-lobby'
    | 'online-setup'
    | 'online-game'
    | 'profile'
    | 'admin';

export type CategoryId =
    | 'programming'
    | 'technology'
    | 'environment'
    | 'history'
    | 'sports'
    | 'general'
    | 'medical'
    | 'science';

export type Difficulty = 'easy' | 'medium' | 'hard';

export interface Question {
    question: string;
    options: string[];
    answer: string;
    difficulty: Difficulty;
    /** Dual mode: which team's turn drew this question. */
    team?: 1 | 2;
    answered?: boolean;
    selectedAnswer?: string;
    isCorrect?: boolean;
}

export interface CategoryDef {
    name: string;
    icon: string;
    description: string;
    questions: Question[];
}

export interface PlayerStats {
    name: string;
    score: number;
    correct: number;
    wrong: number;
    accuracy: number;
}

export interface TeamStats extends PlayerStats {
    color: 'blue' | 'pink';
    active: boolean;
}

export interface GameSettings {
    theme: 'dark' | 'light';
    timerActive: boolean;
    soundEnabled: boolean;
}

export interface QuizConfig {
    mode: GameMode;
    category: CategoryId;
    unlimited: boolean;
    questionCount: number;
    playerName: string;
    team1Name: string;
    team2Name: string;
}

export interface GameResult {
    mode: GameMode;
    category: CategoryId;
    unlimited: boolean;
    player: PlayerStats;
    team1: TeamStats;
    team2: TeamStats;
    answered: number;
}
