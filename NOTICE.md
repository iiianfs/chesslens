# Notices

## Stockfish

ChessLens bundles **Stockfish 19**, in the WebAssembly build published as the `stockfish` npm package (stockfish.js, version 19.0.1, by Nathan Rugg). The files shipped with the app are:

- `public/engine/stockfish-19-lite-single.js`
- `public/engine/stockfish-19-lite-single.wasm`

They are byte-for-byte copies of the files of the same name in `node_modules/stockfish/bin/`. Their header reads "Stockfish.js 19 (c) 2026, Chess.com, LLC ... License: GPLv3", based on Stockfish by T. Romstad, M. Costalba, J. Kiiski, G. Linscott and other contributors, with neural networks by Chris Bao (sscg13).

**Licence:** GNU General Public License v3.0 (`"license": "GPL-3.0"` in the package's `package.json`). The full text ships with the engine as `public/engine/COPYING.txt`, which the build copies to `dist/engine/COPYING.txt`.

**Source code:**

- Stockfish: https://github.com/official-stockfish/Stockfish
- stockfish.js (the WebAssembly build used here): https://github.com/nmrugg/stockfish.js

### What this means

- The engine files are GPL-3.0. Anyone distributing them, including by hosting this app publicly, must make their corresponding source available under the same licence. The links above point to that source; keep them (and this notice) with any distribution. A copy of the GPL-3.0 text accompanies the files as `engine/COPYING.txt`.
- The engine runs as a separate Web Worker and talks to the app over the UCI text protocol. Whether that keeps the rest of ChessLens outside the GPL's scope, or whether the app as a whole should be distributed under GPL-3.0, is a legal question this notice does not settle.
- ChessLens itself is licensed under the GNU General Public License v3.0 or later (see [LICENSE](LICENSE)), which is compatible with the Stockfish GPL-3.0.

## Other runtime dependencies

These are bundled into the built JavaScript. Licences are as declared in each package's `package.json` in `node_modules`; each package also ships its licence text.

| Package | Version installed | Licence |
| --- | --- | --- |
| chess.js | 1.4.0 | BSD-2-Clause |
| react | 19.3.1 | MIT |
| react-dom | 19.3.1 | MIT |
| react-chessboard | 5.12.4 | MIT |
| recharts | 3.11.3 | MIT |
| lucide-react | 1.89.0 | ISC |
| idb-keyval | 6.3.0 | Apache-2.0 |

These licences require their copyright and licence notices to be kept when the code is redistributed. The current production bundle (`dist/assets/*.js`) contains no licence comments, so this file is the place where those notices are kept. For full compliance, ship the licence texts too, for example as a generated third-party licences file next to the bundle.

## Fonts

The fonts are not bundled; `index.html` loads them at runtime from their providers' CDNs.

- **Switzer**, by the Indian Type Foundry, served from Fontshare (`api.fontshare.com`). It is distributed under the Fontshare free font licence (ITF Free Font License), which allows free personal and commercial use. Check the current terms at https://www.fontshare.com before relying on them.
- **Geist Mono**, by Vercel, served from Google Fonts (`fonts.googleapis.com`). It is licensed under the SIL Open Font License 1.1.

Loading fonts from these CDNs means visitors' browsers contact Fontshare and Google when the page loads.

## Data sources

Games are fetched in the browser from the public Lichess API (`lichess.org/api`) and the Chess.com published-data API (`api.chess.com/pub`). ChessLens is not affiliated with or endorsed by Lichess, Chess.com or the Stockfish project.

## Board and pieces

- The pieces are the "cburnett" set by Colin M.L. Burnett (the set Lichess uses by default), as bundled in react-chessboard. The original artwork is published on Wikimedia Commons under GPL / GFDL / CC BY-SA 3.0.
- The board colours (#f0d9b5 / #b58863) and the square highlights follow Lichess's "brown" theme and its chessground board, so the board looks familiar to Lichess players. ChessLens is not affiliated with Lichess or Chess.com.
