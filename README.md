# PathFinder

Draw a map, watch pathfinding algorithms explore it, and race two of them side by side.

## What it does

- **11 algorithms:** A*, Dijkstra, breadth-first, greedy, depth-first, Weighted A*, Bidirectional A*, IDA*, Beam search, Jump Point Search and Theta*.
- **Terrain with costs:** grass, sand, swamp, water and impassable ridges, plus up to 14 waypoints visited in your order or the best one.
- **Playback:** play, pause, scrub or step through a search with its pseudocode highlighted, and inspect what it knew about any cell.
- **Hands-on tutorial:** eight short steps on a practice map, offered on the first visit and always available under Help.
- **Live re-routing:** after a run, draw or drag a pin and the route updates at once.
- **Five map generators,** undo and redo, light and dark themes, touch support and autosave.

## Run it

```
npm install
npm run dev
```

`npm test` runs the test suite, `npm run lint` the linter, and `npm run build` makes a production build in `dist`.

## How it is organised

| Folder | Contents |
|---|---|
| `src/core` | Map model, generators, undo history, autosave |
| `src/engine` | Algorithms, step recording, waypoint ordering, the background worker |
| `src/render` | Canvas drawing and colour palettes |
| `src/ui` | React components |
| `legacy` | The original Pygame version, for reference |

Every algorithm reports its steps through one `Recorder` interface. To add one, write a `SearchFn` in `src/engine/algorithms` and list it in `src/engine/registry.ts`; playback, stats, racing and the tests pick it up from there.

Search times are the median of several runs without recording or drawing. Algorithms that promise the cheapest route are tested against Dijkstra on random maps.
