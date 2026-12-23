// Cat Toy: the ball follows the pointer and rings while it is held down. A cat looks in when the ball is near its side.

import { contains } from './game.js';
import { HEIGHT, WIDTH } from './screen.js';

const CAT_WIDTH = 747; // the rest of its picture stays off the screen

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

export class CatToy {
    #game;
    #ball = { x: WIDTH / 2, y: HEIGHT / 2 };
    #shake = { x: 0, y: 0 };
    #ringing = false;
    #pulse = 0;
    #leftCat = 0; // how far each cat looks in, from 0 to 1
    #rightCat = 0;

    constructor(game) {
        this.#game = game;
        game.sound.stopMusic();
    }

    step() {
        const MARGIN = 72;
        const BALL_FOLLOW = 4;
        const SHAKE = 25;

        const { input, menuButton, pointer, pointerDown, screen: { view }, sound } = this.#game;
        if (input.hit('back') || this.#game.clicked(menuButton)) {
            this.#game.goToMenu();
        }
        if (input.seen) {
            this.#ball.x += (clamp(pointer.x, view.left + MARGIN, view.right - MARGIN) - this.#ball.x) / BALL_FOLLOW;
            this.#ball.y += (clamp(pointer.y, view.top + MARGIN, view.bottom - MARGIN) - this.#ball.y) / BALL_FOLLOW;
        }
        const ringing = input.down && !contains(menuButton, pointerDown);
        if (ringing && !this.#ringing) {
            sound.play('bell');
        }
        this.#ringing = ringing;
        this.#pulse++;
        this.#shake = ringing
            ? { x: Math.sin(this.#pulse) * SHAKE, y: Math.cos(this.#pulse * 1.3) * SHAKE }
            : { x: 0, y: 0 };
        this.#leftCat = peek(this.#leftCat, this.#ball.x - view.left);
        this.#rightCat = peek(this.#rightCat, view.right - this.#ball.x);
    }

    draw() {
        const { screen, menuButton } = this.#game;
        const { view } = screen;
        const top = view.bottom - HEIGHT;
        screen.scene(0.5, 0.5, () => screen.image('faded', 0, 0));
        screen.leftPart('cat', CAT_WIDTH, view.left - CAT_WIDTH * (1 - this.#leftCat), top, true);
        screen.leftPart('cat', CAT_WIDTH, view.right - CAT_WIDTH * this.#rightCat, top, false);
        screen.centred('ball', this.#ball.x + this.#shake.x, this.#ball.y + this.#shake.y);
        this.#game.drawButton(menuButton, 'MENU');
    }
}

function peek(cat, distance) {
    const NEAR = 150;
    const FAR = 560;
    const FOLLOW = 12;
    return cat + (clamp((FAR - distance) / (FAR - NEAR), 0, 1) - cat) / FOLLOW;
}
