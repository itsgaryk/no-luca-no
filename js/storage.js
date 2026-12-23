// High scores and settings, kept in the browser.

export const SCORE_COUNT = 10;

const NO_NAME = '........';

function read(name) {
    try {
        return JSON.parse(localStorage.getItem(`no-luca-no-${name}`));
    } catch {
        return null; // blocked or damaged
    }
}

function write(name, value) {
    try {
        localStorage.setItem(`no-luca-no-${name}`, JSON.stringify(value));
    } catch {
        // Blocked or full. The game goes on without saving.
    }
}

/** Always SCORE_COUNT entries, best first. */
export function readScores() {
    const saved = read('scores');
    const scores = (Array.isArray(saved) ? saved : [])
        .filter(entry => typeof entry?.name === 'string' && Number.isInteger(entry.score))
        .slice(0, SCORE_COUNT);
    while (scores.length < SCORE_COUNT) {
        scores.push({ name: NO_NAME, score: 0 });
    }
    return scores;
}

export function writeScores(scores) {
    write('scores', scores);
}

/** Volumes from 0 to 100. */
export function readVolumes(defaults) {
    const saved = read('volumes');
    return defaults.map((value, index) => Number.isInteger(saved?.[index]) ? Math.min(100, Math.max(0, saved[index])) : value);
}

export function writeVolumes(volumes) {
    write('volumes', volumes);
}
