// Mouse, touch, keys and gamepad, read once for each step of the game.

import { escapeIsTaken, pagePlace } from './whole-screen.js';

const SWIPE_LENGTH = 30; // CSS pixels

const KEYS = { Enter: 'accept', Escape: 'back', ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };

const PAD_BUTTONS = { 0: 'accept', 1: 'back', 8: 'back', 9: 'pause', 12: 'up', 13: 'down', 14: 'left', 15: 'right' };
const STICK_DEAD_ZONE = 0.25;

export class Input {
    // The pointer, in CSS pixels of the page.
    x = 0;
    y = 0;
    downX = 0;
    downY = 0;
    touch = matchMedia('(pointer: coarse)').matches;
    seen = false; // the pointer has been on the page
    down = false;

    // What happened since the last step.
    moved = false;
    clicked = false;
    swiped = false;

    swipeDone = false; // still held down after a swipe: it takes a new press to swipe again
    stickRight = false;

    #canvas;
    #pointer = null;
    #dragged = false;
    #leftX = 0; // the furthest left this press has been, from where a swipe is measured
    #leftY = 0;
    #keys = new Set();
    #padButtons = new Set();
    #hits = new Set();

    constructor(canvas) {
        this.#canvas = canvas;
        canvas.addEventListener('pointerdown', event => this.#press(event));
        canvas.addEventListener('pointermove', event => {
            if (this.#pointer === null || event.pointerId === this.#pointer) {
                this.#follow(event);
            }
        });
        canvas.addEventListener('pointerup', event => {
            if (event.pointerId === this.#pointer && event.button === 0) {
                this.#follow(event);
                this.clicked = !this.#dragged;
                this.#release();
            }
        });
        for (const type of ['pointercancel', 'lostpointercapture']) {
            canvas.addEventListener(type, event => event.pointerId === this.#pointer && this.#release());
        }
        canvas.addEventListener('contextmenu', event => event.preventDefault());
        // Or the browser takes a quick swipe for a scroll, and ignores a tap on a button just after it.
        canvas.addEventListener('touchmove', event => event.preventDefault(), { passive: false });

        window.addEventListener('keydown', event => {
            const action = KEYS[event.key];
            // A dialog handles its own keys.
            if (!action || document.querySelector('dialog[open]') || (event.key === 'Escape' && escapeIsTaken())) {
                return;
            }
            event.preventDefault();
            if (!event.repeat) {
                this.#hits.add(action);
                this.#keys.add(action);
            }
        });
        window.addEventListener('keyup', event => this.#keys.delete(KEYS[event.key]));
        window.addEventListener('blur', () => this.#keys.clear());
    }

    /** True in the step in which the key or button went down. */
    hit(action) {
        return this.#hits.has(action);
    }

    held(action) {
        return this.#keys.has(action) || this.#padButtons.has(action);
    }

    readGamepad() {
        const buttons = new Set();
        this.stickRight = false;
        for (const pad of navigator.getGamepads?.() ?? []) {
            if (!pad) {
                continue;
            }
            for (const [index, action] of Object.entries(PAD_BUTTONS)) {
                if (pad.buttons[index]?.pressed) {
                    buttons.add(action);
                }
            }
            this.stickRight ||= pad.axes[2] > STICK_DEAD_ZONE;
        }
        for (const action of buttons) {
            if (!this.#padButtons.has(action)) {
                this.#hits.add(action);
            }
        }
        this.#padButtons = buttons;
    }

    endStep() {
        this.moved = this.clicked = this.swiped = false;
        this.#hits.clear();
    }

    #press(event) {
        if (event.button !== 0 || this.#pointer !== null) {
            return;
        }
        this.#canvas.setPointerCapture(event.pointerId);
        this.#pointer = event.pointerId;
        this.down = true;
        const { x, y } = pagePlace(event);
        this.downX = this.#leftX = x;
        this.downY = this.#leftY = y;
        this.#dragged = false;
        this.swipeDone = false;
        this.#follow(event);
    }

    #release() {
        this.#pointer = null;
        this.down = false;
        this.swipeDone = false;
    }

    #follow(event) {
        ({ x: this.x, y: this.y } = pagePlace(event));
        this.touch = event.pointerType !== 'mouse';
        this.seen = true;
        this.moved = true;
        if (event.pointerId !== this.#pointer) {
            return;
        }
        if (this.x < this.#leftX) {
            this.#leftX = this.x;
            this.#leftY = this.y;
        }
        const right = this.x - this.#leftX;
        if (!this.swipeDone && right > SWIPE_LENGTH && right > Math.abs(this.y - this.#leftY)) {
            this.swiped = true;
            this.swipeDone = true;
        }
        // A finger that has moved this far was not meant to tap. A mouse button counts as a click wherever it is let go.
        this.#dragged ||= this.touch && Math.hypot(this.x - this.downX, this.y - this.downY) > SWIPE_LENGTH;
    }
}
