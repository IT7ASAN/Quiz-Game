import type { CategoryId, Question } from '../types';
import { questionsDB } from '../data/questions';

export const QUESTION_TIME = 30;
export const POINTS_PER_ANSWER = 10;
export const AUTO_ADVANCE_MS = 1500;

export const LIMITS = {
    single: { min: 5, max: 20, default: 10 },
    dual: { min: 12, max: 35, default: 15 },
} as const;

export function shuffleArray<T>(array: T[]): T[] {
    for (let i = array.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
}

interface DeckState {
    questions: Question[];
    lastQuestion: string | null;
}

/**
 * Draw `count` fresh questions from the category pool and append them to
 * the deck. Pools are cloned so the database is never mutated; the pool
 * repeats if the requested count exceeds its size — effectively unlimited.
 */
export function drawQuestions(
    deck: DeckState,
    category: CategoryId,
    mode: 'single' | 'dual',
    count: number,
): void {
    const pool = questionsDB[category].questions.map((q) => ({
        ...q,
        options: shuffleArray([...q.options]),
    }));
    while (pool.length < count) {
        pool.push(
            ...questionsDB[category].questions.map((q) => ({
                ...q,
                options: shuffleArray([...q.options]),
            })),
        );
    }
    shuffleArray(pool);

    // Avoid showing the same question twice in a row across deck refills
    if (deck.lastQuestion && pool.length > 1 && pool[0].question === deck.lastQuestion) {
        [pool[0], pool[1]] = [pool[1], pool[0]];
    }

    const startIndex = deck.questions.length;
    for (let j = 0; j < count; j++) {
        const q = pool[j];
        deck.questions.push({
            ...q,
            team: mode === 'single' ? 1 : (((startIndex + j) % 2) + 1) as 1 | 2,
            answered: false,
        });
    }

    const last = deck.questions[deck.questions.length - 1];
    if (last) deck.lastQuestion = last.question;
}

export function createDeck(): DeckState {
    return { questions: [], lastQuestion: null };
}

export function initialStats(name = '') {
    return { name, score: 0, correct: 0, wrong: 0, accuracy: 0 };
}
