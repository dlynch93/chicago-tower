# Chicago Tower

A tower management game. Fill the Tribune Tower, the John Hancock Center or the Sears Tower and keep it out of foreclosure. Plain HTML, CSS and JavaScript: no build step, no server.

## Put it on GitHub Pages

1. On GitHub, create a public repository, for example `chicago-tower`.
2. Upload `index.html`, `share-card.png`, `css` and `js` to it (Add file, then Upload files).
3. Open Settings, then Pages. Under "Build and deployment", choose "Deploy from a branch", then `main` and `/ (root)`. Save.
4. After a minute or two the game is at `https://dlynch93.github.io/chicago-tower/`.

## Add it to Squarespace

Iframes need a Core, Plus or Advanced plan (some older plans also work). They do not run on Basic.

1. Edit the page and add a **Code** block, set to HTML.
2. Paste this with your own address, then save. The game may only appear on the live page, not in the editor.

```html
<iframe src="https://dlynch93.github.io/chicago-tower/" title="Chicago Tower game"
  style="display:block;width:100%;height:85vh;min-height:560px;border:0"
  allow="fullscreen; autoplay; clipboard-write; web-share" allowfullscreen></iframe>
```

Use a full-width section so the game has room. On the Basic plan, link a button to the GitHub Pages address instead.

Progress is saved in each visitor's browser. Some privacy settings block saving inside an embedded page; the game says so and offers to open in its own tab.

## Share card

`share-card.png` is the picture social sites show for the game's link. To redraw it after changing the home screen, run a local server and open `tests/share-card.html`, then save the image. After changing any CSS or JS file, raise the `?v=` number in `index.html` so returning players get the new files together.

## Change the balance

The music and city sounds are made live by `js/music.js`, so there are no audio files to upload or license.

All costs, rents, loans, star goals and events are in `js/data.js`. Building prices are shares of `TOP_PRICE`, the observation deck, so changing that one number moves the whole list. Rents and takings are set separately. After a change, check the rules and difficulty (macOS):

```bash
/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc tests/sim.test.js
/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc tests/units.test.js
/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc tests/balance.js
```

## Easter eggs

A helicopter buzzes the tower about once a year of game time. A giant hot dog attacks about twice a game: some time after the third star, and again after the fifth. To see either one right away, type `chopper` or `ketchup` while playing. The timing is `EGGS` in `js/data.js`; the drawing is in `js/eggs.js`.
