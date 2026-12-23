import { Sound } from './audio.js';
import { startFullscreen } from './fullscreen.js';
import { Game } from './game.js';
import { Input } from './input.js';
import { downloadPack, openPack } from './pack.js';
import { Screen } from './screen.js';

const STEP = 1000 / 60; // the original runs at 60 steps a second
const MAX_STEPS = 5; // after a stall, the game goes on instead of catching up

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const screen = new Screen(canvas);
const sound = new Sound();

function run(game) {
    let last = performance.now();
    let behind = 0;
    const frame = now => {
        behind = Math.min(behind + now - last, MAX_STEPS * STEP);
        last = now;
        screen.fit();
        // Screens that refresh about 60 times a second get exactly one step each time.
        while (behind > STEP * 0.75) {
            game.step();
            behind -= STEP;
        }
        game.draw();
        requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
}

try {
    const { images, fonts, sounds } = await openPack(await downloadPack(), sound.context);
    screen.images = images;
    screen.fonts = fonts;
    sound.sounds = sounds;
    screen.fit();
    const game = new Game(screen, sound, new Input(canvas));
    startFullscreen(() => game.pause());
    run(game);
    status.hidden = true;
} catch (error) {
    console.error(error);
    status.textContent = `The game could not start. ${error.message}`;
}
