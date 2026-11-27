# TS Generative Art

Personal generative sketches made with :

- Fragment
- Typescript
- Three
- p5js
- WebGL

## Setup

```sh
bun install
```

## Dev

```sh
bun dev {sketch-name}
bun dev {sketch-name} --port 3010
```

### ASCII Photo Mosaic

```sh
bun dev ascii-mosaic
```

A mosaic of tall rectangular cells, each with a palette background and a
letter or graphic symbol. Start with generated liquid blobs or click `upload photo`
to use a local image. Both sources fill the canvas inside a regular white border.
`border width` sets its size in pixels (default 20; 0 removes it). Photos are
center-cropped to fit without stretching and stay in your browser.
`grid columns` controls detail; `palette mode` switches between one or two accent
families plus black/white and the full palette from `lib/palettes.ts`.
`texture intensity` controls glyph contrast and random color variation, from quiet
at 0% to the original bold texture at 100%. Every cell still contains a mark.
`glyph style` selects mixed marks, typography, binary digits, or geometric shapes;
both controls work with blobs and photos.
`random all` randomizes motion amount, texture intensity, glyph style, and palette mode.
`regenerate` changes colors and marks, and also creates a new arrangement of softly
merged blobs with fresh lighting in blobs mode. Grid and palette changes keep the
current source. `animate blobs` enables drifting, swelling forms; turn it off for
a still. `blob speed` offers 0.5x, 1x, 2x, and 4x (default 1x, one cycle every eight
seconds). `motion amount` scales drift and swelling independently of speed, from
0% (still) to 200% (exaggerated), with the original motion at 100%.
Photos stay still at every speed. Use
Fragment's image export for a still, or its video export with `useDuration`
enabled and `loopCount` set to 1 for a seamless 16-second clip at any speed.
Refreshing the page requires
uploading the photo again.

### Modular Type Writer

```sh
bun dev modular-type-writer
```

A still lettering sketch using both modular fonts. Write in the `text` box, set
`cols` for the number of characters per line, and click `randomize palette` to
recolor the composition. Click outside the text box to apply edits; Shift+Enter
starts a new line. Spaces occupy cells. The
grid fits the whole text into the canvas. Letters, digits and `!,-.?` are supported;
other characters appear as `?`. Use Fragment's image export to save a still.
