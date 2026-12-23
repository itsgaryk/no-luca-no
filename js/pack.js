// The game's art and sound, in files made by tools/pack.py.

const MAGIC = 'NLNPACK1';

/** The pictures and fonts, ready to draw, and the sounds, still to be decoded. */
export async function openPack(response) {
    const answer = await response;
    if (!answer.ok) {
        throw new Error(`Part of it could not be downloaded (${answer.status}).`);
    }
    const bytes = await answer.arrayBuffer();
    const { header, start } = readHeader(bytes);
    const blob = ([at, size], type) => new Blob([new Uint8Array(bytes, start + at, size)], { type });
    const picture = place => createImageBitmap(blob(place, 'image/webp'));
    const inEach = async (items, load) =>
        Object.fromEntries(await Promise.all(Object.entries(items).map(async ([name, item]) => [name, await load(item)])));

    const [images, fonts] = await Promise.all([
        inEach(header.images, picture),
        inEach(header.fonts, async font => ({ ...font, picture: await picture(font.image) })),
    ]);
    const sounds = Object.fromEntries(Object.entries(header.sounds).map(([name, [at, size, seconds]]) =>
        [name, { data: bytes.slice(start + at, start + at + size), seconds }]));
    return { images, fonts, sounds };
}

function readHeader(bytes) {
    const text = (at, size) => new TextDecoder().decode(new Uint8Array(bytes, at, size));
    if (bytes.byteLength < 12 || text(0, MAGIC.length) !== MAGIC) {
        throw new Error('Part of it is damaged.');
    }
    const size = new DataView(bytes).getUint32(MAGIC.length, true);
    const start = MAGIC.length + 4 + size;
    return { header: JSON.parse(text(MAGIC.length + 4, size)), start };
}
