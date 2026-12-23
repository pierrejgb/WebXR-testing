# Owl Hatchling

A 2-3 minute WebXR mixed reality game for first-time headset users (Meta Quest 3).

- `main.js`: the whole game. Settings such as grasshopper and star counts are at the top.
- `build.mjs`: bundles everything into one file, `index.html`.
- `index.html`: the built page that GitHub Pages serves. Don't edit it by hand; change `main.js` and rebuild.

Build: `npm install`, then `npm run build`. Commit both `main.js` and the
rebuilt `index.html`. The page needs HTTPS to start in a headset.

Design rules: no accounts or saved data, playable one-handed and seated, hands and
controllers both supported, one new action taught per step, no artificial movement.

Staff shortcut: raise both hands to eye level and pinch (or hold both triggers) for 3 seconds
to restart.

Status: tested with an adult and a 7-year-old. Changes made since then (grasshoppers
instead of berries, closer food, any-button grabbing, phone AR input, new restart gesture,
new ending fireworks) still need a check on real devices.
