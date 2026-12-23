// The full screen button, as in Techno Kitten Adventure.
// On a phone held upright it also turns the game to landscape: with the browser's own lock, or else by turning the page.
// An iPhone has neither that lock nor full screen for pages, so there the button only turns the page.
// This file is not called fullscreen.js because uBlock Origin blocks every file of that name on github.io.

const ESCAPE_PAUSE = 300; // milliseconds

const root = document.documentElement;
const button = document.getElementById('fullscreen');
const upright = matchMedia('(orientation: portrait)');
const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600;

let turning = false; // turn the page for as long as the phone is upright
let changedAt = -Infinity;
let onChange = () => {};

export const isTurned = () => root.classList.contains('turned');

/** A place on the page, which is not that in the window while the page is turned. */
export function pagePlace(event) {
    return isTurned() ? { x: event.clientY, y: innerWidth - event.clientX } : { x: event.clientX, y: event.clientY };
}

/** Escape leaves full screen, and should not leave the game with the same press. */
export const escapeIsTaken = () => Boolean(document.fullscreenElement) || performance.now() - changedAt < ESCAPE_PAUSE;

/** The page's width from the button's left edge on, in CSS pixels. */
export const buttonSpace = () => button.hidden ? 0 : document.body.clientWidth - button.offsetLeft;

/** Calls changed whenever the game goes in or out of full screen. */
export function startFullscreen(changed) {
    onChange = changed;
    button.addEventListener('click', () => {
        button.blur(); // or Enter would press it again
        if (document.fullscreenElement) {
            document.exitFullscreen(); // this ends the lock too
        } else if (isTurned()) {
            turning = false;
            update();
            onChange();
        } else {
            enter();
        }
    });
    document.addEventListener('fullscreenchange', () => {
        changedAt = performance.now();
        if (!document.fullscreenElement) {
            turning = false;
        }
        update();
        onChange();
    });
    upright.addEventListener('change', update);
    update();
}

async function enter() {
    const turn = phone && upright.matches;
    try {
        await root.requestFullscreen();
        if (turn) {
            await screen.orientation.lock('landscape');
        }
    } catch {
        // No full screen or no lock
        turning = turn;
        update();
        onChange();
    }
}

function update() {
    const turned = turning && upright.matches;
    const full = turned || Boolean(document.fullscreenElement);
    root.classList.toggle('turned', turned);
    root.classList.toggle('full', full);
    button.title = button.ariaLabel = full ? 'Leave full screen' : 'Full screen';
    button.hidden = !document.fullscreenEnabled && !(phone && upright.matches);
}
