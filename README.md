# Tourbillon minute repeater

A luxury mechanical watch in 3D, made entirely in code. There are no 3D models and no image files in it: every gear, spring, screw and surface is generated when the page opens.

### [See it live](https://sohail78692.github.io/tourbillon-watch/)

[![The dial, with the tourbillon at six o'clock](docs/dial.webp)](https://sohail78692.github.io/tourbillon-watch/)

## A watch that really works

- **It keeps your time.** The hands are driven through the gear train by a simulated Swiss lever escapement, five beats a second.
- **Flying tourbillon.** The cage carries the balance and escapement round once a minute.
- **Minute repeater.** It chimes hours, quarters and minutes on two gongs, with the hammers moving in step.
- **72-hour power reserve.** Leave it running and it winds down, slows and stops until you wind it.
- **Real gears.** Tooth counts give the true ratios, and the meshing is checked for overlap.

| | |
| --- | --- |
| ![Close view of the tourbillon](docs/tourbillon.webp) | ![The back, with the winding wheels](docs/back.webp) |
| The tourbillon cage | The case back, engraved "Sohail" |
| ![The strap lining](docs/strap.webp) | ![The watch taken apart into labelled layers](docs/apart.webp) |
| The maker's mark in the strap | Taken apart, layer by layer |

## Controls

| Control | What it does |
| --- | --- |
| Drag, scroll or pinch | Turn the watch and zoom |
| Dial, Tourbillon, Back, Strap | Move to that view |
| Take apart | Slide the watch apart into labelled layers |
| Slow motion, Real time, 60× fast | Change the speed of time |
| Chime the time | Strike the current time. The slide on the left of the case does the same |
| Tick sound | Hear the escapement |
| Pull crown | Stop the balance, then hold the buttons or drag the crown to set the hands |
| Hold to wind | Wind the mainspring |
| Set to now | Return to your real time |
| Platinum, Rose gold | Change the case metal |

## Run it yourself

The quickest way is to download `tourbillon-watch.html` and double-click it. The whole watch, fonts included, is in that one file and works offline.

To change the code you need [Node.js](https://nodejs.org) 22 or newer:

```sh
git clone https://github.com/sohail78692/tourbillon-watch.git
cd tourbillon-watch
npm install
npm run build
npm start
```

Then open http://localhost:8123. `npm run build` writes the website to `dist/` and refreshes `tourbillon-watch.html`.

To put your own name on it, change `NAME` at the top of `watch/js/case.js` and build again.

## Lighthouse

| | Performance | Accessibility | Best practices | SEO |
| --- | --- | --- | --- | --- |
| Mobile | 99 | 100 | 100 | 100 |
| Desktop | 99 | 100 | 100 | 100 |

Measured on a Windows laptop with `npm run lighthouse`. Performance varies by a few points between runs and machines. The page is usable at once; the 3D watch is built in the background and appears some seconds later, depending on the device.

## How it is put together

| File | What it does |
| --- | --- |
| `watch/index.html` | The page and its styles |
| `watch/js/main.js` | Buttons, labels, sound, and passing input to the engine |
| `watch/js/engine.js` | Simulation, camera and drawing. Runs in a web worker, so the page never freezes |
| `watch/js/movement.js` | Gear train, escapement, tourbillon, repeater hammers |
| `watch/js/case.js` | Case, dial, hands, crown, strap, engraving |
| `watch/js/materials.js` | Metal, ruby, glass and leather finishes |
| `watch/js/light.js` | Studio lighting, reflections and soft shadows |
| `watch/js/geo.js` | Geometry tools, including the gear tooth profiles |
| `watch/js/sound.js` | Gongs and tick, synthesised |
| `src/test.mjs` | Drives the watch in Brave or Edge on Windows and checks the controls (`npm test`) |
| `src/check.js` | Checks the gears and escapement for overlap (`node src/test.mjs page`) |

The live site is the contents of `dist/`, on the `gh-pages` branch.

## Credits

Built with [three.js](https://threejs.org) (MIT). The Marcellus and Instrument Sans typefaces are under the SIL Open Font License; the licences are in `watch/fonts`.
