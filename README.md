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
victory flight, then free play (the owl can be petted, dressed up and sent to fetch a toy mouse, and it lands on a held-out hand). The hide-and-seek settings are at the top of `main.js`.

Staff shortcut: raise both hands to eye level and pinch (or hold both triggers) for 3 seconds
to restart.

In free play, squeezing any button, pinching for a moment, or lowering the hand sends the owl back to the nest.

Dressing up: after the ending a branch grows beside the nest with a party hat, a top hat, a flower crown
and a scarf. Pick one up and bring it to the owl. It wears one hat at a time, plus the scarf. Lift one off to
take it away. Everything goes back when the game restarts. One of the three hats, picked at random for each owl,
is its secret favorite: the owl twirls when it gets that one.

Fetch: a squeaky toy mouse sits on a shelf to the right. Grab it, swing and let go. The player chooses the direction
and roughly how far; the game keeps it on the floor within `TOSS_FAR` meters, clear of the stump and never behind the
player. The owl brings it to a held-out hand, or back to the nest. Squeezing with the owl on your hand takes the mouse
for another toss. A quick squeeze only makes it squeak. While the owl has the mouse, a hand near its beak is offered
the mouse; petting works on its head and back.

In the nest the owl keeps facing the same way, so players can walk around it. Its head follows them as far as it
can turn. Any squeeze, pinch or tap, or petting it, makes it turn to face the player.

The Play again button on the right of the stump asks first, then starts a new egg: poke it, or point at it and squeeze
or pinch. Keep playing takes the same place, so pressing twice by accident doesn't restart. No answer also means keep playing.

Smoothness: in a headset the game asks for 90 pictures a second with sharp edges, and steps down if the headset can't
keep up (`PACES` in `main.js`). Add `?fps` to the page's address to see the rate, the share of late pictures and the
current setting (1 is best, 3 is lightest) above the caption.

Owl colors: each new egg gets the next color in a shuffled order, and the egg's spots hint at it. The
list is `OWL_COLORS` at the top of `main.js`, next to the toy mouse colors (`TOY_COLORS`) and the owl names (`NAMES_A`, `NAMES_B`).

Headsets: the game asks for hand tracking and also works with controllers. On Galaxy XR, use Chrome and
choose Allow when it asks about the room and hands. If hand tracking is refused, the game falls back to
aiming and pinching. AR on Android phones works in Chrome but is not a priority.

Status (2026-12-23):
- Tested on a Quest 3 by an adult and a 7-year-old: the whole game with the earlier owl.
- Tested by adults with controllers: the new owl, hats and scarf, fetch and the favorite hat.
- Tried on an Android phone in Chrome: works.
- Only tested in a headset simulator: the smoother display, the new beak, taking the mouse instead of petting, fetch with
  bare hands, the owl holding still in the nest, the Play again button, sending the owl home from a hand,
  petting with one controller, and the Galaxy XR input handling. It has not been tried on a Galaxy XR.
