# Hatchling

A WebXR mixed reality game for first-time headset users (Meta Quest 3 and Samsung Galaxy XR). The first time through takes 3-4 minutes. After that,
players choose what to do from a menu that grows on the tree for as long as they like.

- `main.js`: the whole game. Settings such as grasshopper and star counts are at the top.
- `build.mjs`: bundles everything into one file, `index.html`.
- `index.html`: the built page that GitHub Pages serves. Don't edit it by hand; change `main.js` and rebuild.
- `manifest.webmanifest` and `icons/`: the name and pictures for headset menus, bookmarks and shared links. `icon-512.png` has the egg and the name,
  `icon-round-512.png` only the egg (for menus that cut out a circle), and `tile.png` is the wide version.

Build: `npm install`, then `npm run build`. Commit both `main.js` and the
rebuilt `index.html`. The page needs HTTPS to start in a headset.

Design rules: no accounts, nothing saved on the headset (an owl's link holds everything needed to bring it back), playable one-handed and seated, hands and
controllers both supported, one new action taught per step, no artificial movement.

Order of play: warm the egg, feed the owl, ring the bell to call it to your hand, hang stars, hide-and-seek, victory flight. Then the owl is grown and a Menu sign
appears. In between activities the owl can be petted, and it comes when it is called.

Played before?: while the egg waits, a green sign beside it lets returning players skip ahead. The egg hatches, the owl grows up at once and the menu opens. It
gives no stamps. A beam has to rest on the sign for a moment before a squeeze or pinch counts, so nobody skips by accident.

Calling the owl: a small bell hangs beside the stump. Touch it, or point at it and squeeze or pinch. The owl then looks out for a hand for ten seconds
(`CALL_SECONDS`). Without the bell it never lands on a hand in between games. With bare hands, hold one hand out open with the palm up, and the owl sits in it.
Turning the hand over or lowering it sends the owl back to the nest. With a controller, hold it up and still for a moment; squeezing any button or lowering it
sends the owl back. Ringing the bell again also sends it home. The first landing teaches the bell. The bell is only there when it works. When a game brings
the owl to the player (hide and seek, the night hunt, fetch, the end of Copycat), it comes without the bell. Any hand that is held up will do after a few
seconds (`PATIENCE`), so nobody gets stuck. Headsets sometimes report a hand where there is none, so the owl only goes to a hand
that has been there for a moment, is roughly in view and makes sense (`doubt` and `callable` in `main.js`).

Leaving the headset view: the owl waits in its nest for ten minutes (`WAITS`), and the start page offers to keep playing. This is only kept while the page is
open. In Wolvic on a Quest, pinching with the left palm toward the face is the Back gesture, which leaves the headset view. A page can't change that.

Pointers: whenever pointing does something (stars, the night hunt, the bell and the menu), a short beam comes from the hand, with a dot where it lands. It is faint
while aimed at nothing in particular and fades close to a surface, where touching works better.

Hands that can't be the player's are ignored: farther than an arm's reach from the headset (`REACH`), with impossible finger positions, or jumping around.

The menu: a small red Menu sign hangs from a twig beside the stump. Poke it, point at it and squeeze or pinch, or press B or Y on a controller (again to close
it). A branch grows on each side of the owl with a sign for every activity, and a worm comes out beside one they haven't tried and suggests it. The owl and the nest
stay in view. The branches grow toward the player, also from behind the nest. For a player who has turned away, the caption and a trail of sparkles lead back to
the nest. The menu also opens by itself after the victory flight if nobody touches it, and after each finished game. One activity is out at a time:

- Dress up: branches with hats and a scarf grow beside the nest.
- Fetch: a shelf with a toy mouse.
- Night hunt: a window onto a moonlit meadow.
- Hide and seek: the same game with `HIDES_AGAIN` rounds, five trees and a new order every time. From the second round on, the player's eyes close for about two
  seconds while the owl hides (the room stays faintly visible), and then it can only be heard for a few seconds before it peeks out (`HIDDEN_SECONDS`).
- Stars: the same game with `STARS_AGAIN` stars.
- Copycat: first the owl copies the player, then the player repeats what the owl does, with one more move in each of five rounds (`COPIES`). The moves are tilting
  the head left or right, looking up and raising a hand, each with its own note. After a mistake the owl shows the moves again, and after a second one they do
  them together. It doesn't matter whether players mirror the owl or not: their first tilt decides which way is left. Without hands to raise there are three moves.
- New egg: asks first. Keep playing hangs where New egg was, so pressing twice by accident doesn't restart. No answer also means keep playing.

Opening the menu during a game doesn't stop it; the sign of that game then says Stop playing. Until the owl is grown there is no menu, and B and Y grab things like every other button.

Stamps: each activity gets a stamp the first time (the stars and hide-and-seek of the first time through count). All six earn the crown.

Dressing up: a party hat, a top hat, a flower crown, a wizard hat, a chef's hat and a scarf. Pick one up and bring it to the owl. It wears one hat at a time,
plus the scarf. Lift one off to take it away. The owl keeps its clothes on during other activities, and everything goes back when the game restarts. One of the
five hats is each owl's secret favorite: the owl twirls when it gets that one.

Earned hats: three more appear on their own twigs. The owl gets a graduation cap once it has brought the toy mouse twice (`FETCHES`), a detective hat after
a night hunt with at least one catch, and a crown for all six stamps. They are never the favorite. They go away with a new egg, like the stamps, and an
owl's link doesn't remember them.

Fetch: a squeaky toy mouse sits on the shelf. Grab it, swing and let go. The player chooses the direction
and roughly how far; the game keeps it on the floor within `TOSS_FAR` meters, clear of the stump and never behind the
player. The owl brings it to a held-out hand, or back to the nest. Squeezing with the owl on your hand takes the mouse
for another toss. With one bare hand, take it from the owl's beak in the nest. A quick squeeze only makes it squeak. While the owl has the mouse, a hand near its beak is offered
the mouse; petting works on its head and back.

Night hunt: this puts everything else away, darkens the room a little and opens a round window onto
a moonlit meadow. Something rustles in the grass; the player listens, points at it and squeezes, pinches or taps, and the owl flies through the
window, catches it and brings it to a held-out hand. After three catches (`HUNTS`) the sun comes up and the window closes. All done
ends it early. The owl can be petted whenever it sits still, also at sunrise, and it stays on the player's hand when the hunt ends. It works with one hand: the hand the owl sits on can point too.
Nobody can lose or get stuck: a wrong guess gets another
rustle, fireflies gather over the spot after a few seconds, and in the end the owl goes by itself. The meadow is real 3D scenery that is only drawn where it is seen through
the opening (`clipped` and `SEE` in `main.js`). Hiding places are in `SPOTS`, and the cricket, moth and beetle in `PREY`.

In the nest the owl keeps facing the same way, so players can walk around it. Its head follows them as far as it
can turn. Any squeeze, pinch or tap, or petting it, makes it turn to face the player.

Smoothness: browsers that offer the controls (such as Meta's) are asked for 90 pictures a second, and the game steps down if
the headset can't keep up (`PACES` in `main.js`). Wolvic (both its Firefox-based and Chromium versions) offers no such
controls and runs a Quest 3 at 90, so there the game draws a smaller picture (`EASY_SIZE`). Where edge smoothing would be costly with
the newer WebXR layers, as in Wolvic's Chromium version, the game uses the older kind of layer (see the top of `main.js`). Add `?fps` to the page's address to see the rate, the share of late pictures and the game's
own working time above the caption, any hands that were ignored and why, and what last called the owl. It also adds a one-minute smoothness test to the start page; the results stay on that page.

Captions stay over the nest, or over the window during a night hunt. Players who have turned away get the caption in front of them once they stop turning.

Owl links: every owl has a five-character code that the page adds to its address, such as `?owl=K7RFX`. It stands for the owl's color, name and favorite hat,
so bookmarking or sharing the address brings back the same owl, as an egg. After playing, the start page lists links to the owls raised since the page was opened.
A new code is made when the page is opened without one, and by New egg, 90 idle seconds in free play, or Start with a new egg on the
start page. So for a new visitor, open the plain address, without `?owl=`.

Owl colors: each new egg gets the next color in a shuffled order, and the egg's spots hint at it. The
list is `OWL_COLORS` at the top of `main.js`, next to the toy mouse colors (`TOY_COLORS`) and the owl names (`NAMES_A`, `NAMES_B`). Add new colors and names at
the end of their lists. Removing or moving one changes owls that people already have links to. The same goes for `FAVORITES`, the hats that can be a favorite.

Headsets: the game asks for hand tracking and also works with controllers. On Galaxy XR, use Chrome and
choose Allow when it asks about the room and hands. If hand tracking is refused, the game falls back to
aiming and pinching. AR on Android phones works in Chrome but is not a priority.

Libraries: the only one in the game is three.js (MIT license; its notice is kept inside `index.html`). esbuild (MIT) is only used for building. The models,
sounds and pictures are all made by the code in this repository, and the text uses the headset's own font.
