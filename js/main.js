import { Sound } from './audio.js';
import { showFullscreenButton } from './fullscreen.js';
import { Game } from './game.js';
import { Input } from './input.js';
import { findPack, keepPack, openPack } from './pack.js';
import { Screen } from './screen.js';

const STEP = 1000 / 60; // the original runs at 60 steps a second
const MAX_STEPS = 5; // after a stall, the game goes on instead of catching up

const byId = id => document.getElementById(id);

const canvas = byId('game');
const screen = new Screen(canvas);
const sound = new Sound();

function showError(error) {
    console.error(error);
    byId('start').hidden = false;
    byId('status').textContent = error.message;
}

function choosePack() {
    byId('status').textContent = '';
    byId('choose').hidden = false;
    return new Promise(resolve => {
        const open = async file => {
            try {
                resolve(await keepPack(file));
                byId('choose').hidden = true;
            } catch (error) {
                byId('status').textContent = error.message;
            }
        };
        byId('file').onchange = event => event.target.files[0] && open(event.target.files[0]);
        window.addEventListener('dragover', event => event.preventDefault());
        window.addEventListener('drop', event => {
            event.preventDefault();
            if (event.dataTransfer.files[0]) {
                open(event.dataTransfer.files[0]);
            }
        });
    });
}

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
    const pack = await findPack() ?? await choosePack();
    byId('status').textContent = 'Loading';
    const { images, fonts, sounds } = await openPack(pack, sound.context);
    screen.images = images;
    screen.fonts = fonts;
    sound.sounds = sounds;
    screen.fit();
    showFullscreenButton();
    run(new Game(screen, sound, new Input(canvas)));
    byId('start').hidden = true;
} catch (error) {
    showError(error);
}
