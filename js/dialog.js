// The boxes that ask the player something.

const byId = id => document.getElementById(id);

const box = byId('dialog');
const input = byId('dialog-input');

export const dialogOpen = () => box.open;

/**
 * Shows a box and resolves to the number of the chosen button, or null after Escape.
 * With an input text it resolves to the text entered instead.
 */
export function ask({ title, text, buttons, value = null }) {
    byId('dialog-title').textContent = title;
    byId('dialog-text').textContent = text;
    byId('dialog-buttons').replaceChildren(...buttons.map((label, index) => {
        const button = document.createElement('button');
        button.value = index;
        button.textContent = label;
        return button;
    }));
    input.hidden = value === null;
    input.value = value ?? '';
    box.returnValue = '';
    box.showModal();
    if (value === null) {
        moveFocus(0);
    } else {
        input.focus();
        input.select();
    }
    return new Promise(resolve => {
        box.onclose = () => resolve(box.returnValue === '' ? null : value === null ? Number(box.returnValue) : input.value);
    });
}

/** Lets a gamepad answer. */
export function dialogAction(action) {
    if (action === 'accept') {
        const focused = document.activeElement;
        (focused?.closest('#dialog-buttons button') ?? box.querySelector('button')).click();
    } else if (action === 'back') {
        box.close('');
    } else {
        moveFocus(action === 'down' ? 1 : -1);
    }
}

function moveFocus(by) {
    const buttons = [...box.querySelectorAll('button')];
    const at = buttons.indexOf(document.activeElement);
    buttons[at < 0 ? 0 : (at + by + buttons.length) % buttons.length].focus();
}

box.addEventListener('keydown', event => {
    // Enter held since the last box must not answer this one.
    if (event.key === 'Enter' && event.repeat) {
        event.preventDefault();
    }
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        event.preventDefault();
        moveFocus(event.key === 'ArrowDown' ? 1 : -1);
    }
});
