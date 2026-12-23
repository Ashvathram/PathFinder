# PathFinder

Draw a map, watch pathfinding algorithms explore it, and race two of them side by side.

**[Try it live](https://ashvathram.github.io/PathFinder/)**

The live version runs entirely in your browser. Sign-in, saved maps and the daily map need the [API](https://github.com/Ashvathram/pathfinder-api), so they appear when you run both yourself.

## What it does

- **11 algorithms:** A*, Dijkstra, breadth-first, greedy, depth-first, Weighted A*, Bidirectional A*, IDA*, Beam search, Jump Point Search and Theta*.
- **7 specialist modes:**
  - *Changing maps and crowds:* D* Lite repairs its route when you draw in its way, a flow field guides a whole crowd, and Conflict-Based Search keeps a team from colliding.
  - *Robotics:* RRT and RRT* grow random trees through open space.
  - *Learning:* Q-learning and an ant colony improve with practice, with heatmaps and a progress chart.
- **Terrain with costs:** grass, sand, swamp, water and impassable ridges, plus up to 14 waypoints visited in your order or the best one.
- **Playback:** play, pause, scrub or step through a search with its pseudocode highlighted, and inspect what it knew about any cell.
- **Five lessons:** watch a search, guess what happens next, then try it on the map.
- **Benchmark:** compare the algorithms on 100 random maps, in your own browser.
- **Hands-on tutorial:** eight short steps on a practice map, offered on the first visit and always available under Help.
- **Live re-routing:** after a run, draw or drag a pin and the route updates at once.
- **Sharing:** a link holds the whole map and its settings, and any run can be saved as an image or a video.
- **Daily map:** draw your own route on the day's map, see how close it comes to the best one, and join the leaderboard.
- **History and saved maps:** the last 50 runs stay in the browser. Signing in with GitHub is optional, and keeps them and your named maps on every device.
- **Five map generators,** undo and redo, light and dark themes, touch support, full keyboard control and autosave.

## Run it

```
npm install
npm run dev
```

Accounts and the daily map need the [API](https://github.com/Ashvathram/pathfinder-api) running as well. Everything else works without it.

`npm test` runs the test suite, `npm run lint` the linter, and `npm run build` makes a production build in `dist`.

## How it is organised

| Folder | Contents |
|---|---|
| `src/core` | Map model, generators, undo history, autosave |
| `src/engine` | Algorithms, step recording, waypoint ordering, the background worker |
| `src/labs` | The specialist modes: their algorithms, settings and narration |
| `src/render` | Canvas drawing and colour palettes |
| `src/share` | Share links, image and video export |
| `src/account` | Talking to the API, sign-in, history and saved maps |
| `src/daily` | Drawing a route by hand |
| `src/pages` | Landing page, lessons and benchmark; `App.tsx` is the map page |
| `src/lessons` | What each lesson says. Its tests check that every claim is true |
| `src/bench` | Scoring for the benchmark |
| `src/ui` | React components |
| `legacy` | The original Pygame version, for reference |

Every algorithm reports its steps through one `Recorder` interface. To add one, write a `SearchFn` in `src/engine/algorithms` and list it in `src/engine/registry.ts`; playback, stats, racing and the tests pick it up from there.

Specialist modes each return their own kind of recording. They are listed in `src/labs/catalogue.ts`, described in `describe.ts` and drawn by `src/render/drawLab.ts`. The same seed always gives the same run.

Search times are the median of several runs without recording or drawing. Algorithms that promise the cheapest route are tested against Dijkstra on random maps.

## Put it online

Every push to `main` is tested and published to GitHub Pages by `.github/workflows/pages.yml`. That build sets `VITE_SERVER=off`, which hides everything that needs the API.

To host the full version instead, `render.yaml` sets the web app up as a free static site on Render and passes `/api` on to the API. Deploy the API first; its readme has the steps.
