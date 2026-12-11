# logical-forms

Procedural art from logical shapes: curves, forms built on them, and contours
derived from forms. Zero dependencies; Node 24 runs the TypeScript directly.

- `src/` is the framework (curve, form, contour, render).
- `examples/nested.ts` is the main piece: nested rings (iterations 1 to 18).
- `examples/explorations.ts`, `study-layers.ts`, `study-set.ts` are a second
  line of work (iterations 19 onward): layered compositions from a kit of
  styles.
- `examples/gallery.ts` is a reference sheet of the basic forms.
- `npm run nested` / `npm run gallery` render into `out/` (not tracked).

## Iterations

The work advances in numbered conceptual iterations. The user refers to them
by number ("back on iteration 10...") and that must resolve reliably.

Each iteration N has three things, all created together:

1. `iterations/NNN/notes.md`: what changed, why, what was observed, and its
   genealogy in the frontmatter (`parents`, plus `borrows` when an aspect of an
   older iteration is brought in).
2. `iterations/NNN/nested.png`: the render of the piece at that iteration.
3. A git commit tagged `iter-N` holding the full code at that iteration.

`iterations/INDEX.md` has one line per iteration for quick lookup.

To make iteration N:

1. Read `iterations/INDEX.md` to find the latest number; N is one more.
2. Change the piece and/or framework, then `npm run nested`.
3. Copy `out/nested.png` to `iterations/NNN/nested.png`.
4. Write `iterations/NNN/notes.md` and add a line to `iterations/INDEX.md`.
5. Add a short entry to `JOURNAL.md` and update its "Where things stand"
   section; update the image and "The piece as it stands" in `README.md`.
6. Commit everything as `Iteration N: <title>` and tag it `iter-N`.

To look at or borrow from iteration K: read `iterations/KKK/notes.md`, view
`iterations/KKK/nested.png`, and get its code with
`git show iter-K:examples/nested.ts` (or any other path). When an iteration
combines lines, list every source under `parents` / `borrows` and say in the
notes which aspect came from which.

There is more than one line of work, so each iteration's notes name its
`piece` (the example file it is about) and its `render` file(s) in the
frontmatter. An iteration may have several renders (21 has five); copy each
into `iterations/NNN/`. Run the piece named, not always `npm run nested`.

Genealogy is conceptual, not just "the one before": `parents` are the
iterations this one develops, `borrows` are older iterations an idea was
taken from, and the notes say which idea came from where. A new line with
no parent has `parents: []`.

A new iteration is a new conceptual step the user asks for, not every code
edit. Fixes to an iteration that has not been moved on from can amend it.
