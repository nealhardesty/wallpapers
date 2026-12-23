### 10.43 Snow Globe (`snow-globe`, owner request, 2026-11-24)

The owner, picking it from a list of ideas: "the snow globe … be creative.
be whimsical. make it configurable. make it fun. bonus if there are cats
involved. go above and beyond." Painted, not vector (the owner's
"realistic" is a painted, lit look): it borrows §10.41's method. Reworked
at the owner's asking on 2026-11-25 (a solid turntable, the lights, the
black background) and 2026-12-10 (the twelve dioramas, the cats, the
glass; `configVersion: 2`).

**The picture.** A snow globe on its base on a windowsill, the
mantelpiece or a desk by bookshelves (`room`), or alone on black with a
faint reflection (`background: black`: no room, cat or candle). Behind the
sill a window with frost in its panes, curtains, and snow coming down over
hills and a village's lights. Beside the globe: a candle, a steaming mug of
cocoa and pine sprigs (`props`), a little lit Christmas tree in December
(`deskTree`), a string of lights round the window (`windowLights`, off by
default), and one of the owner's cats. `mood` is the light: candlelit
night, sunset, twilight or a blizzard outside.

**The scenes** (`SCENES`, twelve; `SCENE_META` gives each its plaque, sky,
flakes, tune and what a tap says): `viaduct` (a stone viaduct with a lit
steam train and a tunnel), `dragon` (a ruined tower, a hoard, a dragon that
breathes, wakes and puffs sparks), `observatory` (a crooked spire, stained
glass, an owl, a spinning brass orrery), `onsen` (a pagoda, a steaming
spring, a bathing monkey, lanterns), `ship` (a pitching galleon, a
lighthouse and its beam, a whale's fluke), `hollow` (an oak with a round
door, toadstools, acorn lanterns), `moon` (a brass rocket, a cat in a
bubble helmet, planets), `market` (a carousel, stalls, skaters, a
balloon), `catbakery` (a striped awning, a cat asleep on the roof, fish
street lamps), `village`, `gingerbread` (a peppermint windmill) and
`tree`. *By the date* (the default, `sceneFor`) is the tree from 24 to 26
December, five Christmas ones in turn before that (`ADVENT`), and the rest
of the year a different one each day (`YEAR`, all but the tree). The ids
of the first version's scenes, still in people's saved settings, map to
these (`LEGACY_SCENES`).

**The method** (`globe-art.js`). Every part is an underpainting first:
shapes filled in their colour and lit (the candle warm from its side, the
window cool from above, a shadow side away from both). Then brushwork over
it, broad to fine on a jittered grid, each stroke taking the colour under
its middle and running along the form (or a given direction: level on the
sill, along the fur on the cat) until that colour changes by more than a
tolerance or the shape ends (`SnowGlobeLogic.run`), with a ridge of lighter
paint down one side of the broad ones and the canvas's weave over the room.
It is a generator: the manager runs it six milliseconds a frame (forty for
a thumbnail), so the first frame is the underpainting and the strokes
arrive over it, the globe's contents and the cat first, the room and the
night last. No pixel is read after the bake. The bake is capped at 0.8,
1.4 or 2.5 million pixels by tier (`SNOW_GLOBE_CAP`).

**The turntable is solid, not 2D warping** (`globe-models.js`). Each kind
is built once as solids in its own frame: a house is its walls and roof
slopes, each a painted texture laid on its face by an affine transform
(exact for a flat face without perspective), shaded by how the face meets
the light, faces that look away left out; ellipsoids are a painted ball
sprite taken through the 2×2 matrix of the ellipse the solid is seen as
(`ellipseOf`, the symmetric root, so the ball's light doesn't turn);
boxes, cylinders, cones and domes likewise. Symmetrical things (a fir)
stay painted sprites. `view`, `at`, `facing` and `world` turn and stand
each point; things are sorted by depth, so one passes behind another. The
floor's top is painted from above and laid down squashed and turned, so
paths and water go round with what stands on them; its light stays where
the candle is. Movers head along their own length. Pointer or device tilt
shifts the view a little (`parallax`).

**The glass and the water.** What is seen through the water is the room
behind the globe, upside down and magnified (a ball of water is a strong
lens), dark and soft, under the scene's own sky, baked once. The scene is
drawn into its own canvas; on the screen it is clipped to the glass and
redrawn five times in rings toward the rim, each a little smaller, so it
squeezes toward the edge as a water ball bends it (the `refraction`
effect, shed below Medium). Over it, baked: the rim's darkening, the window
(or, on black, a studio's soft boxes) caught in the curve, the candle's
highlight. A bright spot of focused light lies on the sill. A trapped air
bubble at the crown sloshes and splits when shaken (`airBubble`), and a
glow rises from the collar (`uplight`), which also warms flakes passing lit
windows.

**The snow** (`makeSim`, `shake`, `swirl`, `step`). Flakes in globe units
(radius 1), each suspended or settled, on the ground or on one of the
scene's things; settled and suspended always add up to the flakes there are
(a test checks the books after every kind of step). A shake stirs the
water: a slosh that dies in half a second, a few eddies lasting several
seconds, and turbulence (the curl of a drifting field of sines, so it
stirs without gathering) dying over a fifth of the settling time. The
flakes take the water's speed with drag and sink at their own pace, big
ones faster, and settle where they meet the floor or a roof. Sinking is
scaled so the last is down within about twice *Settles in* at 10, 30 or
120 fps. A shake lifts as much of what lies as it is hard, the roofs first.
Dragging round the globe spins a vortex. Lying snow shows as a whiter
ground and fresh snow on each thing, as deep as has settled there. Flakes
are soft, six-armed or clumps, with glitter as tumbling sequins that flash
face on; `flakes` picks what is in the water, or matches it to the scene
(petals, stardust and moons, embers, fireflies).

**The music box** (`musicBox`, `wind`, `musicStep`, `notesDue`). A tap on
the base winds it: the scene turns (*While it plays*, *Slowly, always* or
*Never*) and a tune plays for *One winding plays for* seconds, slowing as
the spring runs down, the turntable with it. Eight tunes: four carols in the
public domain and four of our own; by default the scene's own first, then
each in turn. Each note sends a gold ♪ up from the base; with *Sound* on
(off by default) each is plucked in WebAudio, after the first tap or click,
with a ratchet for the winding and a tink for a tap on the glass. The tune
keeps time at any frame rate. On Christmas Eve and Day it is already
playing. What goes round in a scene goes faster while it plays. The key
turns about its own level axis, and a window in the base shows the pinned
drum and the scene's name (`musicWindow`).

**The cat** (`CATS`, `makeCat`, `catStep`). One of the nine named cats in
its own coat, or a different one each day (the default), or none; each has
its own weights for mischief, sleep and peeking. Three poses (sitting, a
loaf, curled up; `catPose`) with the near fore leg, head and tail apart.
Its states: sit, watch (moving snow catches its eye whatever it was
doing), groom, a slow blink, sleep, tap (a nudge that stirs the snow), bat
(a swipe that shakes it), purr (a tap on the cat is a stroke) and peek: it
slips behind and looks through the water, magnified. *Mischief* is how
often it interferes. When the snow has all lain still for *After* minutes,
the cat shakes the globe (*Who shakes it when it's still*: the cat, the
globe itself, or nobody). 
- The head is one `Path2D` filled nonzero, so every piece of it must wind
  the same way: an ear traced the other way cuts a hole where it overlaps
  the skull (`area` checks; a test holds it).
- The tail is one tapered stroke (`tailLine`), drawn part behind the body
  and part in front of the paws. As dabs along a curve it read as beads
  passing under a hovering cat.

**The hands.** A drag shakes it as hard as it was quick and far; the globe
follows the hand a little, rocks and springs back. A tap on the base winds
it; on the glass, a knock, ripples and the scene's own reaction; on the
cat, a stroke. *Interactive hands* off ignores touch (a mouse still works),
for Android's home screens.

**Keys.** S shake, W wind, B the cat swipes it, P the cat peeks, N the
next scene (saved; all twelve).

**Cost.** The scene's canvas is redrawn while snow is in the water, the
turntable turns, the view shifts, or a scene with live parts
(`LIVE_SCENES`, nine of the twelve) has its *Interior magic* on. At rest
(`restWait`) the stage is asked for fourteen frames a second (a candle, the
snow outside, twinkling lights, a live scene, a cat awake), four with only
a sleeping cat, and next to none with nothing at all. `restWait` gives a
wait, because `host.idleUntil` takes a duration: passing it a clock reading
once froze the globe for as long as the page had been open, so `wp.test`
fails any wallpaper that does. Bench (4× throttle, a phone): Low 21.1%,
Medium 29.0%, High 53.0%; the first version, with simpler scenes, was 6.7,
11.0 and 18.8.

**Tests.** Unit (`tools/tests/snow-globe.test.mjs`, 13): the layout; the
books balance through shakes and steps; settling at 10, 30 and 120 fps;
snow on the roofs, shed first; more or fewer flakes; the music box; the
cat's states; thirty simulated minutes at rest with frames still coming;
the scene and the cat by the date; the solid turntable; the head and tail;
a stroke's run; the bubble, the vortex, the parallax and the peek. Smoke
(`tools/smoke/checks/snow-globe.mjs`): snow on frame one and the brushwork
finishing; a drag, settling and the pace at rest (also as if the page had
been open twenty minutes); the base, a tap in the glass, the cat, P and B;
almost no frames with nothing moving; Christmas Eve; N through every scene;
the sunset mood; the lights at rest; on black, no cat or room and the
corner black.

**Not verified:** on a real phone; the sound (headless Chrome is muted);
whether the cat's tap reads as touching the glass at every size (it is
aimed, not measured).
