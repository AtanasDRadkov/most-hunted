# Most Hunted

An original, mobile-first 3D arcade street-racing game inspired by the spirit of 2000s street racers. No EA assets or code.

## V0.2 — Street racing
- Quick Race: two laps, four racers, three AI rivals with corner-aware speeds and lane changes, countdown, position tracker, contact response and results.
- Easy / Medium / Hard; cash rewards for each completed race, saved locally. No purchases yet.
- Time Trial remains available. Pause menu supports resume, restart and main menu. Race reset holds the car for three seconds.

## V0.1 — Driving prototype
- Industrial Loop: closed 3D circuit, daytime industrial surroundings, original silver coupe.
- Touch steering, gas, brake, nitrous; optional automatic acceleration. Holding nitrous also accelerates, so two thumbs are enough. Brake takes priority.
- Keyboard: WASD / arrows, Shift = nitrous, Esc = pause, R = restart time trial.
- In-game reset puts you back on the road and invalidates the current lap. Best valid lap is saved locally.
- Chase camera, speedometer (mph), minimap and rechargeable nitrous.

## Play
Publish the root of main through Settings > Pages > Deploy from a branch > main / (root).
Open the resulting HTTPS URL. Add to Home Screen on mobile. Landscape recommended.
The first launch requires internet to load the pinned Three.js module from jsDelivr.
The service worker caches the app for offline use after successful loading.

## Roadmap
V0.3 police pursuits; V0.4 garage; V0.5 rival ladder; V0.6 open world.

This is an early racing game, not a recreation of the original game. Car, environment and UI are procedural/original.
