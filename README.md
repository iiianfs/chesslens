# ChessLens

A web app for getting better at chess by analysing your own **Lichess** or **Chess.com** games with Stockfish 19 (WebAssembly), entirely in the browser. There is no backend: games are fetched from the platforms' public APIs and all analysis runs on your machine.

## Features

- **Import**: load a player's games by Lichess or Chess.com username.
- **Engine analysis**: Stockfish 19 runs in the browser in Web Workers. Evaluations are cached in IndexedDB, so games already analysed are not re-analysed.
- **Overview**: score, accuracy, errors per game, rating, and a ranked list of weaknesses.
- **Games**: the list of imported games, with filters.
- **Analysis board** (per game):
  - chess.com-style move classes: brilliant, great, best, excellent, good, book, inaccuracy, mistake, miss, blunder;
  - live multi-line engine output;
  - free exploration of variations from any position;
  - retry a mistake and find the better move;
  - evaluation graph;
  - game summary with accuracy for both sides.
- **Standalone analysis board** (`#/board`): review a game from a loaded player, a pasted PGN, or a Lichess / Chess.com game link.
- **Openings**: an explorable opening tree and your repertoire.
- **Phases and clock**: how you play by game phase and under time pressure.
- **Habits**: when and how you play, and how that affects results.
- **Training**: exercises generated from your own mistakes:
  - today's review, with spaced repetition at 1, 3, 7, 14 and 30 days;
  - mix;
  - blunders;
  - punish their mistakes;
  - mates you missed;
  - opening mistakes;
  - endgame technique;
  - convert the advantage;
  - against the clock.

## Getting started

Requires Node.js and npm.

```bash
npm install
npm run dev       # start the dev server
npm run build     # type-check and build to dist/
npm run preview   # serve the production build locally
```

## Project structure

- `src/lib/fetchers.ts`: downloads and normalises games from the Lichess and Chess.com public APIs.
- `src/lib/engine.ts`: Stockfish worker pool with a position cache.
- `src/lib/analysis.ts`: win %, accuracy, move classification (including sacrifice detection), game phases.
- `src/lib/stats.ts`: aggregate statistics.
- `src/lib/insights.ts`: weakness detection and ranking.
- `src/lib/training.ts`: exercise generation and Leitner spaced repetition, stored in `localStorage`.
- `src/lib/store.ts`: global state and persistence in IndexedDB.
- `src/pages/*`: the app's screens.
- `src/tokens.css`, `src/base.css`: design tokens and base styles.
- `public/engine/`: the Stockfish 19 build (JavaScript loader and WebAssembly binary).

## Deploying

ChessLens is a static site. `npm run build` writes everything to `dist/`, which can be hosted on any static host (GitHub Pages, Netlify, Vercel, Cloudflare Pages, and so on).

The engine files in `public/engine/` are copied to `dist/engine/` by the build and must be served alongside the app. The build uses relative paths (`base: './'` in `vite.config.ts`, and the engine is loaded from `import.meta.env.BASE_URL`), so it works both at the root of a domain and under a sub-path such as a GitHub Pages project site (`user.github.io/repo/`). Routing is hash-based, so no server rewrite rules are needed.

## Licence

ChessLens is free software under the [GNU General Public License v3.0 or later](LICENSE).

## Credits and licences

ChessLens bundles the Stockfish chess engine, which is licensed under the GPL-3.0. See [NOTICE.md](NOTICE.md) for credits, upstream source links, and the licences of the engine, the other dependencies, and the fonts.
