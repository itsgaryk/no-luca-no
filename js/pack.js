// The game's art and sound, in one file made by tools/pack.py.

const MAGIC = 'NLNPACK1';
const PACK_URL = 'game.pack';

export async function downloadPack() {
    const response = await fetch(PACK_URL);
    if (!response.ok) {
        throw new Error(`The game could not be downloaded (${response.status}).`);
    }
    return response.arrayBuffer();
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
        throw new Error('The game file is damaged.');
    }
    const size = new DataView(bytes).getUint32(MAGIC.length, true);
    const start = MAGIC.length + 4 + size;
    return { header: JSON.parse(text(MAGIC.length + 4, size)), start };
}
