import { gameState } from './state.js';
import { questionsDB } from './data/questions.js';
import {
    setupAudioContext,
    playStartSound,
    playCorrectSound,
    playWrongSound,
    playTimeOutSound,
    playWinSound,
    playResetSound,
} from './audio.js';
import { net } from './net.js';


        export function initializeApp() {
            // Hide all sections initially
            hideAllSections();
            
            // Show preloader
            document.getElementById('preloader').style.display = 'flex';
            
            // Create floating particles
            createParticles();
            
            // Set up audio context
            setupAudioContext();
            
            // Check for saved theme preference
            const savedTheme = localStorage.getItem('quizTheme');
            if (savedTheme === 'light') {
                toggleTheme();
            }
            
            // Initialize questions count
            updateQuestionsCount();
            
            // Simulate loading
            setTimeout(() => {
                hidePreloader();
                showGameModeSection();
                
                // Initialize categories
                createCategoryCards();
                
                // Adjust layout for screen size
                adjustLayoutForScreenSize();
                
                // Add resize listener
                window.addEventListener('resize', adjustLayoutForScreenSize);
            }, 1000);
        }

        export function adjustLayoutForScreenSize() {
            const screenWidth = window.innerWidth;
            const screenHeight = window.innerHeight;
            
            // Adjust font sizes based on screen width
            if (screenWidth < 576) {
                document.body.style.fontSize = '11px';
            } else if (screenWidth < 768) {
                document.body.style.fontSize = '12px';
            } else if (screenWidth < 992) {
                document.body.style.fontSize = '13px';
            } else if (screenWidth < 1200) {
                document.body.style.fontSize = '14px';
            } else {
                document.body.style.fontSize = '15px';
            }
            
            // Adjust layout for very small screens
            if (screenHeight < 600) {
                document.querySelector('.container').style.padding = '3px';
            } else {
                document.querySelector('.container').style.padding = '5px';
            }
        }

        export function hidePreloader() {
            const preloader = document.getElementById('preloader');
            preloader.style.opacity = '0';
            setTimeout(() => {
                preloader.style.display = 'none';
            }, 300);
        }

        export function hideAllSections() {
            const sections = ['game-mode-section', 'player-name-section', 'team-name-section', 'category-section', 'quiz-container', 'results-section'];
            sections.forEach(section => {
                const element = document.getElementById(section);
                if (element) element.style.display = 'none';
            });
        }

        export function showGameModeSection() {
            hideAllSections();
            document.getElementById('game-mode-section').style.display = 'block';
        }

        export function createParticles() {
            const particlesContainer = document.getElementById('particles');
            particlesContainer.innerHTML = '';
            
            const particleCount = 20;
            const colors = ['#6366F1', '#8B5CF6', '#EC4899', '#10B981', '#F59E0B', '#3B82F6'];
            
            for (let i = 0; i < particleCount; i++) {
                const particle = document.createElement('div');
                particle.className = 'particle';
                
                const size = Math.random() * 4 + 2;
                particle.style.width = `${size}px`;
                particle.style.height = `${size}px`;
                particle.style.left = `${Math.random() * 100}vw`;
                particle.style.top = `${Math.random() * 100}vh`;
                particle.style.background = colors[Math.floor(Math.random() * colors.length)];
                particle.style.opacity = Math.random() * 0.2 + 0.1;
                particle.style.animationDelay = `${Math.random() * 15}s`;
                particle.style.animationDuration = `${Math.random() * 10 + 10}s`;
                
                particlesContainer.appendChild(particle);
            }
        }
        export function selectGameMode(mode) {
            gameState.mode = mode;
            
            // Remove selection from all cards
            document.querySelectorAll('.mode-card').forEach(card => {
                card.classList.remove('selected');
            });
            
            // Add selection to clicked card
            event.currentTarget.classList.add('selected');
            
            // Update questions count based on mode
            updateQuestionsCount();
            
            // Automatically show next section after delay
            setTimeout(() => {
                if (gameState.mode === 'dual') {
                    showTeamNameSection();
                } else {
                    showPlayerNameSection();
                }
            }, 200);
        }

        export function showPlayerNameSection() {
            hideAllSections();
            const section = document.getElementById('player-name-section');
            section.style.display = 'block';
            
            // Clear input and set placeholder
            const input = document.getElementById('player-name');
            input.value = '';
            input.placeholder = 'أدخل اسمك هنا';
            input.focus();
        }

        export function showTeamNameSection() {
            hideAllSections();
            const section = document.getElementById('team-name-section');
            section.style.display = 'block';
            
            // Clear inputs and set placeholders
            document.getElementById('team1-name').value = '';
            document.getElementById('team2-name').value = '';
            document.getElementById('team1-name').placeholder = 'أدخل اسم الفريق الأول';
            document.getElementById('team2-name').placeholder = 'أدخل اسم الفريق الثاني';
            document.getElementById('team1-name').focus();
            
            // Set active team indicator
            updateTeamColorIndicators();
        }

        export function updateTeamColorIndicators() {
            const team1Indicator = document.getElementById('team1-color-indicator');
            const team2Indicator = document.getElementById('team2-color-indicator');
            
            if (gameState.team1.active) {
                team1Indicator.classList.add('active');
                team2Indicator.classList.remove('active');
            } else {
                team2Indicator.classList.add('active');
                team1Indicator.classList.remove('active');
            }
        }

        export function proceedToCategories() {
            // Validate inputs
            if (gameState.mode === 'dual') {
                let team1Name = document.getElementById('team1-name').value.trim();
                let team2Name = document.getElementById('team2-name').value.trim();
                
                if (!team1Name) team1Name = 'الفريق الأول';
                if (!team2Name) team2Name = 'الفريق الثاني';
                
                // Prevent duplicate team names
                if (team1Name === team2Name) {
                    team2Name = team2Name + ' (2)';
                }
                
                gameState.team1.name = team1Name;
                gameState.team2.name = team2Name;
            } else {
                let playerName = document.getElementById('player-name').value.trim();
                if (!playerName) playerName = 'اللاعب';
                gameState.player.name = playerName;
            }
            
            showCategorySection();
        }

        export function backToNameSection() {
            if (gameState.mode === 'dual') {
                showTeamNameSection();
            } else {
                showPlayerNameSection();
            }
        }

        export function showCategorySection() {
            hideAllSections();
            document.getElementById('category-section').style.display = 'block';
            
            // Show questions count section
            document.getElementById('questions-count-section').style.display = 'block';
        }

        export function createCategoryCards() {
            const categoryGrid = document.getElementById('category-grid');
            categoryGrid.innerHTML = '';
            
            Object.keys(questionsDB).forEach(categoryId => {
                const category = questionsDB[categoryId];
                const card = document.createElement('div');
                card.className = 'category-card';
                card.onclick = () => selectCategory(categoryId);
                
                card.innerHTML = `
                    <div class="category-icon">
                        <i class="fas ${category.icon}"></i>
                    </div>
                    <h3 class="category-name">${category.name}</h3>
                    <p class="category-desc">${category.description}</p>
                `;
                
                categoryGrid.appendChild(card);
            });
        }

        export function selectCategory(categoryId) {
            gameState.category = categoryId;
            
            // Remove selection from all cards
            document.querySelectorAll('.category-card').forEach(card => {
                card.classList.remove('selected');
            });
            
            // Add selection to clicked card
            event.currentTarget.classList.add('selected');
        }

        export function toggleUnlimited() {
            gameState.unlimited = !gameState.unlimited;
            const btn = document.getElementById('unlimited-toggle');
            if (btn) btn.classList.toggle('active', gameState.unlimited);
            updateQuestionsCount();
        }

        export function updateQuestionsCount() {
            const countElement = document.getElementById('questions-count');
            const hintElement = document.getElementById('count-hint');
            const decreaseBtn = document.getElementById('decrease-count');
            const increaseBtn = document.getElementById('increase-count');

            if (gameState.unlimited) {
                if (countElement) countElement.textContent = '∞';
                if (hintElement) hintElement.textContent = 'وضع لا نهائي — أسئلة تتجدد تلقائياً';
                if (decreaseBtn) decreaseBtn.disabled = true;
                if (increaseBtn) increaseBtn.disabled = true;
                return;
            }

            // Set initial count based on mode
            if (gameState.mode === 'dual') {
                const min = gameState.minQuestionsDual;
                const max = gameState.maxQuestionsDual;
                gameState.selectedQuestionsCount = Math.max(min, Math.min(gameState.selectedQuestionsCount, max));
            } else {
                const min = gameState.minQuestionsSingle;
                const max = gameState.maxQuestionsSingle;
                gameState.selectedQuestionsCount = Math.max(min, Math.min(gameState.selectedQuestionsCount, max));
            }
            
            // Update UI
            if (countElement) {
                countElement.textContent = gameState.selectedQuestionsCount;
                
                // Update hint based on mode
                if (gameState.mode === 'dual') {
                    hintElement.textContent = `من ${gameState.minQuestionsDual} إلى ${gameState.maxQuestionsDual} سؤال`;
                } else {
                    hintElement.textContent = `من ${gameState.minQuestionsSingle} إلى ${gameState.maxQuestionsSingle} سؤال`;
                }
                
                // Update button states
                const minCount = gameState.mode === 'dual' ? gameState.minQuestionsDual : gameState.minQuestionsSingle;
                const maxCount = gameState.mode === 'dual' ? gameState.maxQuestionsDual : gameState.maxQuestionsSingle;
                
                decreaseBtn.disabled = gameState.selectedQuestionsCount <= minCount;
                increaseBtn.disabled = gameState.selectedQuestionsCount >= maxCount;
            }
        }

        export function decreaseQuestionCount() {
            const minCount = gameState.mode === 'dual' ? gameState.minQuestionsDual : gameState.minQuestionsSingle;
            if (gameState.selectedQuestionsCount > minCount) {
                gameState.selectedQuestionsCount--;
                updateQuestionsCount();
            }
        }

        export function increaseQuestionCount() {
            const maxCount = gameState.mode === 'dual' ? gameState.maxQuestionsDual : gameState.maxQuestionsSingle;
            if (gameState.selectedQuestionsCount < maxCount) {
                gameState.selectedQuestionsCount++;
                updateQuestionsCount();
            }
        }

        export function startGameWithQuestions() {
            if (!gameState.category) {
                // Use visual feedback instead of alert
                const categoryCards = document.querySelectorAll('.category-card');
                categoryCards.forEach(card => {
                    card.style.animation = 'shake 0.4s ease';
                    setTimeout(() => {
                        card.style.animation = '';
                    }, 400);
                });
                
                // Show message to user
                const categoryContainer = document.querySelector('.category-container');
                const errorMessage = document.createElement('div');
                errorMessage.className = 'text-center mt-8';
                errorMessage.style.color = 'var(--danger)';
                errorMessage.style.fontSize = '0.8rem';
                errorMessage.innerHTML = '<i class="fas fa-exclamation-triangle"></i> يرجى اختيار مجال المعلومات أولاً';
                
                // Remove any existing error message
                const existingError = categoryContainer.querySelector('.error-message');
                if (existingError) existingError.remove();
                
                errorMessage.classList.add('error-message');
                categoryContainer.appendChild(errorMessage);
                
                // Remove error message after 3 seconds
                setTimeout(() => {
                    if (errorMessage.parentNode) {
                        errorMessage.remove();
                    }
                }, 3000);
                
                return;
            }
            
            // Validate questions count (skip in unlimited mode)
            if (!gameState.unlimited) {
                const minCount = gameState.mode === 'dual' ? gameState.minQuestionsDual : gameState.minQuestionsSingle;
                const maxCount = gameState.mode === 'dual' ? gameState.maxQuestionsDual : gameState.maxQuestionsSingle;

                if (gameState.selectedQuestionsCount < minCount) {
                    gameState.selectedQuestionsCount = minCount;
                    updateQuestionsCount();
                }

                if (gameState.selectedQuestionsCount > maxCount) {
                    gameState.selectedQuestionsCount = maxCount;
                    updateQuestionsCount();
                }
            }

            startGame();
        }

        export function startGame() {
            // Reset game state
            resetGameState();
            
            // Set total questions from selected count (unlimited = endless)
            gameState.totalQuestions = gameState.unlimited ? Infinity : gameState.selectedQuestionsCount;
            
            // Select questions
            selectQuestions();
            
            // Set up UI
            setupQuizUI();
            
            // Show quiz container
            hideAllSections();
            document.getElementById('quiz-container').style.display = 'block';
            
            // Start the game
            gameState.gameActive = true;

            net.emit('game:started', {
                mode: gameState.mode,
                category: gameState.category,
                unlimited: gameState.unlimited,
                totalQuestions: gameState.unlimited ? null : gameState.totalQuestions,
                playerName: document.getElementById('player-name')?.value || '',
            });

            displayQuestion();
            
            // Start timer
            startTimer();
            
            // Play start sound
            playStartSound();
        }

        export function resetGameState() {
            gameState.currentTeam = 1;
            gameState.currentQuestionIndex = 0;
            gameState.timer = 30;
            
            // Reset player stats
            gameState.player.score = 0;
            gameState.player.correct = 0;
            gameState.player.wrong = 0;
            gameState.player.answerTimes = [];
            
            // Reset team stats
            gameState.team1.score = 0;
            gameState.team1.correct = 0;
            gameState.team1.wrong = 0;
            gameState.team1.answerTimes = [];
            gameState.team1.active = true;
            
            gameState.team2.score = 0;
            gameState.team2.correct = 0;
            gameState.team2.wrong = 0;
            gameState.team2.answerTimes = [];
            gameState.team2.active = false;
            
            gameState.questions = [];
            gameState.lastQuestion = null;

            // Clear any auto-advance timeouts
            if (gameState.autoAdvanceTimeout) {
                clearTimeout(gameState.autoAdvanceTimeout);
                gameState.autoAdvanceTimeout = null;
            }
        }

        // Draw `count` fresh questions from the selected category and append them
        // to the question queue. Pools are cloned so the database is never mutated,
        // and repeated if the requested count exceeds the pool size — making the
        // supply effectively unlimited.
        export function drawQuestions(count) {
            const category = questionsDB[gameState.category];
            const makePool = () =>
                category.questions.map((q) => ({ ...q, options: [...q.options] }));

            const pool = makePool();
            while (pool.length < count) {
                pool.push(...makePool());
            }
            shuffleArray(pool);

            // Avoid showing the same question twice in a row across deck refills
            if (
                gameState.lastQuestion &&
                pool.length > 1 &&
                pool[0].question === gameState.lastQuestion
            ) {
                [pool[0], pool[1]] = [pool[1], pool[0]];
            }

            const startIndex = gameState.questions.length;
            for (let j = 0; j < count; j++) {
                const q = pool[j];
                q.team = gameState.mode === 'single' ? 1 : ((startIndex + j) % 2) + 1;
                q.answered = false;
                gameState.questions.push(q);
            }

            const last = gameState.questions[gameState.questions.length - 1];
            if (last) gameState.lastQuestion = last.question;
        }

        export function selectQuestions() {
            gameState.questions = [];
            gameState.lastQuestion = null;

            // Unlimited mode: pre-fill one full shuffled deck; it auto-refills forever.
            // Fixed mode: draw exactly the requested count (pool repeats if needed).
            const category = questionsDB[gameState.category];
            const count = gameState.unlimited
                ? category.questions.length
                : gameState.selectedQuestionsCount;
            drawQuestions(count);
        }

        export function shuffleArray(array) {
            for (let i = array.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [array[i], array[j]] = [array[j], array[i]];
            }
            return array;
        }

        export function setupQuizUI() {
            // Update question counter (∞ in endless mode)
            document.getElementById('total-questions').textContent = gameState.unlimited ? '∞' : gameState.totalQuestions;

            // Progress label: accuracy in endless mode
            const progressLabel = document.getElementById('progress-label-text');
            if (progressLabel) {
                progressLabel.textContent = gameState.unlimited ? 'نسبة الدقة' : 'التقدم';
            }

            // Update player info display (adds the endless badge when active)
            updatePlayerInfo();
            
            // Update control buttons
            updateControlButtons();
            
            // Reset stats display
            document.getElementById('score').textContent = '0';
            document.getElementById('correct-answers').textContent = '0';
            document.getElementById('timer').textContent = '30';
        }

        export function updatePlayerInfo() {
            const playerNameDisplay = document.getElementById('player-name-display');
            const playerMode = document.getElementById('player-mode');
            const playerAvatar = document.getElementById('player-avatar');
            const questionContainer = document.getElementById('question-container');
            
            const endlessBadge = gameState.unlimited
                ? ' <span class="endless-badge"><i class="fas fa-infinity"></i> لا نهائي</span>'
                : '';

            if (gameState.mode === 'single') {
                playerNameDisplay.textContent = gameState.player.name;
                playerMode.innerHTML = `لعبة فردية${endlessBadge}`;
                playerAvatar.className = 'player-avatar single';
                playerAvatar.innerHTML = '<i class="fas fa-user"></i>';
                questionContainer.className = 'question-container';
            } else {
                const currentTeam = gameState.currentTeam === 1 ? gameState.team1 : gameState.team2;
                playerNameDisplay.textContent = currentTeam.name;
                playerMode.innerHTML = `دور ${currentTeam.name}${endlessBadge}`;
                playerAvatar.className = `player-avatar team${gameState.currentTeam}`;
                playerAvatar.innerHTML = '<i class="fas fa-users"></i>';
                
                // تغيير لون صندوق الأسئلة حسب الفريق النشط
                questionContainer.className = `question-container team${gameState.currentTeam}-active`;
                
                // Update active team indicators
                gameState.team1.active = (gameState.currentTeam === 1);
                gameState.team2.active = (gameState.currentTeam === 2);
                updateTeamColorIndicators();
            }
        }

        export function updateControlButtons() {
            // Update theme button
            const themeIcon = document.querySelector('.quiz-controls .control-btn-small:nth-child(1) i');
            themeIcon.className = document.body.classList.contains('light-mode') ? 'fas fa-sun' : 'fas fa-moon';
            
            // Update timer button
            const timerIcon = document.querySelector('#timer-toggle-btn i');
            timerIcon.className = gameState.timerActive ? 'fas fa-pause' : 'fas fa-play';
            
            // Update sound button
            const soundIcon = document.querySelector('#sound-toggle-btn i');
            soundIcon.className = gameState.soundEnabled ? 'fas fa-volume-up' : 'fas fa-volume-mute';
        }

        export function displayQuestion() {
            if (gameState.currentQuestionIndex >= gameState.questions.length) {
                if (gameState.unlimited) {
                    // Endless mode: draw a fresh shuffled deck and keep playing
                    drawQuestions(questionsDB[gameState.category].questions.length);
                } else {
                    endGame();
                    return;
                }
            }

            const question = gameState.questions[gameState.currentQuestionIndex];

            // Broadcast the shown question to the session (local loopback
            // today; remote peers when a transport is attached).
            net.emit('question:shown', {
                mode: gameState.mode,
                category: gameState.category,
                index: gameState.currentQuestionIndex,
                total: gameState.unlimited ? null : gameState.totalQuestions,
                question: question.question,
            });

            // Update question text
            document.getElementById('question-text').textContent = question.question;
            
            // Update difficulty
            const difficultyText = {
                'easy': 'سهل',
                'medium': 'متوسط',
                'hard': 'صعب'
            };
            document.getElementById('question-difficulty').textContent = difficultyText[question.difficulty] || 'متوسط';
            
            // Update question counter
            document.getElementById('current-question').textContent = gameState.currentQuestionIndex + 1;
            
            // Update progress
            let progress;
            if (gameState.unlimited) {
                // Endless mode: progress bar shows live accuracy
                const answered = gameState.mode === 'single'
                    ? gameState.player.correct + gameState.player.wrong
                    : gameState.team1.correct + gameState.team1.wrong +
                      gameState.team2.correct + gameState.team2.wrong;
                const correctTotal = gameState.mode === 'single'
                    ? gameState.player.correct
                    : gameState.team1.correct + gameState.team2.correct;
                progress = answered > 0 ? Math.round((correctTotal / answered) * 100) : 0;
            } else {
                progress = (gameState.currentQuestionIndex / gameState.totalQuestions) * 100;
            }
            document.getElementById('progress-fill').style.width = `${progress}%`;
            document.getElementById('progress-percentage').textContent = `${Math.round(progress)}%`;

            // Re-trigger question entrance animation
            const qContainer = document.getElementById('question-container');
            qContainer.classList.remove('q-enter');
            void qContainer.offsetWidth;
            qContainer.classList.add('q-enter');
            
            // Create options
            const optionsGrid = document.getElementById('options-grid');
            optionsGrid.innerHTML = '';
            
            const letters = ['أ', 'ب', 'ج', 'د'];
            
            // خلط الخيارات عشوائياً
            let options = [...question.options];
            shuffleArray(options);
            
            options.forEach((option, index) => {
                const button = document.createElement('button');
                button.className = 'option-btn';
                button.style.animationDelay = `${index * 0.07}s`;
                button.innerHTML = `
                    <span>${option}</span>
                    <span class="option-letter">${letters[index]}</span>
                `;
                
                button.onclick = () => selectAnswer(option, question.answer);
                optionsGrid.appendChild(button);
            });
            
            // Show auto-advance indicator
            document.getElementById('auto-advance-indicator').style.display = 'block';
            
            // Reset timer
            gameState.timer = 30;
            document.getElementById('timer').textContent = gameState.timer;
            
            // Update player info
            updatePlayerInfo();
        }

        export function selectAnswer(selectedOption, correctAnswer) {
            if (!gameState.gameActive) return;
            
            const question = gameState.questions[gameState.currentQuestionIndex];
            if (question.answered) return;
            
            question.answered = true;
            question.selectedAnswer = selectedOption;
            question.isCorrect = selectedOption === correctAnswer;
            
            // Disable all option buttons
            const optionButtons = document.querySelectorAll('.option-btn');
            optionButtons.forEach(btn => {
                btn.classList.add('answered');
                btn.disabled = true;
            });
            
            // Highlight correct and wrong answers
            optionButtons.forEach(btn => {
                const optionText = btn.querySelector('span:first-child').textContent;
                if (optionText === correctAnswer) {
                    btn.classList.add('correct');
                } else if (optionText === selectedOption && selectedOption !== correctAnswer) {
                    btn.classList.add('wrong');
                }
            });
            
            // Update player/team statistics
            if (gameState.mode === 'single') {
                if (question.isCorrect) {
                    gameState.player.score += 10;
                    gameState.player.correct++;
                    playCorrectSound();
                } else {
                    gameState.player.wrong++;
                    playWrongSound();
                }
            } else {
                const team = question.team === 1 ? gameState.team1 : gameState.team2;
                if (question.isCorrect) {
                    team.score += 10;
                    team.correct++;
                    playCorrectSound();
                } else {
                    team.wrong++;
                    playWrongSound();
                }
            }
            
            // Update stats
            updateStats();

            net.emit('answer:result', {
                mode: gameState.mode,
                index: gameState.currentQuestionIndex,
                isCorrect: question.isCorrect,
                selectedAnswer: selectedOption,
                correctAnswer: correctAnswer,
            });

            // Hide auto-advance indicator
            document.getElementById('auto-advance-indicator').style.display = 'none';
            
            // Stop timer
            stopTimer();
            
            // Auto move to next question after delay
            gameState.autoAdvanceTimeout = setTimeout(() => {
                nextQuestion();
            }, 1500);
        }

        export function updateStats() {
            // Update scores based on mode
            if (gameState.mode === 'single') {
                document.getElementById('score').textContent = gameState.player.score;
                document.getElementById('correct-answers').textContent = gameState.player.correct;
            } else {
                // Show current team's score
                const currentTeam = gameState.currentTeam === 1 ? gameState.team1 : gameState.team2;
                document.getElementById('score').textContent = currentTeam.score;
                document.getElementById('correct-answers').textContent = currentTeam.correct;
            }
        }

        export function nextQuestion() {
            // Clear auto-advance timeout
            if (gameState.autoAdvanceTimeout) {
                clearTimeout(gameState.autoAdvanceTimeout);
                gameState.autoAdvanceTimeout = null;
            }
            
            gameState.currentQuestionIndex++;
            
            // Switch teams in dual mode
            if (gameState.mode === 'dual') {
                gameState.currentTeam = gameState.currentTeam === 1 ? 2 : 1;
            }
            
            displayQuestion();
            
            // Restart timer if active
            if (gameState.timerActive) {
                startTimer();
            }
        }

        export function startTimer() {
            stopTimer(); // Clear any existing timer
            
            gameState.timerInterval = setInterval(() => {
                gameState.timer--;
                document.getElementById('timer').textContent = gameState.timer;
                
                // Change timer color based on remaining time
                const timerElement = document.getElementById('timer');
                if (gameState.timer <= 10) {
                    timerElement.style.color = 'var(--danger)';
                    if (gameState.timer <= 5) {
                        timerElement.style.animation = 'shake 0.5s ease infinite';
                    }
                } else if (gameState.timer <= 20) {
                    timerElement.style.color = 'var(--warning)';
                    timerElement.style.animation = 'none';
                } else {
                    timerElement.style.color = 'var(--accent)';
                    timerElement.style.animation = 'none';
                }
                
                if (gameState.timer <= 0) {
                    stopTimer();
                    // Auto-select answer (wrong) if time runs out
                    const question = gameState.questions[gameState.currentQuestionIndex];
                    if (question && !question.answered) {
                        selectAnswer('', question.answer);
                    }
                    playTimeOutSound();
                }
            }, 1000);
        }

        export function stopTimer() {
            if (gameState.timerInterval) {
                clearInterval(gameState.timerInterval);
                gameState.timerInterval = null;
            }
        }

        export function endGame() {
            gameState.gameActive = false;
            stopTimer();
            
            // Clear auto-advance timeout
            if (gameState.autoAdvanceTimeout) {
                clearTimeout(gameState.autoAdvanceTimeout);
                gameState.autoAdvanceTimeout = null;
            }
            
            // Calculate final results
            calculateResults();

            net.emit('game:ended', {
                mode: gameState.mode,
                category: gameState.category,
                player: { ...gameState.player },
                team1: { ...gameState.team1 },
                team2: { ...gameState.team2 },
                answered: gameState.currentQuestionIndex,
            });

            // Show results section
            hideAllSections();
            document.getElementById('results-section').style.display = 'block';
            
            // Display results
            displayResults();
            
            // Create confetti if win
            if (gameState.mode === 'single' && gameState.player.score > 0) {
                createConfetti();
                playWinSound();
            } else if (gameState.mode === 'dual' && (gameState.team1.score > 0 || gameState.team2.score > 0)) {
                createConfetti();
                playWinSound();
            }
        }

        export function calculateResults() {
            // Calculate accuracy
            if (gameState.mode === 'single') {
                const total = gameState.player.correct + gameState.player.wrong;
                gameState.player.accuracy = total > 0 ? 
                    Math.round((gameState.player.correct / total) * 100) : 0;
            } else {
                const team1Total = gameState.team1.correct + gameState.team1.wrong;
                const team2Total = gameState.team2.correct + gameState.team2.wrong;
                
                gameState.team1.accuracy = team1Total > 0 ? 
                    Math.round((gameState.team1.correct / team1Total) * 100) : 0;
                gameState.team2.accuracy = team2Total > 0 ? 
                    Math.round((gameState.team2.correct / team2Total) * 100) : 0;
            }
        }

        export function displayResults() {
            const resultBanner = document.getElementById('result-banner');
            const resultIcon = document.getElementById('result-icon');
            const resultTitle = document.getElementById('result-title');
            const resultMessage = document.getElementById('result-message');
            const resultScore = document.getElementById('result-score');
            const teamsResults = document.getElementById('teams-results');
            
            if (gameState.mode === 'single') {
                // Single player results (accuracy-based in endless mode,
                // answered-based when the game ends early)
                const answered = gameState.player.correct + gameState.player.wrong;
                const percentage = gameState.unlimited
                    ? gameState.player.accuracy
                    : answered > 0
                      ? (gameState.player.score / (answered * 10)) * 100
                      : 0;
                
                // Determine result type
                if (percentage >= 80) {
                    resultBanner.className = 'result-banner win';
                    resultIcon.innerHTML = '<i class="fas fa-trophy"></i>';
                    resultTitle.textContent = 'فوز رائع!';
                    resultMessage.textContent = 'أداء استثنائي';
                } else if (percentage >= 60) {
                    resultBanner.className = 'result-banner win';
                    resultIcon.innerHTML = '<i class="fas fa-medal"></i>';
                    resultTitle.textContent = 'نجاح ممتاز!';
                    resultMessage.textContent = 'أداء قوي';
                } else if (percentage >= 40) {
                    resultBanner.className = 'result-banner tie';
                    resultIcon.innerHTML = '<i class="fas fa-star"></i>';
                    resultTitle.textContent = 'أداء جيد';
                    resultMessage.textContent = 'نتيجة محترمة';
                } else {
                    resultBanner.className = 'result-banner loss';
                    resultIcon.innerHTML = '<i class="fas fa-redo"></i>';
                    resultTitle.textContent = 'حاول مرة أخرى';
                    resultMessage.textContent = 'لا تيأس';
                }
                
                resultScore.textContent = `النقاط: ${gameState.player.score} | الدقة: ${gameState.player.accuracy}%`;
                
                // Hide teams results for single player
                teamsResults.style.display = 'none';
            } else {
                // Dual mode results
                teamsResults.style.display = 'grid';
                teamsResults.innerHTML = '';
                
                const team1Card = createTeamResultCard(gameState.team1, 1);
                const team2Card = createTeamResultCard(gameState.team2, 2);
                
                teamsResults.appendChild(team1Card);
                teamsResults.appendChild(team2Card);
                
                // Determine winner
                if (gameState.team1.score > gameState.team2.score) {
                    resultBanner.className = 'result-banner blue-team';
                    resultIcon.innerHTML = '<i class="fas fa-trophy"></i>';
                    resultTitle.textContent = `${gameState.team1.name} يفوز!`;
                    resultMessage.textContent = 'تهانينا!';
                    resultScore.textContent = `النقاط: ${gameState.team1.score} - ${gameState.team2.score}`;
                    
                    // Mark winner card
                    team1Card.classList.add('winner');
                } else if (gameState.team2.score > gameState.team1.score) {
                    resultBanner.className = 'result-banner pink-team';
                    resultIcon.innerHTML = '<i class="fas fa-trophy"></i>';
                    resultTitle.textContent = `${gameState.team2.name} يفوز!`;
                    resultMessage.textContent = 'تهانينا!';
                    resultScore.textContent = `النقاط: ${gameState.team2.score} - ${gameState.team1.score}`;
                    
                    // Mark winner card
                    team2Card.classList.add('winner');
                } else {
                    resultBanner.className = 'result-banner tie';
                    resultIcon.innerHTML = '<i class="fas fa-handshake"></i>';
                    resultTitle.textContent = 'تعادل!';
                    resultMessage.textContent = 'كلا الفريقين متساويان';
                    resultScore.textContent = `النقاط: ${gameState.team1.score} - ${gameState.team2.score}`;
                }
            }
        }

        export function createTeamResultCard(team, teamNumber) {
            const card = document.createElement('div');
            card.className = `team-result-card ${team.color}`;
            
            card.innerHTML = `
                <div class="team-header">
                    <div class="team-avatar ${team.color}">
                        <i class="fas fa-users"></i>
                    </div>
                    <div>
                        <div class="team-name">${team.name}</div>
                        <div style="color: var(--primary-light); font-size: 0.7rem;">الفريق ${teamNumber === 1 ? 'الأول' : 'الثاني'}</div>
                    </div>
                </div>
                <div class="team-stats">
                    <div class="team-stat">
                        <div class="team-stat-value" style="color: var(--success);">${team.score}</div>
                        <div class="team-stat-label">النقاط</div>
                    </div>
                    <div class="team-stat">
                        <div class="team-stat-value" style="color: var(--info);">${team.correct}</div>
                        <div class="team-stat-label">صحيحة</div>
                    </div>
                    <div class="team-stat">
                        <div class="team-stat-value" style="color: var(--danger);">${team.wrong}</div>
                        <div class="team-stat-label">خاطئة</div>
                    </div>
                </div>
                <div class="team-accuracy">
                    <div class="accuracy-value" style="color: ${team.accuracy >= 70 ? 'var(--success)' : team.accuracy >= 50 ? 'var(--warning)' : 'var(--danger)'};">${team.accuracy}%</div>
                    <div class="accuracy-label">مستوى الدقة</div>
                </div>
            `;
            
            return card;
        }

        export function createConfetti() {
            const confettiContainer = document.getElementById('confetti-container');
            confettiContainer.innerHTML = '';
            
            const colors = ['#6366F1', '#8B5CF6', '#EC4899', '#10B981', '#F59E0B', '#EF4444', '#3B82F6'];
            
            for (let i = 0; i < 50; i++) {
                const confetti = document.createElement('div');
                confetti.className = 'confetti';
                
                confetti.style.left = `${Math.random() * 100}vw`;
                confetti.style.backgroundColor = colors[Math.floor(Math.random() * colors.length)];
                confetti.style.width = `${Math.random() * 6 + 3}px`;
                confetti.style.height = `${Math.random() * 6 + 3}px`;
                confetti.style.animationDelay = `${Math.random() * 1}s`;
                confetti.style.animationDuration = `${Math.random() * 2 + 2}s`;
                
                confettiContainer.appendChild(confetti);
            }
            
            // Remove confetti after 5 seconds
            setTimeout(() => {
                confettiContainer.innerHTML = '';
            }, 5000);
        }

        export function restartGame() {
            gameState.gameActive = false;
            
            // Reset everything
            hideAllSections();
            document.getElementById('game-mode-section').style.display = 'block';
            
            // Remove selection from all cards
            document.querySelectorAll('.mode-card, .category-card').forEach(card => {
                card.classList.remove('selected');
            });
            
            // Reset category selection
            gameState.category = null;
            
            // Stop timer
            stopTimer();
            
            // Clear auto-advance timeout
            if (gameState.autoAdvanceTimeout) {
                clearTimeout(gameState.autoAdvanceTimeout);
                gameState.autoAdvanceTimeout = null;
            }
            
            // Reset timer display
            gameState.timer = 30;
            document.getElementById('timer').textContent = gameState.timer;
            document.getElementById('timer').style.color = '';
            document.getElementById('timer').style.animation = 'none';
            
            // Remove confetti
            document.getElementById('confetti-container').innerHTML = '';
            
            // Reset input styles
            const inputs = document.querySelectorAll('.player-input');
            inputs.forEach(input => {
                input.style.borderColor = '';
                input.style.boxShadow = '';
            });
            
            // Play reset sound
            playResetSound();
        }

        export function backToCategories() {
            showCategorySection();
        }

        // Control functions
        export function toggleTheme() {
            document.body.classList.toggle('light-mode');
            gameState.theme = document.body.classList.contains('light-mode') ? 'light' : 'dark';
            localStorage.setItem('quizTheme', gameState.theme);
            updateControlButtons();
        }

        export function toggleTimer() {
            gameState.timerActive = !gameState.timerActive;
            updateControlButtons();
            
            if (gameState.timerActive && gameState.gameActive) {
                startTimer();
            } else {
                stopTimer();
            }
        }

        export function toggleSound() {
            gameState.soundEnabled = !gameState.soundEnabled;
            updateControlButtons();
            
            if (gameState.soundEnabled && gameState.audioContext && gameState.audioContext.state === 'suspended') {
                gameState.audioContext.resume();
            }
        }

