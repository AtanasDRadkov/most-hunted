# Most Hunted

An original, mobile-first 3D arcade street-racing game inspired by the spirit of 2000s street racers. No EA assets or code.

## V0.12.2 — Portable saves
- Main Menu → Save Game → Copy Save Code; open the game in the other browser/app/device, paste into Import Save, preview and confirm replacement.
- Includes cash, cars, upgrades, paint, Blacklist, pursuit stats, race records, settings, and last saved city pose/GPS. No accounts, servers or automatic sync.
- Versioned and validated save data; current save remains unchanged until confirmation. Previous save is backed up locally and can be previewed/restored from the same menu. Import replaces rather than merges progress; in-progress races/chases are not saved.

## V0.12.1 — City career races
- The Blacklist's City Races shortcut opens a competitive-only city race selection screen, with all six routes and a Back to Blacklist button. Any first-place city race counts toward the existing cumulative race-win milestone. Time trials do not count. The legacy main-menu Industrial Loop remains optional.

## V0.12 — City pursuits
- Three police patrols in Free Roam; speeding over approximately 45 mph within 48 game meters for 0.55 seconds starts a pursuit. Police Pursuit menu shortcut starts one immediately in the city.
- Up to six graph-routed police cruisers, five heat levels, flashing lights, partial roadblocks at heat 4/5 where road space permits, contact, evasion and cooldown. Shared career rewards and bounty. Garage/event entry and reset disabled during pursuit. Escape continues at the current location; busted returns to West Garage.
- Patrols disappear during races; resume afterward. Chase state is session-only, no persistent vehicle heat or pursuit breakers yet. Closing/quitting a pursuit abandons unbanked bounty; prior safe location retained. Original circuit race and time trial remain.
 
## V0.11 — City Blacklist
- All 15 rivals have their own city race routes, with sprints and two-lap circuits. Challenge directly from Blacklist or navigate to the current rival's purple city marker. Existing milestone gates, prizes and vehicle unlocks are preserved. Only the current rival appears on the map.
- One opponent per boss race; independent difficulty curve, no win farming, and return to free roam at the finish. Police pursuits remain on Industrial Loop for now.

## V0.10.4 — Smooth menus
- Menus allow native vertical swipes even when starting on event buttons. City routes and map destinations use the overlay's single scroll surface instead of nested scrolling lists. Tall menus remain reachable from top to bottom, and the city events menu opens at the top.
- Protected multi-touch driving controls and all racing mechanics remain unchanged.

## V0.10.3 — Flowing routes
- All city race starts and finishes are on road segments away from junctions. Closed routes are rotated to a shared start/finish line with continuous direction across laps; first circuit lap also requires a forward crossing.
- Road-to-road transitions use rounded, drivable quadratic curves for race routes and traffic. Local smooth-union asphalt and shoulder patches soften inside junction corners without reintroducing blurry textures.
- Event locations move to the new starts; existing saved city position and career progress are unchanged. Changed timed routes use a new record key; old times are retained separately.
 
## V0.10.2 — All race lines
- All six city routes in both competitive and time-trial modes now use checkered start/finish lines, route outlines and a finish icon. No intermediate rings or checkpoint alerts. Time trials show three elapsed split times, approximately at quarter-distance intervals.
- Sequential route validation remains internal; both modes finish by crossing the final line in the correct direction. Menu route names now launch competitive races, with a separate Time Trial button alongside.

## V0.10.1 — Race lines
- Competitive city races show checkered start/finish lines, race name, position and remaining distance, with no visible intermediate checkpoint rings or alerts. Hidden sequential checkpoints still validate route progress. Finish requires crossing the finish line in the race direction; Parkland shares one start/finish line.
- Minimap retains the complete race outline and marks the finish. Timed events retain visible checkpoints.

## V0.9–0.10 — Competitive city racing
- Shared graph-based race route engine, five sprints and a two-lap Parkland circuit. Six existing timed events remain playable.
- Stop at a city event marker to choose Street Race or Time Trial, or use City Routes as a menu shortcut.
- Four-car races feature a countdown, corner-aware path-following opponents, rival contact, sequential checkpoints, live position and cash payouts. City race wins count toward Blacklist milestones.
- Civilian traffic is disabled during competitive events for now; resumes after the result screen. Difficulty follows the existing menu setting. Rival times are shown for finished rivals and others are marked behind.
- Existing Industrial Loop race, pursuit, time trial and boss races remain available. Open-world pursuits and city boss routes are future work.

## V0.8.1 — Crisp roads
- Replaced the city-wide raster road texture with three batched, opaque geometric layers: shoulder, asphalt and solid yellow dashes. Shared layer heights and normals keep intersections visually continuous without texture blur. Road widths, routes, GPS and traffic are unchanged.

## V0.8 — Rockridge 2.0
- Rebuilt the city as a 23-node, 40-road curved graph, with a perimeter highway and six districts. Procedurally painted single terrain plane avoids road seams.
- Shared graph drives shortest-path GPS, 12 civilian vehicles, map rendering and six timed events. Route checkpoints follow sampled road centerlines.
- West End, Hillside, Downtown, Parkland, Industrial South and Waterfront feature distinct scenery and road shapes. Terrain remains flat and graphics low-poly.
- New city layout starts at West Garage; former route records retained in their old storage key, new routes have separate records. Cars, balance, upgrades and Blacklist progress are preserved.
- Competitive and police modes remain on Industrial Loop for now.

## V0.7.2 — Seamless roads
- Rebuilt the city asphalt as one coplanar mesh with nine rounded block cutouts. Removed separate intersection patches and overlapping road strips; preserved the existing road mask, traffic paths and GPS.

## V0.7.1 — Driving fixes
- Rounded city intersection curbs with matching drivable asphalt and smoothly curved civilian traffic turns.
- Player-centered, heading-up minimap in every mode; the expanded city map remains north-up.
- Hold brake at rest to reverse (maximum approximately 25 mph); steer naturally in reverse and use gas to return to forward drive. Speedometer shows R.
- Elevated oval contact shadows avoid coplanar road surfaces and reduce flicker.

## V0.7 — Persistent city hub
- Continue Game enters Free Roam at the last saved on-road position; existing cash, cars and career progress remain intact. Saves periodically and when leaving Free Roam.
- Tap the minimap to open the paused full city map; select a garage or event marker or destination button to set street-based GPS. Clear GPS outside timed routes.
- Stop at a green garage marker and tap the context button to enter the actual garage, then exit to the same street. Yellow event markers launch timed city routes directly; finish and continue roaming at the destination.
- Original Quick Race, pursuit, Blacklist and time trial remain menu shortcuts. City police and competitive city races are not implemented yet.

## V0.6 — Rockridge City
- Free Roam: a connected grid, perimeter highway, four named areas plus downtown, eight civilian cars, building and traffic contact, two safehouse markers. Stop near a green marker and tap the house button to return to the menu.
- Three timed city routes with sequential yellow checkpoint rings, saved personal bests, and a one-time cash prize for beating each target.
- Original race, pursuit, time trial and Blacklist modes still use Industrial Loop; city police and city opponent races are future work.

## V0.5 — Blacklist career
- Fifteen original rivals (#15 through #1), cumulative Quick Race wins, successful police escapes, banked bounty and highest escaped heat requirements. Existing career statistics count.
- Unlock the current rival's two-lap head-to-head challenge; defeat them to advance and receive a cash prize. Boss pace is independent of Quick Race difficulty. No payout for a loss, no replay farming.
- Three extra cars: Venom X (after 3 rivals), Tempest R (after 8), Sovereign (free after all 15). Existing cars remain available.
- Career progress persists locally.

## V0.4 — Garage
- Four original cars with different body profiles and driving characteristics. Buy and equip using saved cash.
- Per-car engine, transmission, tires and nitrous upgrades, each with three levels. Free paint colors.
- Garage saves ownership, equipped car, upgrades and balance together; existing cash is migrated automatically. Changes apply to all modes.
- Garage preview is a stylized side profile; in-game cars use the original 3D coupe geometry with body kits and proportional changes.

## V0.3 — Pursuits
- Separate arcade pursuit mode with one to six police cars, five heat levels, flashing lights, contact and partial roadblocks at heat 4/5.
- Build bounty while driving. Stay more than 65 game meters away from police to evade (6 seconds) and finish cooldown (8 seconds). Stop near police for 4 seconds and lose the pursuit.
- Escape banks bounty and awards cash (one fifth of bounty); getting busted loses session bounty. Saved career stats: wins, escaped/busted pursuits, banked bounty, longest pursuit, highest escaped heat. Stats begin with this release.
- Race reset is disabled in pursuits. Restart or quit from the pause menu.

## V0.2 — Street racing
- Quick Race: two laps, four racers, three AI rivals with corner-aware speeds and lane changes, countdown, position tracker, contact response and results.
- Easy / Medium / Hard; cash rewards for each completed race, saved locally.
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
City races and pursuits, improved visuals and audio.

This is an early racing game, not a recreation of the original game. Car, environment and UI are procedural/original.
