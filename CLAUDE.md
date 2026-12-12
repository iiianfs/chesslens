# ChessLens

Static React 19 + Vite + TypeScript app: imports Lichess / Chess.com games, analyses them with Stockfish 19 (WebAssembly) in the browser, and turns mistakes into exercises. No backend. GPL-3.0-or-later (see LICENSE, NOTICE.md).

## Commands

- `npm install` once (Node >= 20.19, see `.node-version`).
- `npm run dev` starts Vite (add `-- --port 5199 --strictPort` to reuse the port the browser already has data for: games and evaluations live in that origin's IndexedDB / localStorage).
- `npm run build` type-checks (`tsc -b`) and builds to `dist/`.
- `npm run lint` runs oxlint. It must stay at zero warnings; `public/engine/**` (vendored Stockfish, minified) is ignored on purpose.

Before calling a change done: `npm run lint`, `npm run build`, and look at the screen at 390px and 1440px wide.

## Layout

- `src/lib/` holds the logic: fetching, engine, analysis, stats, insights, training, opening guide. Pages only read from it.
- `src/pages/` holds one file per route (hash router: `#/overview`, `#/games`, `#/game/<id>`, `#/board`, `#/openings`, `#/phases`, `#/activity`, `#/train`, `#/train/<mode>`). `Landing.tsx` shows when no player is loaded.
- `src/components/`:
  - `ui.tsx` holds the shared components.
  - `Board.tsx` holds the interactive `Board` (Lichess board colours, last-move, check and destination marks, chessground arrow colours) and the static `MiniBoard` thumbnail.
  - `helpers.ts` holds the non-component exports: `useRoute`, `go`, `CLASS_META`, `CLASS_ORDER`, `tok`, `tint`, `squareHighlight`, `accColor`, the `fmt*` formatters and `uciToSan`. Keep non-component exports out of `.tsx` files, or oxlint's fast-refresh rule fires.
- Styles:
  - `src/tokens.css` holds every colour, font and size token. Use tokens; never a literal colour in a rule.
  - `src/base.css` holds the resets.
  - `src/index.css` is only the Hallmark stamp plus `@import`s of `src/styles/*.css`, one file per area (shell, surfaces, controls, tables, review, training, landing, openings, ...). Some pages import their own sheet (`overview.css`, `games.css`, `phases.css`, `activity.css`, `data.css`).
- Phone layout: under 60rem the sidebar becomes a bottom tab bar plus a "More" sheet (`App.tsx`, `styles/responsive.css`). Pages reserve bottom padding for it.

## Design

The look was built with the Hallmark skill (dark warm "Rim" theme, one orange accent), then given a chess-book voice: Fraunces for page and section titles and the wordmark, Switzer for body text and card titles (h3), Geist Mono for figures; a walnut paper and a faint board pattern under the lamp at the top of each page. The stamp at the top of `src/index.css` records the decisions. The rules the redesign followed:

- Colour comes from data: results, move classes, accuracy.
- Real positions (`MiniBoard`) stand in for descriptions.
- No eyebrows, stripe cards, tag pills or stat-card rows.
- `transform` and `opacity` motion only, with reduced-motion fallbacks.
- Arrows on the big board are drawn by `BoardArrows` in `Board.tsx`, not by react-chessboard (which keeps only hand-drawn arrows). Use the named tokens `--arrow-best`, `--arrow-engine`, `--arrow-bad`, `--arrow-hint`; `opacity` and `weight` on a `BoardArrow` show confidence and alternative lines.

For a Hallmark pass, name it (`/hallmark audit src` or `/hallmark redesign ...`); `.hallmark/` (git-ignored) holds its log.

The Openings page (study guide + drill, `lib/openingGuide.ts`) follows the same system: an open ruled list, a figures band, rule-separated sections, one tinted callout.

## Deploy

Hosted on Cloudflare at chesslensgbac.ianfrancosalas07.workers.dev; `main` on github.com/iiianfs/chesslens is what ships. `vite.config.ts` uses `base: './'`, so the build also works under a sub-path.
