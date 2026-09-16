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
