// Sounds, the music and their volumes.

const CUE_VOLUME = 0.2529; // the original's level for every sound

export class Sound {
    #context;
    #sounds = {};
    #effects;
    #music;
    #loop = null; // the music's source while it plays
    #loopStart = 0; // context time at which the music's current position was 0
    #musicAt = 0; // seconds into the music while paused

    constructor() {
        this.#context = new AudioContext();
        this.#effects = this.#output();
        this.#music = this.#output();
        // Browsers hold back sound until the player does something.
        for (const type of ['pointerdown', 'pointerup', 'keydown']) {
            window.addEventListener(type, () => this.#wake(), true);
        }
        document.addEventListener('visibilitychange', () => document.hidden ? this.#context.suspend() : this.#wake());
    }

    get context() {
        return this.#context;
    }

    set sounds(sounds) {
        this.#sounds = sounds;
    }

    /** Volumes from 0 to 1. */
    setVolumes(effects, music) {
        this.#effects.gain.value = CUE_VOLUME * effects;
        this.#music.gain.value = CUE_VOLUME * music;
    }

    play(name) {
        // While sound is held back, sounds would pile up and all start at once later.
        if (this.#context.state === 'running') {
            const source = this.#source(name, this.#effects);
            source.start();
        }
    }

    get musicPlaying() {
        return this.#loop !== null;
    }

    startMusic() {
        this.stopMusic();
        this.resumeMusic();
    }

    stopMusic() {
        this.pauseMusic();
        this.#musicAt = 0;
    }

    pauseMusic() {
        if (this.#loop) {
            this.#musicAt = (this.#context.currentTime - this.#loopStart) % this.#sounds.music.seconds;
            this.#loop.stop();
            this.#loop = null;
        }
    }

    resumeMusic() {
        if (!this.#loop) {
            this.#loop = this.#source('music', this.#music);
            this.#loop.loop = true;
            this.#loop.loopEnd = Math.min(this.#sounds.music.seconds, this.#loop.buffer.duration);
            this.#loop.start(0, this.#musicAt);
            this.#loopStart = this.#context.currentTime - this.#musicAt;
        }
    }

    #wake() {
        if (this.#context.state !== 'running' && !document.hidden) {
            this.#context.resume().catch(() => {});
        }
    }

    #output() {
        const gain = this.#context.createGain();
        gain.connect(this.#context.destination);
        return gain;
    }

    #source(name, output) {
        const source = this.#context.createBufferSource();
        source.buffer = this.#sounds[name].buffer;
        source.connect(output);
        return source;
    }
}
