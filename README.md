# SplitKit

SplitKit is a small browser tool that breaks long text into pieces. It is useful for chat boxes, forms and other places that limit how many characters you can paste at one time.

**Live page:** https://eltonaguiar.github.io/TEXTSPLITTER/

Everything runs in the browser. No text is sent to a server. No build step and no dependencies.

## Features

- Paste or type text. See the live count of characters, words and an approximate token range.
- Split in two ways:
  - **Max characters per piece** - each piece has at most N characters.
  - **Fixed number of pieces** - the text is split into N even pieces. The first pieces get the extra character when the text does not divide evenly.
- Quick presets: 3, 5, 10, 20 pieces; and 1,000, 2,000, 4,000, 10,000, 50,000 characters per piece.
- Plus and minus buttons to adjust the number.
- Copy button on each piece.
- **Saved settings:** the mode and number you pick are saved in this browser (`localStorage`) and restored on your next visit. This is local to the browser only. Use **Reset saved settings** to go back to the defaults (4,000 characters per piece).

## Files

- `index.html` - page markup
- `styles.css` - styles
- `app.js` - split logic, settings storage, copy

## Run locally

Open `index.html` in a browser.
