// The menu and the other screens. The game itself is in play.js.

import { ask, dialogAction, dialogOpen } from './dialog.js';
import { CatToy } from './cattoy.js';
import { buttonSpace } from './whole-screen.js';
import { Play } from './play.js';
import { Settings } from './settings.js';
import { readScores, readVolumes } from './storage.js';

const FADE_STEPS = 15;

export const contains = (area, point) =>
    point.x >= area.x && point.x < area.x + area.width && point.y >= area.y && point.y < area.y + area.height;

export class Game {
    // The pointer's places, in the layout's coordinates.
    pointer = { x: 0, y: 0 };
    pointerDown = { x: 0, y: 0 };

    scores = readScores();
    volumes = readVolumes([100, 100, 100]); // master, sound, music

    loaded = false; // whether the other screens have their pictures

    #current;
    #next = null; // makes the screen to go to once this one has faded out
    #fade = 0;
    #hovering = false;
    #canvas = document.getElementById('game');

    constructor(screen, sound, input) {
        this.screen = screen;
        this.sound = sound;
        this.input = input;
        this.applyVolumes();
        this.#current = new Menu(this);
    }

    step() {
        const { input, screen } = this;
        input.readGamepad();
        this.pointer = screen.toLayout(input.x, input.y);
        this.pointerDown = screen.toLayout(input.downX, input.downY);
        this.#hovering = false;
        if (dialogOpen()) {
            for (const action of ['accept', 'back', 'up', 'down']) {
                if (input.hit(action)) {
                    dialogAction(action);
                }
            }
            this.#current.stepBehindDialog?.();
        } else if (this.#next && !this.loaded) {
            // The menu stays for the moment that this takes.
        } else if (this.#next) {
            this.#fade++;
            if (this.#fade === FADE_STEPS) {
                this.#current = this.#next();
                this.#next = null;
            }
        } else if (this.#fade > 0) {
            this.#fade--;
        } else {
            this.#current.step();
        }
        this.#canvas.style.cursor = this.#hovering ? 'pointer' : '';
        input.endStep();
    }

    draw() {
        this.screen.begin();
        this.#current.draw();
        if (this.#fade > 0) {
            this.screen.fade(this.#fade / FADE_STEPS);
        }
    }

    /** Gives the player time after the picture has changed. */
    pause() {
        this.#current.pause?.();
    }

    goTo(makeScreen) {
        this.#next = makeScreen;
    }

    goToMenu() {
        this.sound.play('click');
        this.goTo(() => new Menu(this));
    }

    ask(question) {
        return ask(question);
    }

    /** Whether the pointer is over the area, for which it turns into a hand. */
    over(area) {
        const over = contains(area, this.pointer);
        this.#hovering ||= over;
        return over;
    }

    clicked(area) {
        return this.over(area) && this.input.clicked;
    }

    applyVolumes() {
        const [master, effects, music] = this.volumes.map(volume => volume / 100);
        this.sound.setVolumes(master * effects, master * music);
    }

    /** The button at the top right that leaves a game, left of the full screen button. */
    get menuButton() {
        const GAP = 12;
        const { view, cssPixel } = this.screen;
        const space = Math.max(40, (buttonSpace() + GAP) * cssPixel);
        return { x: view.right - space - 160, y: view.top + 40, width: 160, height: 56 };
    }

    /** The one at the bottom right of the other screens. */
    get backButton() {
        return { x: this.screen.view.right - 200, y: this.screen.view.bottom - 96, width: 160, height: 56 };
    }

    drawButton(area, text) {
        this.screen.bar(area.x + area.width / 2, area.y, area.width, text, '#fff', 0.8);
    }
}

class Menu {
    #game;
    #selection = 0;
    #pulse = 0;
    #items;

    constructor(game) {
        this.#game = game;
        this.#items = [
            ['Play', () => new Play(game)],
            ['Cat Toy', () => new CatToy(game)],
            ['Highscores', () => new Highscores(game)],
            ['Settings', () => new Settings(game)],
        ];
        game.sound.startMusic();
    }

    step() {
        const { input, sound } = this.#game;
        let chosen = input.hit('accept') ? this.#selection : -1;
        for (let i = 0; i < this.#items.length; i++) {
            const row = { x: 680, y: this.#rowY(i) - this.#rowHeight / 2, width: 440, height: this.#rowHeight };
            if (!this.#game.over(row)) {
                continue;
            }
            if (input.clicked) {
                chosen = i;
            } else if (input.moved && this.#selection !== i) {
                sound.play('nav');
            }
            if (input.clicked || input.moved) {
                this.#selection = i;
            }
        }
        const move = input.hit('down') - input.hit('up');
        if (move !== 0) {
            this.#selection = (this.#selection + move + this.#items.length) % this.#items.length;
            sound.play('nav');
        }
        if (chosen >= 0) {
            sound.play('click');
            this.#game.goTo(this.#items[chosen][1]);
        }
        this.#pulse += 0.1;
    }

    draw() {
        const { screen } = this.#game;
        const pointer = screen.images.pointer;
        screen.scene(0.25, 0.5, () => screen.image('title', 0, 0));
        this.#items.forEach(([name], i) => screen.text('menu', name, 730, this.#rowY(i)));
        screen.image('pointer', 725 - pointer.width + Math.sin(this.#pulse), this.#rowY(this.#selection) - pointer.height / 2);
    }

    /** Fingers need more room. */
    get #rowHeight() {
        return this.#game.input.touch ? 64 : 40;
    }

    #rowY(index) {
        return 90 + index * this.#rowHeight;
    }
}

class Highscores {
    #game;

    constructor(game) {
        this.#game = game;
    }

    step() {
        if (this.#game.input.hit('back') || this.#game.clicked(this.#game.backButton)) {
            this.#game.goToMenu();
        }
    }

    draw() {
        const NAME_RIGHT = 540;
        const SCORE_CENTRE = 740;
        const MAX_NAME_WIDTH = 412;
        const SCALE = 0.75;

        const { screen, scores } = this.#game;
        screen.scene(0.5, 0, () => screen.image('highscores', 0, 0));
        screen.text('menu', 'NAME', NAME_RIGHT, 213, { align: 1 });
        screen.text('menu', 'SCORE', SCORE_CENTRE, 213, { align: 0.5 });
        scores.forEach(({ name, score }, i) => {
            const y = 255 + i * 42;
            const scale = Math.min(SCALE, MAX_NAME_WIDTH / screen.textWidth('menu', name));
            screen.text('menu', name, NAME_RIGHT, y, { align: 1, scale });
            screen.text('menu', String(score).padStart(5, '0'), SCORE_CENTRE, y, { align: 0.5, scale: SCALE });
        });
        this.#game.drawButton(this.#game.backButton, 'BACK');
    }
}
