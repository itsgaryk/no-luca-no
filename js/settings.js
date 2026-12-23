// The settings screen.

import { WIDTH } from './screen.js';
import { contains } from './game.js';
import { writeVolumes } from './storage.js';

const NAMES = ['Master Volume', 'Sound', 'Music']; // in the order of Game.volumes
const FULL = 100;

const TRACK_LEFT = 480;
const TRACK_WIDTH = 480;

const sliderY = index => 280 + index * 100;
const sliderArea = index => ({ x: 180, y: sliderY(index) - 45, width: 920, height: 90 });

export class Settings {
    #game;
    #selection = 0;
    #dragged = -1;
    #keySteps = 0;
    #changed = false;

    constructor(game) {
        this.#game = game;
    }

    step() {
        const { input } = this.#game;
        this.#drag();
        this.#useKeys();
        if (input.hit('back') || this.#game.clicked(this.#game.backButton)) {
            this.#save();
            this.#game.goToMenu();
        }
    }

    draw() {
        const LABEL_RIGHT = 440;
        const VALUE_LEFT = 1000;
        const TRACK_HEIGHT = 12;

        const { screen, volumes } = this.#game;
        screen.scene(0.5, 0.5, () => screen.image('faded', 0, 0));
        screen.bar(WIDTH / 2, 110, 466, 'SETTINGS', '#fff');
        NAMES.forEach((name, i) => {
            const y = sliderY(i);
            const filled = volumes[i] / FULL * TRACK_WIDTH;
            screen.text('menu', name, LABEL_RIGHT, y, { align: 1 });
            if (i === this.#selection) {
                const { pointer } = screen.images;
                screen.image('pointer', LABEL_RIGHT - screen.textWidth('menu', name) - pointer.width - 5, y - pointer.height / 2);
            }
            screen.rectangle(TRACK_LEFT, y - TRACK_HEIGHT / 2, TRACK_WIDTH, TRACK_HEIGHT, '#969ba5');
            screen.rectangle(TRACK_LEFT, y - TRACK_HEIGHT / 2, filled, TRACK_HEIGHT, '#0000aa');
            screen.centred('ball', TRACK_LEFT + filled, y, { scale: 0.45 });
            screen.text('menu', String(volumes[i]), VALUE_LEFT, y);
        });
        this.#game.drawButton(this.#game.backButton, 'BACK');
    }

    #drag() {
        const { input, pointer, pointerDown } = this.#game;
        NAMES.forEach((_, i) => {
            this.#game.over(sliderArea(i));
            // A click may be over before the button is ever seen held.
            if (this.#dragged < 0 && (input.down || input.clicked) && contains(sliderArea(i), pointerDown)) {
                this.#dragged = this.#selection = i;
            }
        });
        if (this.#dragged >= 0) {
            this.#set(this.#dragged, Math.round((pointer.x - TRACK_LEFT) / TRACK_WIDTH * FULL));
            if (!input.down) {
                this.#dragged = -1;
                this.#save();
            }
        }
    }

    /** Up and down choose a slider, left and right move it, again and again while held. */
    #useKeys() {
        const STEP = 5;
        const REPEAT_STEPS = 6;

        const { input, sound, volumes } = this.#game;
        const down = input.hit('down') - input.hit('up');
        if (down !== 0) {
            this.#selection = (this.#selection + down + NAMES.length) % NAMES.length;
            sound.play('nav');
        }
        const right = (input.held('right') || input.hit('right')) - (input.held('left') || input.hit('left'));
        if (right !== 0) {
            if (this.#keySteps++ % REPEAT_STEPS === 0) {
                this.#set(this.#selection, volumes[this.#selection] + right * STEP);
            }
        } else if (this.#keySteps > 0) {
            this.#keySteps = 0;
            this.#save();
        }
    }

    #set(index, value) {
        const volume = Math.min(FULL, Math.max(0, value));
        if (volume !== this.#game.volumes[index]) {
            this.#game.volumes[index] = volume;
            this.#changed = true;
            this.#game.applyVolumes();
        }
    }

    #save() {
        if (this.#changed) {
            this.#changed = false;
            writeVolumes(this.#game.volumes);
            this.#game.sound.play('click'); // lets the new volume be heard
        }
    }
}
