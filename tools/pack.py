#!/usr/bin/env python3
"""Packs the game's art and sound into the three small files that the page loads.

Usage: tools/pack.py <assets folder> <output folder>

menu.pack has what the main menu needs and loads first, art.pack the other pictures, and sounds.pack the sounds.

The assets folder is what the importer of the decompilation project makes from the original game: Content/*.xnb and
Content/Audio/*.wav. Needs Pillow and ffmpeg with libmp3lame.

A pack is "NLNPACK1", the length of the header as a little-endian uint32, the header as JSON, and the files.
"""
import io
import json
import struct
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageChops

MAGIC = b"NLNPACK1"
IMAGE_QUALITY = 86
SOUND_BITRATE = "48k"

# Name in the pack, and in Content/.
IMAGES = {
    "title": "title",
    "background": "background",
    "bowl": "background2",
    "faded": "faded",
    "highscores": "highscores",
    "cat": "cat_full",
    "tongue": "tung",
    "handOpen": "hand_open",
    "handClosed": "hand_close",
    "ball": "ball",
    "pointer": "menu_pointer",
    "score": "score",
    "wait": "wait",
    "arrow": "arrow",
}
FONTS = {"menu": "Font", "bar": "Font2"}
MENU_IMAGES = {"title", "pointer"}
MENU_FONTS = {"menu"}
UNUSED_SOUNDS = {"silverdollar"}


class Xnb:
    """Reads the uncompressed Windows XNB files that the importer writes."""

    def __init__(self, path):
        self.data = path.read_bytes()
        self.at = 10
        if self.data[:4] != b"XNBw" or self.data[5] & 0xC0:
            raise ValueError(f"{path} is not an uncompressed Windows XNB file")
        for _ in range(self.packed_int()):
            name_length = self.packed_int()
            self.at += name_length + 4  # the reader's name and version
        self.packed_int()  # shared resources
        self.packed_int()  # type of the main object

    def packed_int(self):
        value = shift = 0
        while True:
            byte = self.data[self.at]
            self.at += 1
            value |= (byte & 0x7F) << shift
            shift += 7
            if byte < 0x80:
                return value

    def read(self, layout):
        values = struct.unpack_from("<" + layout, self.data, self.at)
        self.at += struct.calcsize("<" + layout)
        return values if len(values) > 1 else values[0]

    def list_of(self, read_item):
        self.packed_int()  # type of the list
        return [read_item() for _ in range(self.read("i"))]

    def char(self):
        first = self.data[self.at]
        size = 1 if first < 0x80 else 2 if first < 0xE0 else 3
        self.at += size
        return self.data[self.at - size:self.at].decode("utf-8")

    def texture(self):
        surface, width, height, levels = self.read("4i")
        size = self.read("i")
        pixels = self.data[self.at:self.at + size]
        self.at += size
        for _ in range(levels - 1):
            self.at += self.read("i")
        if surface == 0:
            image = Image.frombytes("RGBA", (width, height), pixels)
        elif surface == 4:
            image = Image.frombytes("RGBA", (width, height), pixels, "bcn", 1)
        elif surface == 5:
            image = Image.frombytes("RGBA", (width, height), pixels, "bcn", 2)
        elif surface == 6:
            image = Image.frombytes("RGBA", (width, height), pixels, "bcn", 3)
        else:
            raise ValueError(f"surface format {surface}")
        return straight_alpha(image)

    def font(self):
        self.packed_int()  # type of the texture
        image = self.texture()
        glyphs = self.list_of(lambda: self.read("4i"))
        cropping = self.list_of(lambda: self.read("4i"))
        chars = self.list_of(self.char)
        line, spacing = self.read("if")
        kerning = self.list_of(lambda: self.read("3f"))
        return image, {
            "line": line,
            "spacing": spacing,
            # x, y, width, height in the picture; offset x, y; space before, width, space after
            "glyphs": {c: [*g, *k[:2], *(round(v, 3) for v in s)] for c, g, k, s in zip(chars, glyphs, cropping, kerning)},
        }


def straight_alpha(image):
    """XNA multiplies the colours by the alpha beforehand, which WebP does not."""
    alpha = image.getchannel("A")
    if alpha.getextrema()[0] == 255:
        return image.convert("RGB")
    return Image.merge("RGBa", [*(ImageChops.darker(c, alpha) for c in image.split()[:3]), alpha]).convert("RGBA")


def webp(image, **options):
    out = io.BytesIO()
    image.save(out, "WEBP", method=6, **options)
    return out.getvalue()


def mp3(path):
    # To a real file: ffmpeg goes back to its start to note the padding, which browsers then skip.
    with tempfile.TemporaryDirectory() as folder:
        out = Path(folder) / "sound.mp3"
        subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-ac", "1", "-c:a", "libmp3lame", "-b:a", SOUND_BITRATE, out],
                       check=True)
        return out.read_bytes()


def seconds(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path],
                         check=True, stdout=subprocess.PIPE).stdout
    return float(out)


class Pack:
    def __init__(self):
        self.header = {"images": {}, "fonts": {}, "sounds": {}}
        self.blobs = []

    def add(self, data):
        start = sum(map(len, self.blobs))
        self.blobs.append(data)
        return [start, len(data)]

    def write(self, path):
        text = json.dumps(self.header, separators=(",", ":")).encode()
        path.write_bytes(MAGIC + struct.pack("<I", len(text)) + text + b"".join(self.blobs))
        print(f"{path}: {path.stat().st_size / 1000:.0f} kB")


def main(assets, output):
    content = Path(assets) / "Content"
    menu, art, sounds = Pack(), Pack(), Pack()
    for name, file in IMAGES.items():
        pack = menu if name in MENU_IMAGES else art
        pack.header["images"][name] = pack.add(webp(Xnb(content / f"{file}.xnb").texture(), quality=IMAGE_QUALITY))
    for name, file in FONTS.items():
        pack = menu if name in MENU_FONTS else art
        image, font = Xnb(content / f"{file}.xnb").font()
        pack.header["fonts"][name] = {"image": pack.add(webp(image, lossless=True)), **font}
    for path in sorted((content / "Audio").glob("*.wav")):
        if path.stem not in UNUSED_SOUNDS:
            sounds.header["sounds"][path.stem] = [*sounds.add(mp3(path)), round(seconds(path), 5)]
    menu.write(Path(output) / "menu.pack")
    art.write(Path(output) / "art.pack")
    sounds.write(Path(output) / "sounds.pack")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
