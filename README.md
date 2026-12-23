# Owl Hatchling

A 3-4 minute WebXR mixed reality game for first-time headset users (Meta Quest 3).

- `main.js`: the whole game. Settings such as grasshopper and star counts are at the top.
- `build.mjs`: bundles everything into one file, `index.html`.
- `index.html`: the built page that GitHub Pages serves. Don't edit it by hand; change `main.js` and rebuild.

Build: `npm install`, then `npm run build`. Commit both `main.js` and the
rebuilt `index.html`. The page needs HTTPS to start in a headset.

Design rules: no accounts or saved data, playable one-handed and seated, hands and
controllers both supported, one new action taught per step, no artificial movement.

Order of play: warm the egg, feed the owl, let it perch on your hand, hang stars, hide-and-seek,
victory flight, then free play (the owl can be petted and lands on a held-out hand). The hide-and-seek settings are at the top of `main.js`.

Staff shortcut: raise both hands to eye level and pinch (or hold both triggers) for 3 seconds
to restart.

In free play, squeezing any button, pinching for a moment, or lowering the hand sends the owl back to the nest.

Status: the whole game was tested on a Quest 3 by an adult and a 7-year-old (2026-12-23). Sending the
owl home from a hand, and petting it with only one controller, were added after that test and have only
been tried in a headset simulator. AR on Android phones has not been tried on a real phone.
