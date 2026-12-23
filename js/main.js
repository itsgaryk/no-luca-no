import { Sound } from './audio.js';
import { startFullscreen } from './whole-screen.js';
import { Game } from './game.js';
import { Input } from './input.js';
import { openPack } from './pack.js';
import { Screen } from './screen.js';

/* global menuResponse, packs, showProblem -- from index.html */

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

/** The menu's own pack comes first, so that there is a menu at once. The rest loads behind it. */
async function start() {
    const art = async pack => {
        const { images, fonts } = await openPack(pack);
        Object.assign(screen.images, images);
        Object.assign(screen.fonts, fonts);
    };
    await art(menuResponse);
    screen.fit();
    const game = new Game(screen, sound, new Input(canvas));
    startFullscreen(() => game.pause());
    run(game);

    openPack(fetch(packs.sounds)).then(({ sounds }) => sound.load(sounds)).catch(error => console.warn('No sound:', error));
    await art(fetch(packs.art));
    game.loaded = true;
    document.documentElement.classList.add('loaded');
    status.hidden = true;
}

start().catch(error => {
    console.error(error);
    showProblem(`The game could not start. ${error.message}`);
});
