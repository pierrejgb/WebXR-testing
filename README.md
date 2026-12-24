# Hatchling

A 3-4 minute WebXR mixed reality game for first-time headset users (Meta Quest 3 and Samsung Galaxy XR).

- `main.js`: the whole game. Settings such as grasshopper and star counts are at the top.
- `build.mjs`: bundles everything into one file, `index.html`.
- `index.html`: the built page that GitHub Pages serves. Don't edit it by hand; change `main.js` and rebuild.
- `manifest.webmanifest` and `icons/`: the name and pictures for headset menus, bookmarks and shared links. `icon-512.png` has the egg and the name,
  `icon-round-512.png` only the egg (for menus that cut out a circle), and `tile.png` is the wide version.

Build: `npm install`, then `npm run build`. Commit both `main.js` and the
rebuilt `index.html`. The page needs HTTPS to start in a headset.

Design rules: no accounts, nothing saved on the headset (an owl's link holds everything needed to bring it back), playable one-handed and seated, hands and
controllers both supported, one new action taught per step, no artificial movement.

Order of play: warm the egg, feed the owl, let it perch on your hand, hang stars, hide-and-seek,
victory flight, then free play (the owl can be petted, dressed up, sent to fetch a toy mouse and taken on a night hunt, and it lands on a held-out hand). The hide-and-seek settings are at the top of `main.js`.

Staff shortcut: raise both hands to eye level and pinch (or hold both triggers) for 3 seconds
to restart.

In free play, squeezing any button, pinching for a moment, or lowering the hand sends the owl back to the nest.

Dressing up: after the ending a branch grows beside the nest with a party hat, a top hat, a flower crown
and a scarf. Pick one up and bring it to the owl. It wears one hat at a time, plus the scarf. Lift one off to
take it away. Everything goes back when the game restarts. One of the three hats, picked at random for each owl,
is its secret favorite: the owl twirls when it gets that one.

Earned hats: two more hats appear on their own twigs. The owl gets a graduation cap once it has brought the toy mouse twice (`FETCHES`), and a
detective hat after a night hunt with at least one catch. They are never the favorite. They go away with a new egg, and an owl's link doesn't remember them.

Fetch: a squeaky toy mouse sits on a shelf to the right. Grab it, swing and let go. The player chooses the direction
and roughly how far; the game keeps it on the floor within `TOSS_FAR` meters, clear of the stump and never behind the
player. The owl brings it to a held-out hand, or back to the nest. Squeezing with the owl on your hand takes the mouse
for another toss. A quick squeeze only makes it squeak. While the owl has the mouse, a hand near its beak is offered
the mouse; petting works on its head and back.

Night hunt: the Night hunt button on the left puts everything else away, darkens the room a little and opens a round window onto
a moonlit meadow. Something rustles in the grass; the player listens, points at it and squeezes, pinches or taps, and the owl flies through the
window, catches it and brings it to a held-out hand. After three catches (`HUNTS`) the sun comes up and the window closes. All done
ends it early. The owl can be petted whenever it sits still, also at sunrise, and it stays on the player's hand when the hunt ends. It works with one hand: the hand the owl sits on can point too. Nobody can lose or get stuck: a wrong guess gets another
rustle, fireflies gather over the spot after a few seconds, and in the end the owl goes by itself. The meadow is real 3D scenery that is only drawn where it is seen through
the opening (`clipped` and `SEE` in `main.js`). Hiding places are in `SPOTS`, and the cricket, moth and beetle in `PREY`.

In the nest the owl keeps facing the same way, so players can walk around it. Its head follows them as far as it
can turn. Any squeeze, pinch or tap, or petting it, makes it turn to face the player.

The Play again button on the right of the stump asks first, then starts a new egg: poke it, or point at it and squeeze
or pinch. Keep playing takes the same place, so pressing twice by accident doesn't restart. No answer also means keep playing.

Smoothness: browsers that offer the controls (such as Meta's) are asked for 90 pictures a second, and the game steps down if
the headset can't keep up (`PACES` in `main.js`). Wolvic (both its Firefox-based and Chromium versions) offers no such
controls and runs a Quest 3 at 90, so there the game draws a smaller picture (`EASY_SIZE`). Where edge smoothing would be costly with
the newer WebXR layers, as in Wolvic's Chromium version, the game uses the older kind of layer (see the top of `main.js`). Add `?fps` to the page's address to see the rate, the share of late pictures and the game's
own working time above the caption. It also adds a one-minute smoothness test to the start page; the results stay on that page.

Captions stay over the nest, or over the window during a night hunt. Players who have turned away get the caption in front of them once they stop turning.

Owl links: every owl has a five-character code that the page adds to its address, such as `?owl=K7RFX`. It stands for the owl's color, name and favorite hat,
so bookmarking or sharing the address brings back the same owl, as an egg. After playing, the start page lists links to the owls raised since the page was opened.
A new code is made when the page is opened without one, and by New egg, the staff shortcut, 90 idle seconds in free play, or Start with a new egg on the
start page. So for a new visitor, open the plain address, without `?owl=`.

Owl colors: each new egg gets the next color in a shuffled order, and the egg's spots hint at it. The
list is `OWL_COLORS` at the top of `main.js`, next to the toy mouse colors (`TOY_COLORS`) and the owl names (`NAMES_A`, `NAMES_B`). Add new colors and names at
the end of their lists. Removing or moving one changes owls that people already have links to.

Headsets: the game asks for hand tracking and also works with controllers. On Galaxy XR, use Chrome and
choose Allow when it asks about the room and hands. If hand tracking is refused, the game falls back to
aiming and pinching. AR on Android phones works in Chrome but is not a priority.

Status (2026-12-23):
- Tested on a Quest 3 by adults and a 7-year-old, who played it 4 or 5 times in a row: everything up to and including hats and fetch, and the night hunt by adults. In Wolvic (Chromium version) on a Quest 3 the picture used to jitter (about 65-70 of 90 pictures a
  second). With the lighter drawing it looks much better, and the smoothness test there shows a steady 90 with 0% late, even at full picture size.
  That test showed the owl, hats and toy, but not hide and seek. The night hunt also seemed smooth.
- Tried on an Android phone in Chrome: works.
- Only tested in a headset simulator: owl links, the earned hats, the softer meadow sounds, petting at sunrise, the name and icon in headset menus, captions that follow a lost
  player, taking the mouse instead of petting, fetch with
  bare hands, the owl holding still in the nest, the Play again button, sending the owl home from a hand,
  petting with one controller, and the Galaxy XR input handling. It has not been tried on a Galaxy XR.
