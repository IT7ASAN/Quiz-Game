import { gameState } from './state.js';


        export function setupAudioContext() {
            try {
                gameState.audioContext = new (window.AudioContext || window.webkitAudioContext)();
            } catch (e) {
                console.log("Web Audio API is not supported in this browser");
                gameState.soundEnabled = false;
            }
        }

        // Audio Functions
        export function playStartSound() {
            if (!gameState.soundEnabled || !gameState.audioContext) return;
            
            try {
                const oscillator = gameState.audioContext.createOscillator();
                const gainNode = gameState.audioContext.createGain();
                
                oscillator.connect(gainNode);
                gainNode.connect(gameState.audioContext.destination);
                
                oscillator.frequency.setValueAtTime(523.25, gameState.audioContext.currentTime);
                oscillator.frequency.exponentialRampToValueAtTime(784, gameState.audioContext.currentTime + 0.3);
                
                gainNode.gain.setValueAtTime(0, gameState.audioContext.currentTime);
                gainNode.gain.linearRampToValueAtTime(0.1, gameState.audioContext.currentTime + 0.05);
                gainNode.gain.exponentialRampToValueAtTime(0.01, gameState.audioContext.currentTime + 0.4);
                
                oscillator.start(gameState.audioContext.currentTime);
                oscillator.stop(gameState.audioContext.currentTime + 0.4);
            } catch (e) {
                console.log("Audio error:", e);
            }
        }

        export function playCorrectSound() {
            if (!gameState.soundEnabled || !gameState.audioContext) return;
            
            try {
                const oscillator = gameState.audioContext.createOscillator();
                const gainNode = gameState.audioContext.createGain();
                
                oscillator.connect(gainNode);
                gainNode.connect(gameState.audioContext.destination);
                
                oscillator.frequency.setValueAtTime(659.25, gameState.audioContext.currentTime);
                oscillator.frequency.exponentialRampToValueAtTime(1318.51, gameState.audioContext.currentTime + 0.2);
                
                gainNode.gain.setValueAtTime(0, gameState.audioContext.currentTime);
                gainNode.gain.linearRampToValueAtTime(0.15, gameState.audioContext.currentTime + 0.03);
                gainNode.gain.exponentialRampToValueAtTime(0.01, gameState.audioContext.currentTime + 0.3);
                
                oscillator.type = 'sine';
                oscillator.start(gameState.audioContext.currentTime);
                oscillator.stop(gameState.audioContext.currentTime + 0.3);
            } catch (e) {
                console.log("Audio error:", e);
            }
        }

        export function playWrongSound() {
            if (!gameState.soundEnabled || !gameState.audioContext) return;
            
            try {
                const oscillator = gameState.audioContext.createOscillator();
                const gainNode = gameState.audioContext.createGain();
                
                oscillator.connect(gainNode);
                gainNode.connect(gameState.audioContext.destination);
                
                oscillator.frequency.setValueAtTime(440, gameState.audioContext.currentTime);
                oscillator.frequency.exponentialRampToValueAtTime(220, gameState.audioContext.currentTime + 0.15);
                
                gainNode.gain.setValueAtTime(0, gameState.audioContext.currentTime);
                gainNode.gain.linearRampToValueAtTime(0.15, gameState.audioContext.currentTime + 0.03);
                gainNode.gain.exponentialRampToValueAtTime(0.01, gameState.audioContext.currentTime + 0.25);
                
                oscillator.type = 'sawtooth';
                oscillator.start(gameState.audioContext.currentTime);
                oscillator.stop(gameState.audioContext.currentTime + 0.25);
            } catch (e) {
                console.log("Audio error:", e);
            }
        }

        export function playTimeOutSound() {
            if (!gameState.soundEnabled || !gameState.audioContext) return;
            
            try {
                const oscillator = gameState.audioContext.createOscillator();
                const gainNode = gameState.audioContext.createGain();
                
                oscillator.connect(gainNode);
                gainNode.connect(gameState.audioContext.destination);
                
                oscillator.frequency.setValueAtTime(349.23, gameState.audioContext.currentTime);
                
                gainNode.gain.setValueAtTime(0, gameState.audioContext.currentTime);
                gainNode.gain.linearRampToValueAtTime(0.15, gameState.audioContext.currentTime + 0.05);
                gainNode.gain.exponentialRampToValueAtTime(0.01, gameState.audioContext.currentTime + 0.6);
                
                oscillator.type = 'square';
                oscillator.start(gameState.audioContext.currentTime);
                oscillator.stop(gameState.audioContext.currentTime + 0.6);
            } catch (e) {
                console.log("Audio error:", e);
            }
        }

        export function playWinSound() {
            if (!gameState.soundEnabled || !gameState.audioContext) return;
            
            try {
                const notes = [
                    {freq: 523.25, duration: 0.15},
                    {freq: 659.25, duration: 0.15},
                    {freq: 783.99, duration: 0.15},
                    {freq: 1046.50, duration: 0.3}
                ];
                
                let currentTime = gameState.audioContext.currentTime;
                
                notes.forEach((note, index) => {
                    const oscillator = gameState.audioContext.createOscillator();
                    const gainNode = gameState.audioContext.createGain();
                    
                    oscillator.connect(gainNode);
                    gainNode.connect(gameState.audioContext.destination);
                    
                    oscillator.frequency.value = note.freq;
                    oscillator.type = 'triangle';
                    
                    gainNode.gain.setValueAtTime(0, currentTime);
                    gainNode.gain.linearRampToValueAtTime(0.15, currentTime + 0.03);
                    gainNode.gain.exponentialRampToValueAtTime(0.01, currentTime + note.duration);
                    
                    oscillator.start(currentTime);
                    oscillator.stop(currentTime + note.duration);
                    
                    currentTime += 0.1;
                });
            } catch (e) {
                console.log("Audio error:", e);
            }
        }

        export function playResetSound() {
            if (!gameState.soundEnabled || !gameState.audioContext) return;
            
            try {
                const oscillator = gameState.audioContext.createOscillator();
                const gainNode = gameState.audioContext.createGain();
                
                oscillator.connect(gainNode);
                gainNode.connect(gameState.audioContext.destination);
                
                oscillator.frequency.setValueAtTime(392, gameState.audioContext.currentTime);
                oscillator.frequency.exponentialRampToValueAtTime(523.25, gameState.audioContext.currentTime + 0.2);
                
                gainNode.gain.setValueAtTime(0, gameState.audioContext.currentTime);
                gainNode.gain.linearRampToValueAtTime(0.1, gameState.audioContext.currentTime + 0.05);
                gainNode.gain.exponentialRampToValueAtTime(0.01, gameState.audioContext.currentTime + 0.3);
                
                oscillator.type = 'sine';
                oscillator.start(gameState.audioContext.currentTime);
                oscillator.stop(gameState.audioContext.currentTime + 0.3);
            } catch (e) {
                console.log("Audio error:", e);
            }
        }
