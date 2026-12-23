# No Luca No

Keep Luca the cat away from your breakfast: a browser version of the 2011 Xbox Live Indie Game by Silver Dollar Games,
in plain JavaScript on a canvas. No libraries and no build step. This is an unofficial port.

The art and sound are Silver Dollar Games' work, used here with their permission. They are all in `game.pack`.

## Play

Wait for Luca to come out, then hold the mouse button and drag right, or swipe right, to push him away. The closer he is to
the bowl, the more you score. Push before he has come out and you lose. Escape or the MENU button goes back to the menu.
A gamepad works too: hold the right stick to the right.

## Run it

```sh
python3 -m http.server    # then open http://localhost:8000/
```

`game.pack` is made from a copy of the original game. The decompilation project's importer converts the game's files into an
assets folder, and this packs them:

```sh
tools/pack.py <assets folder> game.pack    # needs Pillow and ffmpeg
```

## Files

| File | What |
| --- | --- |
| `js/main.js` | Start-up and the 60 steps a second |
| `js/game.js` | The menu, the high scores and moving between screens |
| `js/play.js`, `js/cattoy.js`, `js/settings.js` | The other screens |
| `js/screen.js` | Drawing, for a window of any shape |
| `js/input.js`, `js/dialog.js`, `js/audio.js`, `js/storage.js` | Pointer, keys and gamepad; boxes; sound; saves |
| `js/fullscreen.js` | The full screen button |
| `js/pack.js`, `tools/pack.py` | Reading and making `game.pack` |
