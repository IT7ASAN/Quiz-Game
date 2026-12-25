// Central mutable game state shared by all modules.
// For remote multiplayer this object becomes the replicated snapshot.
        // Game State
        export const gameState = {
            mode: null,
            category: null,
            currentTeam: 1,
            questions: [],
            currentQuestionIndex: 0,
            player: {
                name: '',
                score: 0,
                correct: 0,
                wrong: 0,
                answerTimes: []
            },
            team1: {
                name: '',
                score: 0,
                correct: 0,
                wrong: 0,
                answerTimes: [],
                color: 'blue',
                active: true
            },
            team2: {
                name: '',
                score: 0,
                wrong: 0,
                correct: 0,
                answerTimes: [],
                color: 'pink',
                active: false
            },
            gameActive: false,
            timerActive: true,
            soundEnabled: true,
            timer: 30,
            timerInterval: null,
            selectedQuestionsCount: 5,
            minQuestionsSingle: 5,
            maxQuestionsSingle: 20,
            minQuestionsDual: 12,
            maxQuestionsDual: 35,
            totalQuestions: 5,
            unlimited: false,
            lastQuestion: null,
            audioContext: null,
            autoAdvanceTimeout: null,
            theme: 'dark'
        };
