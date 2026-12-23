# Owl Hatchling

A 3-4 minute WebXR mixed reality game for first-time headset users (Meta Quest 3 and Samsung Galaxy XR).

- `main.js`: the whole game. Settings such as grasshopper and star counts are at the top.
- `build.mjs`: bundles everything into one file, `index.html`.
- `index.html`: the built page that GitHub Pages serves. Don't edit it by hand; change `main.js` and rebuild.

Build: `npm install`, then `npm run build`. Commit both `main.js` and the
rebuilt `index.html`. The page needs HTTPS to start in a headset.

Design rules: no accounts or saved data, playable one-handed and seated, hands and
controllers both supported, one new action taught per step, no artificial movement.

Order of play: warm the egg, feed the owl, let it perch on your hand, hang stars, hide-and-seek,
victory flight, then free play (the owl can be petted, dressed up, and lands on a held-out hand). The hide-and-seek settings are at the top of `main.js`.

Staff shortcut: raise both hands to eye level and pinch (or hold both triggers) for 3 seconds
to restart.

In free play, squeezing any button, pinching for a moment, or lowering the hand sends the owl back to the nest.

Dressing up: after the ending a branch grows beside the nest with a party hat, a top hat, a flower crown
and a scarf. Pick one up and bring it to the owl. It wears one hat at a time, plus the scarf. Lift one off to
take it away. Everything goes back when the game restarts.

In the nest the owl keeps facing the same way, so players can walk around it. Its head follows them as far as it
can turn. Any squeeze, pinch or tap, or petting it, makes it turn to face the player.

The Play again button on the right of the stump starts a new egg: poke it, or point at it and squeeze or pinch.

Owl colors: each new egg gets the next color in a shuffled order, and the egg's spots hint at it. The
list is `OWL_COLORS` at the top of `main.js`.

Headsets: the game asks for hand tracking and also works with controllers. On Galaxy XR, use Chrome and
choose Allow when it asks about the room and hands. If hand tracking is refused, the game falls back to
aiming and pinching. AR on Android phones works in Chrome but is not a priority.

Status (2026-12-23):
- Tested on a Quest 3 by an adult and a 7-year-old: the whole game with the earlier owl.
- Tested by an adult: the new owl with the hats and scarf.
- Tried on an Android phone in Chrome: works.
- Only tested in a headset simulator: the owl holding still in the nest, the Play again button, sending the owl home from a hand,
  petting with one controller, and the Galaxy XR input handling. It has not been tried on a Galaxy XR.
