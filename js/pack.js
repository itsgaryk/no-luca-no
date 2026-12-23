// The game's art and sound, in one file made by tools/pack.py.

const MAGIC = 'NLNPACK1';
const PACK_URL = 'game.pack';

/** The pack beside the page or the one the player chose before, or null. */
export async function findPack() {
    const kept = await store('readonly', files => files.get(PACK_URL)).catch(() => null);
    if (kept) {
        return kept;
    }
    const response = await fetch(PACK_URL).catch(() => null);
    return response?.ok ? response.arrayBuffer() : null;
}

/** Checks a file that the player chose, and keeps it for the next visits. */
export async function keepPack(file) {
    const bytes = await file.arrayBuffer();
    readHeader(bytes);
    // Private windows may refuse to store it. The game still runs.
    await store('readwrite', files => files.put(bytes, PACK_URL)).catch(() => {});
    return bytes;
}

export async function openPack(bytes, audioContext) {
    const { header, start } = readHeader(bytes);
    const blob = ([at, size], type) => new Blob([new Uint8Array(bytes, start + at, size)], { type });
    const picture = place => createImageBitmap(blob(place, 'image/webp'));
    const inEach = async (items, load) =>
        Object.fromEntries(await Promise.all(Object.entries(items).map(async ([name, item]) => [name, await load(item)])));

    const [images, fonts, sounds] = await Promise.all([
        inEach(header.images, picture),
        inEach(header.fonts, async font => ({ ...font, picture: await picture(font.image) })),
        inEach(header.sounds, async ([at, size, seconds]) => ({
            seconds,
            buffer: await audioContext.decodeAudioData(bytes.slice(start + at, start + at + size)),
        })),
    ]);
    return { images, fonts, sounds };
}

function readHeader(bytes) {
    const text = (at, size) => new TextDecoder().decode(new Uint8Array(bytes, at, size));
    if (bytes.byteLength < 12 || text(0, MAGIC.length) !== MAGIC) {
        throw new Error('That is not a No Luca No game file.');
    }
    const size = new DataView(bytes).getUint32(MAGIC.length, true);
    const start = MAGIC.length + 4 + size;
    return { header: JSON.parse(text(MAGIC.length + 4, size)), start };
}

function store(mode, action) {
    return new Promise((resolve, reject) => {
        const opening = indexedDB.open('no-luca-no', 1);
        opening.onupgradeneeded = () => opening.result.createObjectStore('files');
        opening.onerror = () => reject(opening.error);
        opening.onsuccess = () => {
            const transaction = opening.result.transaction('files', mode);
            const request = action(transaction.objectStore('files'));
            transaction.oncomplete = () => {
                opening.result.close();
                resolve(request.result);
            };
            transaction.onerror = transaction.onabort = () => reject(transaction.error);
        };
    });
}
