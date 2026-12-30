# MITTI: Excavator Simulator

A browser game with an excavator, a dump truck, a pickup, a bulldozer, a wheel loader, a road roller, a crane and a cement mixer, a 1.1 km open world, soil you can really dig, and water that really flows. It runs on a computer or a phone, with nothing to install.

## Two modes

- **Open world**: free digging, paid jobs and the story, see below.
- **Missions**: short jobs apart from the story. The machines are lent, and the Pana you earn goes to your open world.
  - **Demolish an old house** with the hydraulic breaker or the crane's steel ball.
  - **Clear the landslide** off the Hill road with the bulldozer, the grab or the breaker.
  - **Stop the flood** by filling the broken dam.
  - **Pull out the van** that sank into the mud, with a rope.
  - **Build a house**: pour the slab with the mixer, then lift walls, beams and roof into place with the crane.

## Open world

- A 1.1 × 1.1 km land with a village, farms, a quarry, a lake, a river with a bridge, a fuel station, a machine depot and roads with traffic. You can dig anywhere in the drivable area, and what you dig stays.
- **Story mode**, The Water Promise: seven chapters with an ending. It runs inside the open world, you can leave it at any time, and the world stays yours after the end. The full story is in [STORY.md](STORY.md).
- **Rare finds**: digging untouched ground sometimes uncovers an old pot, a bronze lamp, a fossil, a gold nugget or a meteorite. The chance is about 2 in 100 full buckets, higher in the quarry and by the river, lower in farm fields. Lift the find out and carry it to the curio shop.
- The currency is the **Pana** (◆), named after an ancient Indian silver coin. It exists only in the game.
- Pana also buys land: farms and businesses pay you every midnight, and on empty land rare finds are twice as likely.
- **Pro machines** have their own models and really work better. The MX 300 Pro excavator moves 30 % faster and stops sooner, the BT 14 Pro truck carries 12 m³ and grips better, and the D7 Pro bulldozer pushes faster. Level hold (G) keeps the bucket or blade at one height.
- People live in Rampur. They walk, talk and hand out jobs, and a labourer you pay in Pana shovels soil or drives the truck.
- The village grows with your finished work: new houses, street lamps, a tar lane and a second shop.
- The excavator changes its attachment in Fleet: bucket, narrow bucket, breaker or grab.
- Contracts on the map pay Pana: a house foundation, stone for the school, a plot to level, a farm pond, a road repair and a water line trench, then repeating soil orders.
- Pana buys the bulldozer, wheel loader and road roller. Machines burn fuel; fill up at the fuel station.
- Day turns to night, it can rain, and heavy machines push trees over.
- Fences break into their poles, posts and lamps fall, and boulders, bales, cones and pipes can be pushed, lifted in the bucket and carried in the truck. A light pickup stops at a utility pole. Cows and workers step out of the way.
- The map (N, or tap the small map) shows jobs and places and has fast travel. Progress and digging save on the device. **Start the world again** in the pause menu erases them.

## Controls

| | Keyboard | Phone |
|---|---|---|
| Arm and swing | W S, A D | Left stick |
| Boom and bucket | ↑ ↓, ← → | Right stick |
| Drive the excavator | Shift + W A S D | Drive button, then left stick |
| Other machines and attachments | B | Fleet button |
| Crane: length and swing, boom and rope | W S A D, arrows | Left stick, right stick |
| Hook, rope or level hold | G | Button at the top |
| Switch to the truck | T | Truck button |
| Drive the truck | W A S D | Left stick |
| Tip the truck bed | ↑ ↓ | Right stick |
| Look around and zoom | Drag, wheel | Drag, pinch |
| Pickup | 6 | Fleet button |
| Map and jobs | N | Tap the small map |
| Change camera | C | Camera button |

R resets the site, or puts a stuck machine back on level ground in the open world, M mutes, H shows help, Esc pauses.

English is the default language. Settings has a switch to Hinglish. To add a language, add an entry to `LANGS` in `js/i18n.js`.

## How it works

- `js/sim.js` runs in a worker: shallow-water equations on a 544 × 544 grid of 0.2 m cells, with erosion, sediment, foam and soil that slides at its natural angle. Soil volume is conserved between the ground, the bucket and the truck.
- `js/machine.js`, `js/truck.js`, `js/dozer.js` and `js/yard.js` (loader and roller) are the machines. `js/world.js` and `js/render.js` draw the scene with three.js.
- The soil grid is a 109 m window that follows the machine. `js/gen.js` prepares new ground in a second worker, `js/far.js` keeps the land outside the window and `js/land.js` lays out roads, places and fields.
- `js/loose.js` is the physics of everything that can be knocked over. `js/places.js` draws buildings, trees and crops with detailed models near the camera and lighter ones far away. `js/traffic.js`, `js/car.js`, `js/sky.js` and `js/open.js` hold the traffic, the pickup, the sky and weather, and the contracts, map and saving.
- After changing `js/land.js` or `js/terrain.js`, run `node tools/bake_world.mjs`.
- The arm, bucket, tracks and cab interiors are generated by `tools/build_models.py` in Blender. The machine exteriors are listed under Fleet assets. Engines, soil, water, breaker and rubble are recordings, cut into loops by `tools/build_sounds.py` and mixed in `js/audio.js` by engine speed, load and flow.

## Run it locally

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000. Checks: `node tools/test_sim.mjs` and `node tools/test_missions.mjs`, and `node tools/test_world.mjs` for the contracts.

The Pro machines are built by `tools/build_pro.py`:

```bash
Blender -b --factory-startup -P tools/build_pro.py -- "$PWD/assets"
```

## Credits

- [three.js](https://threejs.org), MIT licence
- Ground textures, sky and source trees from [Poly Haven](https://polyhaven.com), CC0
- Buildings, vehicles, trees, crops and props of the open world from [tevy.dev](https://tevy.dev), CC0
- Sound recordings by Joseph Sardin, [BigSoundBank](https://bigsoundbank.com), [CC0](https://bigsoundbank.com/licenses.html)
- [Fern 02](https://polyhaven.com/a/fern_02) from Poly Haven, [CC0](https://polyhaven.com/license). The local glTF uses the original geometry with 1K diffuse and alpha maps. The normal and packed material maps have been omitted.

## Terrain and machine detail

- The excavator samples loose soil and water beneath each track separately. The belts can slip and the machine can pull toward softer ground.
- Both vehicles stamp the ground as they move. The fine tread pattern is a rendering effect over the existing soil compaction simulation. It fades where the soil elevation changes and resets with the mission.
- The bucket picks up soil on contact. Immersion rinses the coating and leaves a wet sheen that dries over time.
- The low preset uses a 1024² tread map and fewer plants. The others use a 2048² map.

To check the effects, open Open world, press C, orbit to the side, and hold Shift + W for two seconds. Look behind both tracks. Switch to the truck with T and drive forward to compare the tyre patterns. Press R to clear the site. To check the bucket, dig into the bank and then dip the cutting edge in the reservoir.

## Fleet assets

The exterior fleet uses the CC0 1.0 v1 models from tevy.dev, with custom controls, game-scale adjustments and animation.
- [Tracked excavator](https://tevy.dev/models/excavator) supplies the rotating upper assembly and cab. The original articulated arm, bucket, crawler belts and interactive operator view are retained.
- [Articulated dump truck](https://tevy.dev/models/dump-truck) supplies the exterior, wheels and tipping body.
- [Bulldozer](https://tevy.dev/models/bulldozer) supplies the tracked chassis, blade and rams.

The Three.js r180 KTX2 and Meshopt loaders and their local dependencies are in vendor. License notices are included there.

## Tests

The blade holds loose soil in front of it and slides over tar without cutting it. Run `node tools/test_blade.mjs` to check the road grade and volume balance of a blade pass and underwater scoop.

## Offline builds

Run **Build offline apps** from GitHub Actions on main. Download the Android and Windows artifacts from the workflow run. The Android APK needs Android 8 or newer and an up-to-date WebView with WebGL 2. From v1.3 every build is signed with the same key, read from the repository secrets `ANDROID_KEYSTORE_B64` (a base64 PKCS12 file) and `ANDROID_KEYSTORE_PASSWORD`, so a new APK installs over the old one and keeps progress. Moving from v1.2 or older needs one uninstall. The portable Windows x64 executable is unsigned. The browser and offline editions store progress independently. Barlow Condensed is bundled under the SIL Open Font License in vendor/fonts.

## On foot

Press E, or tap the walking person, to climb out of a machine and walk. W A S D or the left stick moves, Shift or a full push runs, Space jumps, vaults a fence or pulls you up a bank. E also gets you into the nearest machine, and picks up and puts down cones, bales and finds. C switches between the outside view and the person's own eyes.

`js/human.js` blends motion-captured clips by speed, then places feet and hands by two-bone inverse kinematics on the real ground, steps, rails and controls.

`js/people.js` moves the villagers, `js/crew.js` the labourer, `js/works.js` runs the missions, `js/rubble.js` breaks buildings and `js/tools.js` and `js/crane.js` hold the attachments, crane and mixer. `js/shade.js` adds a second, wide sun shadow.

The people and the clips come from [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox), MIT License, Copyright (c) 2020 Microsoft. The licence is in `assets/worker-LICENSE.txt`. `tools/build_human.py` builds `assets/worker.glb` from the original files.

## Sharpness and speed on phones

A phone has about three real pixels per CSS pixel, so the drawing size comes from the real screen. Each preset has a budget (from 0.8 million pixels on Low to 3.7 million on Ultra), and `js/render.js` enlarges the picture to the full screen with AMD FidelityFX Super Resolution 1.0. `adapt()` in `js/main.js` lowers the size only when frames are late, and does not retry a size that did not hold for two minutes. On phones the shadow map is redrawn every second frame, 120 Hz screens run at an even 60, and the graphics chip decides the first preset: fast phones start on High, strong desktop cards on Ultra. The ground shader reads a soil layer only where it shows, copies outside the shadow map are not drawn into it, and passes clear their target first, which saves memory traffic on tile-based GPUs.

## What is left out of each frame

`js/cull.js` keeps work off the GPU: frustum culling per copy of a model and per patch of grass or clods, occlusion culling behind hills and buildings, one-sided drawing for models that are closed shells, and distance culling for parts thinner than a fraction of a pixel. Things outside the view stay if their shadow falls into it. In the browser console, `__game.cull.on = false` turns it off for comparison and `__game.cull.stats` shows the counts.

The enlarging shader is adapted from [AMD FidelityFX Super Resolution 1.0](https://github.com/GPUOpen-Effects/FidelityFX-FSR) and its [mobile version by atyuwen](https://gist.github.com/atyuwen/78d6e810e6d0f7fd4aa6207d416f2eeb), both MIT License. See `vendor/FSR_LICENSE`.
