// The game: push Luca away before he reaches the bowl, but not before he has come out.
// The numbers and the order of things are the original's.

import { contains } from './game.js';
import { HEIGHT, WIDTH } from './screen.js';
import { SCORE_COUNT, writeScores } from './storage.js';

const CAT_START = 1280; // just off the right side
const CAT_WIDTH = 747;
const CAT_AT_BOWL = CAT_START - CAT_WIDTH;

const ARM_REST = { x: 800, y: 800 };
const TOUCH_DISTANCE = 50;

const LAST_NO = 28; // 29 voice lines, "no0" to "no28"

const FLASH_PERIOD = 30;
const FLASH_VISIBLE = 15;

const MAX_NAME_LENGTH = 15;

const randomInteger = (low, high) => low + Math.floor(Math.random() * (high - low + 1));
const randomBetween = (low, high) => low + Math.random() * (high - low);

export class Play {
    #game;

    // The cat
    #catX = CAT_START;
    #catSpeed = 3;
    #slowest = 5;
    #fastest = 15;
    #wait = 150; // steps before he comes out
    #coming = false;
    #licking = false;
    #tongue = 0;
    #tongueIn = false; // on its way back

    // The arm
    #arm = { ...ARM_REST };
    #target = { ...ARM_REST };
    #shoving = false;
    #armReturning = false; // the cat is out
    #armSpent = false; // the push must end before the next one
    #shoveSounded = false;
    #touchedAt = null; // where the cat was when this push first touched him. The score depends on it
    #no = 0; // number of the last voice line
    #noRandom = false;
    #swipePush = false; // a swipe is over in an instant, but its push goes on until the cat is out

    #score = 0;
    #scoreTarget = 0;
    #scoreAdded = 0;
    #scoreStep = 1;
    #scoreTick = 0;

    #flash = 0;
    #paused = false;
    #lost = false;
    #lostSteps = 0;
    #asking = false;

    constructor(game) {
        this.#game = game;
        // A new try comes straight from a lost one, which may have stopped the music.
        game.sound.resumeMusic();
    }

    step() {
        const { input, sound } = this.#game;
        if (input.hit('back') || this.#game.clicked(this.#game.menuButton)) {
            this.#game.goToMenu();
            return;
        }
        if (this.#paused ? input.clicked || input.hit('accept') || input.hit('pause') : input.hit('pause')) {
            this.#setPaused(!this.#paused);
            sound.play('click');
        }
        this.#flash = (this.#flash + 1) % FLASH_PERIOD;
        if (this.#paused) {
            return;
        }
        if (this.#lost) {
            this.#stepLost();
        } else {
            this.#stepArm(this.#pushing());
        }
        this.#stepCat();
        this.#countScore();
    }

    pause() {
        if (!this.#lost) {
            this.#setPaused(true);
        }
    }

    #setPaused(paused) {
        this.#paused = paused;
        if (paused) {
            this.#game.sound.pauseMusic();
        } else {
            this.#game.sound.resumeMusic();
        }
    }

    /** He goes on eating. */
    stepBehindDialog() {
        if (this.#licking) {
            this.#stepTongue();
        }
    }

    #pushing() {
        const { input, menuButton, pointerDown } = this.#game;
        if (input.swiped && !contains(menuButton, pointerDown) && !this.#armReturning && !this.#armSpent) {
            this.#swipePush = true;
        }
        if (this.#armReturning) {
            this.#swipePush = false;
        }
        return this.#swipePush || input.stickRight;
    }

    #stepArm(pushing) {
        const EASING = 5;

        if (!pushing) {
            this.#armSpent = false;
        }
        if (pushing && !this.#armReturning && !this.#armSpent) {
            this.#shove();
        } else {
            this.#rest();
        }
        this.#arm.x += (this.#target.x - this.#arm.x) / EASING;
        this.#arm.y += (this.#target.y - this.#arm.y) / EASING;
    }

    #shove() {
        const SHOVE_SPEED = 25;

        const { sound } = this.#game;
        if (!this.#shoveSounded) {
            this.#shoveSounded = true;
            sound.play('shove');
        }
        if (!this.#coming) {
            // Too soon
            this.#lost = true;
            sound.stopMusic();
            sound.play('lose');
        }
        this.#shoving = true;
        this.#target = { x: this.#catX + 360, y: 500 };
        if (this.#armDistance() >= TOUCH_DISTANCE) {
            // The hand is still on its way, so the cat keeps coming. He cannot lick during a push.
            if (this.#coming && this.#catX > CAT_AT_BOWL) {
                this.#catX -= this.#catSpeed;
            }
        } else if (this.#catX < CAT_START) {
            if (this.#touchedAt === null) {
                this.#sayNo();
            }
            this.#catX += SHOVE_SPEED;
            this.#arm.x += SHOVE_SPEED;
            this.#target.x += SHOVE_SPEED;
            this.#touchedAt ??= Math.trunc(this.#catX);
        } else {
            this.#catIsOut();
        }
    }

    #catIsOut() {
        const SHORTEST_WAIT = 60;
        const LONGEST_WAIT = 300;
        const SPEED_GROWTH = 0.5;

        this.#catX = CAT_START;
        this.#coming = false;
        this.#wait = randomInteger(SHORTEST_WAIT, LONGEST_WAIT);
        this.#catSpeed = randomBetween(this.#slowest, this.#fastest);
        this.#slowest += SPEED_GROWTH;
        this.#fastest += SPEED_GROWTH;
        this.#armReturning = true;
        // The score is how far the cat still was from the bowl when the hand first touched him.
        this.#scoreAdded = CAT_WIDTH - (CAT_START - (this.#touchedAt ?? CAT_START));
        this.#scoreTarget = this.#score + this.#scoreAdded;
        this.#touchedAt = null;
    }

    #rest() {
        this.#target = { ...ARM_REST };
        this.#shoving = false;
        if (this.#armReturning && this.#armDistance() < TOUCH_DISTANCE) {
            this.#armReturning = false;
            this.#armSpent = true;
            this.#shoveSounded = false;
        }
        if (this.#coming && this.#catX > CAT_AT_BOWL) {
            this.#catX -= this.#catSpeed;
            if (this.#catX <= CAT_AT_BOWL) {
                this.#lost = true;
                this.#licking = true;
                this.#game.sound.play('final');
            }
        }
    }

    #armDistance() {
        return Math.hypot(this.#arm.x - this.#target.x, this.#arm.y - this.#target.y);
    }

    /** Lines 1 to 28 in order, then any of the 29. */
    #sayNo() {
        if (!this.#noRandom) {
            this.#no++;
            this.#noRandom = this.#no > LAST_NO;
        }
        if (this.#noRandom) {
            this.#no = randomInteger(0, LAST_NO);
        }
        this.#game.sound.play(`no${this.#no}`);
    }

    #stepCat() {
        if (!this.#coming) {
            this.#wait--;
            this.#coming = this.#wait <= 0;
        }
        if (this.#licking) {
            this.#stepTongue();
        }
    }

    #stepTongue() {
        const LENGTH = 60;
        const OUT_SPEED = 6;
        const IN_SPEED = 12;

        if (this.#tongueIn) {
            this.#tongue -= IN_SPEED;
            this.#tongueIn = this.#tongue > 0;
        } else {
            this.#tongue += OUT_SPEED;
            this.#tongueIn = this.#tongue >= LENGTH;
        }
    }

    /** Counts the shown score up to the real one, faster with every step. */
    #countScore() {
        const TICK_STEPS = 5;

        if (this.#score >= this.#scoreTarget) {
            return;
        }
        this.#score += Math.trunc(this.#scoreStep);
        this.#scoreStep += 0.25;
        if (this.#score > this.#scoreTarget) {
            this.#score = this.#scoreTarget;
            this.#scoreStep = 1;
        }
        this.#scoreTick++;
        if (this.#scoreTick >= TICK_STEPS) {
            this.#scoreTick = 0;
            this.#game.sound.play('score');
        }
    }

    #stepLost() {
        const LOOK_STEPS = 45; // time to see what happened

        this.#lostSteps++;
        if (this.#lostSteps > LOOK_STEPS && !this.#asking) {
            this.#asking = true;
            this.#finish();
        }
    }

    /** Asks for a name if the score earns one, then offers another try. */
    async #finish() {
        const { scores, sound } = this.#game;
        sound.pauseMusic();
        if (this.#score > scores[SCORE_COUNT - 1].score) {
            const name = await this.#game.ask({ title: 'NEW HIGHSCORE!', text: 'Enter Name', buttons: ['OK'], value: 'Player' });
            scores[SCORE_COUNT - 1] = { name: this.#printable(name) || 'Player', score: this.#score };
            scores.sort((a, b) => b.score - a.score);
            writeScores(scores);
        }
        const answer = await this.#game.ask({
            title: this.#licking ? 'You lose.' : 'Too soon! You lose.',
            text: 'Try again?',
            buttons: ['Yes', 'No'],
        });
        const YES = 0;
        if (answer === YES) {
            sound.play('click');
            this.#game.goTo(() => new Play(this.#game));
        } else {
            this.#game.goToMenu();
        }
    }

    /** The original's font has no accents or other scripts. */
    #printable(name) {
        return (name ?? '').normalize('NFD').replace(/[^ -~]/g, '').replace(/ +/g, ' ').trim().slice(0, MAX_NAME_LENGTH);
    }

    draw() {
        const TONGUE_ANGLE = 192 * Math.PI / 180;

        const { screen } = this.#game;
        screen.scene(0.6, 0.4, () => {
            screen.image('background', 0, 0);
            // The tongue goes between the background and the bowl.
            if (this.#licking) {
                screen.centred('tongue', this.#catX + 95 + Math.sin(TONGUE_ANGLE) * this.#tongue,
                    290 - Math.cos(TONGUE_ANGLE) * this.#tongue, { angle: TONGUE_ANGLE });
            }
            screen.image('bowl', 0, 0);
            screen.image('cat', this.#catX, 0);
            screen.centred(this.#shoving ? 'handOpen' : 'handClosed', this.#arm.x, this.#arm.y);
        });
        this.#drawHud();
    }

    #drawHud() {
        const MARGIN = 40;
        const BAR_WIDTH = 466;

        const { screen, input, menuButton } = this.#game;
        const left = screen.view.left + MARGIN;
        const top = screen.view.top + MARGIN;
        const centre = left + BAR_WIDTH / 2;
        const promptTop = screen.view.bottom - MARGIN - screen.images.wait.height;
        const textY = top + 5 + screen.fonts.bar.line / 2;

        screen.image('score', left, top);
        screen.text('bar', String(this.#score), left + 205, textY, { colour: '#fff' });
        if (this.#score < this.#scoreTarget) {
            screen.text('bar', `+${this.#scoreAdded}`, left + 430, textY, { colour: 'yellowgreen' });
        }
        this.#game.drawButton(menuButton, 'MENU');
        if (this.#paused) {
            screen.bar(WIDTH / 2, HEIGHT / 2 - 35, BAR_WIDTH, input.touch ? 'TAP TO PLAY' : 'CLICK TO PLAY', '#fff');
        }
        if (this.#lost || this.#paused) {
            return;
        }
        if ((input.swipeDone || input.stickRight) && !this.#shoving) {
            if (this.#flash < FLASH_VISIBLE) {
                screen.bar(centre, promptTop, BAR_WIDTH, 'LET GO', '#ffff80');
            }
        } else if (!this.#coming) {
            screen.image('wait', left, promptTop);
        } else {
            const { arrow } = screen.images;
            screen.image('arrow', centre - arrow.width / 2, promptTop - arrow.height - 15);
            screen.bar(centre, promptTop, BAR_WIDTH, input.touch ? 'SWIPE RIGHT' : 'HOLD + DRAG RIGHT', '#80ff80');
        }
    }
}
