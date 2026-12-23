// Draws on a 1280x720 layout that is centred in a window of any shape.

export const WIDTH = 1280;
export const HEIGHT = 720;

const MAX_PIXEL_RATIO = 2;

export class Screen {
    images = {};
    fonts = {};

    /** The part of the layout's plane that the window shows. It always contains the whole layout. */
    view = { left: 0, top: 0, right: WIDTH, bottom: HEIGHT, width: WIDTH, height: HEIGHT };

    #canvas;
    #context;
    #box; // of the canvas on the page
    #scale = 1; // canvas pixels for one of the layout's
    #tinted = new Map();
    #bars = new Map();

    constructor(canvas) {
        this.#canvas = canvas;
        this.#context = canvas.getContext('2d', { alpha: false });
    }

    /** Takes the canvas's shape and size on the page. */
    fit() {
        // Unlike the bounding rectangle, these do not turn with the page.
        const { offsetLeft, offsetTop, clientWidth, clientHeight } = this.#canvas;
        this.#box = { left: offsetLeft, top: offsetTop, width: clientWidth, height: clientHeight };
        const ratio = Math.min(devicePixelRatio, MAX_PIXEL_RATIO);
        const width = Math.max(1, Math.round(this.#box.width * ratio));
        const height = Math.max(1, Math.round(this.#box.height * ratio));
        if (this.#canvas.width !== width || this.#canvas.height !== height) {
            this.#canvas.width = width;
            this.#canvas.height = height;
        }
        this.#scale = Math.min(width / WIDTH, height / HEIGHT);
        const viewWidth = width / this.#scale;
        const viewHeight = height / this.#scale;
        const left = (WIDTH - viewWidth) / 2;
        const top = (HEIGHT - viewHeight) / 2;
        this.view = { left, top, right: left + viewWidth, bottom: top + viewHeight, width: viewWidth, height: viewHeight };
        document.documentElement.style.setProperty('--unit', `${this.#box.width / viewWidth}px`);
    }

    /** One of the page's CSS pixels, in the layout's. */
    get cssPixel() {
        return this.view.width / this.#box.width;
    }

    /** From CSS pixels of the page to the layout. */
    toLayout(x, y) {
        return {
            x: this.view.left + (x - this.#box.left) / this.#box.width * this.view.width,
            y: this.view.top + (y - this.#box.top) / this.#box.height * this.view.height,
        };
    }

    begin() {
        this.#context.imageSmoothingQuality = 'high';
        this.#layoutCoordinates();
    }

    /**
     * Draws 1280x720 pictures so that they fill the view, and cuts off what does not fit.
     * The anchors say from where: 0 keeps the left or top edge, 1 the right or bottom one.
     */
    scene(anchorX, anchorY, draw) {
        const { width, height } = this.view;
        const cover = Math.max(width / WIDTH, height / HEIGHT);
        const scale = this.#scale * cover;
        this.#context.setTransform(scale, 0, 0, scale,
            (width - WIDTH * cover) * anchorX * this.#scale, (height - HEIGHT * cover) * anchorY * this.#scale);
        draw();
        this.#layoutCoordinates();
    }

    image(name, x, y) {
        this.#context.drawImage(this.images[name], x, y);
    }

    /** Draws a picture around its centre. */
    centred(name, x, y, { angle = 0, scale = 1 } = {}) {
        const image = this.images[name];
        this.#context.save();
        this.#context.translate(x, y);
        this.#context.rotate(angle);
        this.#context.scale(scale, scale);
        this.#context.drawImage(image, -image.width / 2, -image.height / 2);
        this.#context.restore();
    }

    /** Draws the left part of a picture, mirrored if asked. */
    leftPart(name, width, x, y, mirrored) {
        const image = this.images[name];
        this.#context.save();
        this.#context.translate(mirrored ? x + width : x, y);
        this.#context.scale(mirrored ? -1 : 1, 1);
        this.#context.drawImage(image, 0, 0, width, image.height, 0, 0, width, image.height);
        this.#context.restore();
    }

    rectangle(x, y, width, height, colour) {
        this.#context.fillStyle = colour;
        this.#context.fillRect(x, y, width, height);
    }

    /** Darkens everything. 1 is black. */
    fade(amount) {
        this.rectangle(this.view.left, this.view.top, this.view.width, this.view.height, `rgb(0 0 0 / ${amount})`);
    }

    textWidth(fontName, text) {
        const font = this.fonts[fontName];
        let x = 0;
        let width = 0;
        for (const glyph of glyphsOf(font, text)) {
            const [, , , , , , before, across, after] = glyph;
            x = x === 0 ? Math.max(before, 0) + across : x + font.spacing + before + across;
            width = Math.max(width, x + Math.max(after, 0));
            x += after;
        }
        return width;
    }

    /** align is 0 for text that starts at x, 0.5 for centred and 1 for text that ends there. y is the middle of the line. */
    text(fontName, text, x, y, { align = 0, scale = 1, colour = '#000' } = {}) {
        const font = this.fonts[fontName];
        const picture = this.#tint(fontName, colour);
        let at = 0;
        this.#context.save();
        this.#context.translate(x - this.textWidth(fontName, text) * align * scale, y);
        this.#context.scale(scale, scale);
        this.#context.translate(0, -font.line / 2);
        for (const [left, top, width, height, offsetX, offsetY, before, across, after] of glyphsOf(font, text)) {
            at = at === 0 ? Math.max(before, 0) : at + font.spacing + before;
            if (width > 0 && height > 0) {
                this.#context.drawImage(picture, left, top, width, height, at + offsetX, offsetY, width, height);
            }
            at += across + after;
        }
        this.#context.restore();
    }

    /** A grey bar with a text in it. */
    bar(centreX, top, width, text, colour, scale = 1) {
        const inner = Math.floor(width / scale / 2) * 2;
        const bar = this.#emptyBar(inner);
        this.#context.drawImage(bar, centreX - inner * scale / 2, top, inner * scale, bar.height * scale);
        const fit = Math.min(1, (inner - 40) / this.textWidth('bar', text));
        this.text('bar', text, centreX, top + (bar.height / 2 + 3) * scale, { align: 0.5, scale: fit * scale, colour });
    }

    #layoutCoordinates() {
        this.#context.setTransform(this.#scale, 0, 0, this.#scale, -this.view.left * this.#scale, -this.view.top * this.#scale);
    }

    /** The score bar's right half is empty. Mirrored, it also makes the left half. */
    #emptyBar(width) {
        if (!this.#bars.has(width)) {
            const score = this.images.score;
            const half = width / 2;
            const bar = new OffscreenCanvas(width, score.height);
            const context = bar.getContext('2d');
            const drawHalf = () => context.drawImage(score, score.width - half, 0, half, score.height, half, 0, half, score.height);
            drawHalf();
            context.translate(width, 0);
            context.scale(-1, 1);
            drawHalf();
            this.#bars.set(width, bar);
        }
        return this.#bars.get(width);
    }

    /** The font's picture with its white turned into the colour. */
    #tint(fontName, colour) {
        const key = `${fontName} ${colour}`;
        if (!this.#tinted.has(key)) {
            const { picture } = this.fonts[fontName];
            const tinted = new OffscreenCanvas(picture.width, picture.height);
            const context = tinted.getContext('2d');
            context.drawImage(picture, 0, 0);
            context.globalCompositeOperation = 'multiply';
            context.fillStyle = colour;
            context.fillRect(0, 0, tinted.width, tinted.height);
            context.globalCompositeOperation = 'destination-in';
            context.drawImage(picture, 0, 0);
            this.#tinted.set(key, tinted);
        }
        return this.#tinted.get(key);
    }
}

function glyphsOf(font, text) {
    return [...text].map(char => font.glyphs[char]).filter(Boolean);
}
