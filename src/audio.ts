// Web-Audio sound effects. The AudioContext is created lazily on the
// first user gesture (browser autoplay policy) and resumed when needed.

let audioContext: AudioContext | null = null;
let soundEnabled = true;

export function setSoundEnabled(enabled: boolean): void {
    soundEnabled = enabled;
    if (enabled && audioContext?.state === 'suspended') {
        void audioContext.resume();
    }
}

export function isSoundEnabled(): boolean {
    return soundEnabled;
}

function getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    try {
        audioContext ??= new (window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
        if (audioContext.state === 'suspended') void audioContext.resume();
        return audioContext;
    } catch {
        soundEnabled = false;
        return null;
    }
}

function tone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.12,
    delay = 0,
): void {
    if (!soundEnabled) return;
    const ctx = getContext();
    if (!ctx) return;
    try {
        const t = ctx.currentTime + delay;
        const oscillator = ctx.createOscillator();
        const gainNode = ctx.createGain();

        oscillator.connect(gainNode);
        gainNode.connect(ctx.destination);

        oscillator.type = type;
        oscillator.frequency.setValueAtTime(freqStart, t);
        oscillator.frequency.exponentialRampToValueAtTime(freqEnd, t + duration * 0.5);

        gainNode.gain.setValueAtTime(0, t);
        gainNode.gain.linearRampToValueAtTime(volume, t + 0.05);
        gainNode.gain.exponentialRampToValueAtTime(0.01, t + duration);

        oscillator.start(t);
        oscillator.stop(t + duration);
    } catch {
        /* audio is best-effort */
    }
}

export const playStartSound = (): void => {
    tone(440, 880, 0.35, 'triangle', 0.15);
};

export const playCorrectSound = (): void => {
    tone(523.25, 523.25, 0.18, 'sine', 0.14);
    tone(659.25, 659.25, 0.22, 'sine', 0.14, 0.12);
};

export const playWrongSound = (): void => {
    tone(220, 110, 0.4, 'sawtooth', 0.08);
};

export const playTimeOutSound = (): void => {
    tone(330, 165, 0.5, 'square', 0.07);
};

export const playWinSound = (): void => {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => tone(f, f, 0.3, 'triangle', 0.13, i * 0.15));
};

export const playResetSound = (): void => {
    tone(392, 523.25, 0.3, 'sine', 0.1);
};
