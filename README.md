# Tourbillon minute repeater

A luxury mechanical watch in 3D, made entirely in code. There are no 3D models or image files: every gear, spring and surface is generated.

**Live: https://sohail78692.github.io/tourbillon-watch/**

- It keeps your real time through a working Swiss lever escapement, a one-minute flying tourbillon and a correct gear train.
- Wind it, pull the crown to set the hands, slow time down, or take the whole watch apart.
- The minute repeater chimes the time on two gongs.
- Platinum or rose gold case, engraved "Sohail" on the case back and strap.

## Run it

Open `tourbillon-watch.html` with a double-click. It is the whole watch in one file.

To change it:

```sh
npm install
npm run build   # writes dist/ (the website) and tourbillon-watch.html
npm start       # serves dist/ at http://localhost:8123
```

`npm test` drives the watch in Brave, Chrome or Edge on Windows. `npm run lighthouse` scores it for mobile and desktop.

## How it is put together

| File | What it does |
| --- | --- |
| `watch/js/main.js` | The page: buttons, labels, sound |
| `watch/js/engine.js` | The watch: simulation, camera and drawing, in a worker so the page stays fast |
| `watch/js/movement.js` | Gears, escapement, tourbillon |
| `watch/js/case.js` | Case, dial, hands, strap, engraving |
| `watch/js/materials.js`, `light.js` | Metal, leather and glass finishes; studio lighting and soft shadows |
| `watch/js/geo.js`, `sound.js` | Geometry tools; gongs and tick |

Built with [three.js](https://threejs.org) (MIT). The Marcellus and Instrument Sans fonts are under the SIL Open Font License, included in `watch/fonts`.
