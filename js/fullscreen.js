// The full screen button. Not on iPhones, whose browsers have no full screen for pages.

const root = document.documentElement;
const button = document.getElementById('fullscreen');

const enter = root.requestFullscreen ?? root.webkitRequestFullscreen; // Safari before 16.4
const leave = document.exitFullscreen ?? document.webkitExitFullscreen;
const isFull = () => Boolean(document.fullscreenElement ?? document.webkitFullscreenElement);

async function toggle() {
    button.blur(); // so that Enter goes to the game again
    try {
        if (isFull()) {
            await leave.call(document);
            return;
        }
        await enter.call(root, { navigationUI: 'hide' });
        // Where the browser can: Escape goes to the game, and only holding it leaves full screen. Phones turn sideways.
        await Promise.allSettled([navigator.keyboard?.lock?.(['Escape']), screen.orientation?.lock?.('landscape')]);
    } catch {
        // Refused. The game goes on in the window.
    }
}

function update() {
    button.setAttribute('aria-label', isFull() ? 'Leave full screen' : 'Full screen');
    button.classList.toggle('full', isFull());
}

export function showFullscreenButton() {
    if (!enter || !(document.fullscreenEnabled ?? document.webkitFullscreenEnabled)) {
        return;
    }
    button.hidden = false;
    button.addEventListener('click', toggle);
    document.addEventListener('fullscreenchange', update);
    document.addEventListener('webkitfullscreenchange', update);
    update();
}

/** The width that the button takes at the right edge, in the layout's pixels. */
export const fullscreenButtonSpace = () => button.hidden ? 0 : 72;
