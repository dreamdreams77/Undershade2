# Undershade — version two (the diorama)

This branch (`v2`) is a separate second version of Undershade, restyled after the reference art: a detailed miniature
diorama instead of pixel art. The gameplay, puzzles, story and sound are the same as the pixel version on `main`.

What changed in version two:

- **Characters are painted figurines** (`js/figure.js`): Wick in a rose hooded cape and quilted grey jacket with a brass lantern,
  bell and keys; the Snuffers as tall wardens in ragged dark cloaks with pale faceless masks and snuffer poles with a bell and
  hook; Mags with goggles, leather apron and a glowing piece of rose glass; Hobb with his flat cap, rope, oil jug and lantern.
  Each walks, swings its lantern, blinks and turns its head with a small procedural rig. The sprite sheets are no longer used.
- **Surfaces** (`js/hd.js`): smooth, high-resolution tileable textures with normal and roughness maps (rounded setts, dressed
  stone, slate, timber framing, planks), wet puddles that catch lamplight, leaded diamond-pane windows, painted crates and barrels.
- **Town pieces**: tapered six-sided street lanterns with finials and stone footings, stone plinths and chimney pots on the houses,
  blue-grey slate roofs, a stone bell tower with a ribbed copper dome, soft painted flames, smooth water and mist.
- **The underside** is an etching in deep plum ink on warm parchment: anti-aliased engraved lines instead of a pixel dither,
  inked edges on the walkable shadows, and the figurines printed as etched figures.
- **Look**: a lighter blue mist with warm lamp pools, a slightly closer camera, and serif type (IM Fell English SC and Alegreya).
- **Two more townsfolk with side errands**: Harmon, Hobb's lantern apprentice at the end of Lampwick Quay (find his tinderbox past
  the locked wall and take it to Hobb), and Bram the barge hand on the market quay (find his brass whistle in Ostrel's garden).
  Each errand gives a piece of shade-glass for Mags and a full lantern.
- **Story scenes**: the opening shows the town lit, then going dark lamp by lamp from the bell tower westward; the ending rings
  the bell six times while the camera pulls back across the relit town, with captions.
- **A fuller score** (`js/audio.js`): an eight-bar progression whose layers (pad, bass, music box, strings, celesta and brushes,
  horn) come in as more lamps are lit.
- Phones generate the surface textures a little smaller (`setK(3)`) so the town loads quickly.

The rest of this file describes the game itself.

# Undershade

A small playable slice of a lantern-lit miniature canal town. You play Wick, a lamplighter carrying the last lit lantern. Every lamp you light throws real shadows, and in the underside, a flat two-colour world, those shadows are solid ground. You light, move, raise and lower lamps to stretch shadows into bridges, and keep out of sight of the two Snuffers, the night wardens who put lamps out.

Lighting the great lamp opens the gate to Bellmarket, the third district. There Mags the glazier gives Wick rose glass: rose lamps throw rose shadows, which only hold you while your lantern wears rose glass, and you can change glass mid-shadow where the two colours cross. A lamp barge drifts along the market reach, and for a moment each pass its shutters throw a shadow bridge across the canal to Ostrel's garden. Ten slivers of shade-glass are hidden in the underside; Mags grinds them into lantern upgrades (a longer burn, a shadow dash, a hooded flame, a keen eye). Notes around the town and two townsfolk tell why the lamps went out. Past the bell court, the Low Ward is a flooded quarter: a sluice wheel drains or fills it, and as the water falls the floor appears and the shadows stretch across the old channel. Ostrel's clapper waits there on a plinth. With the clapper and the Bell Lamp lit, Wick climbs the tower's outside stair, kindling damp stair lamps while the Head Warden climbs after and puts each one out. The slice ends when the bell rings again; you can keep walking the relit town afterwards, and the ending card awards medals for a clean run.

**Play:** open `index.html` through any static web server (for example `python3 -m http.server`), on a computer or a phone.

**Install on Android:** served over https as the whole page (for example from GitHub Pages), Chrome offers *Install app* (or *Add to Home screen* in its menu); the game then opens full screen and works offline. `sw.js` lists every file to cache; after adding or renaming files run `python3 tools/build_sw.py v2` (bump the version; on this branch, keep the cache prefix `undershade2-` in `sw.js`) so installed copies update.

| Action | Keyboard | Touch |
|---|---|---|
| Move | WASD / arrows | Drag on the left side |
| Act (light, take, hang, lower) | E / Space | ACT |
| Sink / rise | Q | SINK / RISE |
| Change lantern glass (once you have rose glass) | G | GLASS |
| Pause (map, gentle mode, vibration) | Esc / P | II button |

## How it's built

- three.js r170 (vendored in `lib/`), no build step.
- `js/shade.js`: the shadow grid. Each lit lamp tests every cell in range against occluder boxes; a cell is underside ground when some lamp's shadow covers it and no lamp sees it. The same grid drives the water's lamplight and the underside drawing.
- `js/under.js`: the underside, a two-ink material swap with world-anchored dither.
- `js/post.js`: depth of field with a tilt-shift band, bloom, grade, a dithered ink wipe and the two-ink snap. Adapted from Lemo-Opuscar.
- `js/px.js`, `js/kit.js`, `js/fx.js`: pixel textures, town pieces and atmosphere, adapted from Lemo-Opuscar's hd-2d demo.
- `js/npc.js`: the Snuffers.
- `js/audio.js`: all sound is generated in WebAudio: canal water, a music box over a slow pad, hiss from the nearest lamps panned by position, Snuffer footsteps that get louder as they near, an FM-style bronze bell, and one low-pass that muffles everything in the underside.
- `js/feel.js`: contact shadows, dust, sparks, moths, the sink ring, pickups and the closing sky lanterns.
- Progress saves in the browser (`localStorage`), so Continue picks up at the last checkpoint.
- `tools/wick.py`, `tools/snuffer.py`, `tools/townsfolk.py`: the pixel version's sprite sheets (not used in version two), drawn with EmberCrown's Ember art toolkit (`python3 tools/wick.py <EmberCrown>/tools/ember_art .`).

Credits and licences are in `LICENSES.txt`.

### Stage one of the five ideas
- **Wick's journal** (J, the ❦ button, or the pause menu): notes found, townsfolk met, errands, shade-glass and lamps.
- **Moth swarms** gather in the plaza, the garden and the Low Ward. They chase a bright lantern and smother it; hood the lantern (C, or the Dim button) and they lose interest. A hooded lantern is harder for snuffers to see, but can't light lamps.
- **Passing rain** after the first gate: now and then a shower rolls in, the fog thickens and up to three exposed lamps near Wick gutter out. Covered lamps stay lit. Gentle mode never puts lamps out.

### Stage two: chapter two and sea-blue glass
- **Chapter two: the harbour.** After the Bell speaks, the end card offers *Chapter two: the harbour* (also in the pause menu if you kept walking). The lamp barge drops Wick on the harbour wharf past the bell tower, where the lighthouse on its rock has been dark since the frost and a ship waits out at sea.
- **Nell**, the lighthouse keeper's daughter, gives Wick **sea-blue glass**. The glass button now goes through amber, rose and sea-blue. In the underside, changing glass only works where another colour's shadow is under Wick's feet.
- **The three-colour crossing:** light the pier lamp (the crates' amber shadow) and the rose lamp by the net racks (the first mooring post's rose shadow). The old customs lamp across the water still burns sea-blue (the second post's shadow). From the pier end, sink into amber, change to rose where they cross, then to sea-blue, and rise on the lighthouse rock. Light the lighthouse to finish the chapter.
- A harbour Snuffer walks the wharf, moths gather by the net racks, and the rain still comes. The shadow puzzle's shapes live in `js/harbour-data.js`; the crossing was checked by a search over the shadow grid that only succeeds with all three glasses.

### Chapter three: the marsh
- **After the lighthouse**, the end card offers *Chapter three: the marsh* (also in the pause menu if you kept walking). When the lighthouse turned, a small blue light answered from the salt marsh past the harbour wharf. Wick goes to see who answered.
- **Corin**, the lighthouse keeper and Nell's father, is stranded on an islet in the reeds. He tells Wick about the Fen Light on its mound: lit, it shows the channel, so Nell can row in and fetch him.
- **Peat lamps** burn hot and quick: about thirty seconds (a minute in gentle mode), then they go out and their shadows with them. Your lantern can light them again.
- **The Lantern Warden** wades a drowned causeway with a pale lamp. He doesn't snuff lamps: where his light falls, shadows of every colour break, so a shadow bridge in his reach drops you back where you sank. Cross while he rests at the west end. In gentle mode he walks slower and rests longer.
- **Three crossings:** the creels' amber shadow to the islet (peat), the drying rack's rose shadow across the channel (timed against the warden), and the windpump's amber shadow out over the water, changing to the channel lamp's sea-blue shadow where they cross, to the Fen Light's mound. Light the Fen Light to end the chapter.
- The shapes live in `js/marsh-data.js` and the drawing in `js/marsh.js`. The three crossings were checked with a search over the shadow grid (each one works with the right glass, the warden's light breaks the rose crossing when he is near it, and none can be skipped).
- `js/shade.js` now keeps each lamp's shadow arrays only for the cells in its reach, which saves memory now that the grid runs out to the marsh, and supports `pale` lamps that break shadows without making any.
- Saves: the end of chapter one and two now keep your save, so Continue opens the next chapter. Continue in the marsh picks up at the landing, the islet or the east bank, whichever you reached last.
