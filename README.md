# logical-forms

Procedural art built from **logical shapes**. A shape is described by what it
is (a circle, a band of some thickness along a path, a band with gaps), not
by polygons or pixels. Pixels and vector paths are only made at the end, when
a picture is exported.

The central idea: any shape's outline can be pushed outward and become the
path of a new shape. Doing that repeatedly fills a canvas with nested rings,
and each ring can follow its own rules.

![Nested rings, iteration 18](iterations/018/nested.png)

![Layered compositions, iteration 22](iterations/022/sheet.png)

![Colonies, iteration 25](iterations/025/a-together.png)

## Resuming the Claude session

This project is being developed in one long Claude Code session.

- **Session id:** `00162378-27d4-49f5-985e-0702f45be4fc`
- **Start in this folder:** `/Users/jwhiting/Desktop` (the session was
  started there, not in this repo, and resuming looks it up by folder)

```sh
cd /Users/jwhiting/Desktop
claude --resume 00162378-27d4-49f5-985e-0702f45be4fc
```

If that session cannot be resumed, a fresh session started anywhere can pick
the work up from this repo: `CLAUDE.md` holds the working procedure,
`JOURNAL.md` the story so far, and `iterations/` the full record.

## Running it

Needs Node 24 or later. There are no dependencies to install.

```sh
npm run nested    # the piece        -> out/nested.png, out/nested.svg
npm run gallery   # reference sheet  -> out/gallery.png, out/gallery.svg
npm run explorations   # twelve varied studies -> out/explorations.png, .svg
```

To make a movie (needs ffmpeg), where a time value drives a setting of the
piece (currently the turn per dotted ring, 0 to 60 degrees and back):

```sh
FRAMES=360 FPS=24 SIZE=720 JOBS=8 NAME=turn node examples/animate.ts   # -> out/turn.mp4
```

Frames render eight at a time; allow about 15 seconds per frame overall.

The piece takes about 100 seconds to render. Options, set in the
environment:

| Option | Effect |
|---|---|
| `HEAL=0` | Switch crease healing off (about 35 seconds) |
| `CLOSEUP="cx,cy,half"` | Render only that window, enlarged, to `out/closeup.png` |
| `LAYERS=n` | Stop after n rings |
| `SWELL=n` | Extra thickness at the centre of a dense region (default 18) |
| `APEX=n` | Size of the apex dot, as a multiple of the thickness around it (default 2) |

## Layout

| Path | What it is |
|---|---|
| `src/curve.ts` | Closed paths: circles, polygons, traced outlines, and `bump` |
| `src/form.ts` | Shapes on paths: `fill`, `stroke` (thickness, gaps, caps), patterns such as `rhythm` |
| `src/contour.ts` | Tracing a shape's outline and expanding it; crease measuring and healing |
| `src/render.ts` | PNG and SVG export |
| `examples/nested.ts` | **The piece**: the current iteration of the artwork |
| `examples/gallery.ts` | A reference sheet of the basic shapes |
| `examples/explorations.ts` | A second sheet: twelve varied studies of what the mechanics can do |
| `examples/study-set.ts` | Five compositions from one kit of layer styles (iterations 21 and 22) |
| `examples/kit.ts` | The layer styles shared by the compositions and the colonies |
| `examples/colonies.ts` | Colonies on a dish, first rule (iteration 23) |
| `examples/colonies-grown.ts` | Colonies grown together, three rules (iterations 24 and 25) |
| `examples/study-layers.ts` | A compositional study layering four of those styles, told apart by colour |
| `iterations/` | The record of every iteration (see below) |
| `deck/index.html` | A slide deck about the project. Run `node web/serve.ts` and open `http://localhost:8377/deck/` (its last slide is the live playground, which needs the server); arrow keys move, F is full screen, N shows speaker notes |
| `src/gpu.ts`, `web/` | The GPU version: grows and draws a dish in a browser (WebGL2), with a panel of sliders for its settings. Run `node web/serve.ts` and open `http://localhost:8377/web/` |
| `JOURNAL.md` | The story of the work in order, one entry per iteration |
| `CLAUDE.md` | Working procedure for Claude |

## Iterations

The work advances in numbered iterations, each a conceptual step. Any of
them can be referred to by number at any time.

- `iterations/INDEX.md` lists them all with their parents.
- `iterations/NNN/notes.md` records what changed, why, and what was observed.
- `iterations/NNN/nested.png` is the render at that iteration.
- The git tag `iter-N` holds the full code at that iteration, so
  `git show iter-12:examples/nested.ts` shows the piece as it was at 12.

## Three lines of work

- **Nested rings** (iterations 1 to 18, `examples/nested.ts`), described
  below.
- **Layered compositions** (iterations 19 onward): a kit of styles (flower,
  keystone, necklace, sunburst, pinwheel, line) stacked in any order on a
  seed, each composition with its own palette. `node examples/study-set.ts` renders the current set of
  five; `PICK=c` renders one.

- **Colonies** (iterations 23 onward): several such compositions grown
  together on a round dish, each with its own ground colour, stopping where
  they meet. `MODE=together PICK=a node examples/colonies-grown.ts`
  (`MODE` is `straight`, `arrival` or `together`; `PICK` is a dish, a to e).

## The nested-rings piece as it stands (iteration 18)

- It starts from a circle. Each ring follows the expanded outline of the
  ring before it.
- Rings alternate. A **dotted ring** has two regions of dense interruption,
  opposite each other, where the band swells outward into one large dot.
  The ring after it is a **plain line**.
- Each dotted ring is turned 30 degrees from the last dotted ring, so the
  dots form two spiral arms.
- The tenth ring carries six semicircular bumps, 60 degrees apart.
- Gaps are only drawn; outlines follow the whole ring, so only thickness and
  bumps are passed outward.
- Sharp creases that develop in the outlines are healed automatically.
