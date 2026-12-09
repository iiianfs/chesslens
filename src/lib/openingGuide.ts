import type { Color, Game } from './types'

export interface OpeningGuide {
  id: string
  name: string
  /** words that identify the opening in Lichess / Chess.com opening names */
  match: string[]
  /** the side that chooses this opening */
  side: Color | 'both'
  /** a standard main line in SAN, from the starting position */
  line: string[]
  ideas: string[]
  /** a trap or habit worth knowing, when there is a classic one */
  watch?: string
}

/**
 * A small hand-written library of common openings. Lines are mainstream theory, kept short
 * (to about move 6 to 8) so they can be memorised; ideas are the plans, not move lists.
 */
export const GUIDES: OpeningGuide[] = [
  {
    id: 'italian',
    name: 'Italian Game',
    match: ['italian', 'giuoco piano', 'giuoco'],
    side: 'white',
    line: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd3', 'd6', 'O-O', 'O-O'],
    ideas: [
      'The bishop on c4 aims at f7, the square only the black king defends.',
      'c3 prepares d4 to take the centre; in the slow d3 lines White regroups with Re1 and Nbd2-f1-g3.',
      'Black develops quickly, castles, and hits back with ...d5 once it is safe.',
    ],
    watch: 'Moving the same piece twice in the first moves, or an early Ng5 without a concrete gain, hands Black the initiative.',
  },
  {
    id: 'two-knights',
    name: 'Two Knights Defense',
    match: ['two knights'],
    side: 'black',
    line: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'd3', 'Be7', 'O-O', 'O-O', 'Re1', 'd6'],
    ideas: [
      'Black develops the knight to f6 and counterattacks e4 instead of copying with ...Bc5.',
      'Against the quiet d3 Black castles and plays ...d6, ...Na5 or ...Be6 to blunt the c4 bishop.',
    ],
    watch: 'After 4.Ng5 White attacks f7 twice; the main reply is 4...d5 5.exd5 Na5, not 5...Nxd5 which allows Nxf7 ideas.',
  },
  {
    id: 'ruy-lopez',
    name: 'Ruy Lopez',
    match: ['ruy lopez', 'spanish'],
    side: 'white',
    line: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1', 'b5', 'Bb3', 'd6', 'c3', 'O-O'],
    ideas: [
      'Bb5 pressures the knight that defends e5, so the pressure on the centre lasts all game.',
      'White prepares c3 and d4 for a big pawn centre; the bishop retreats to b3 and keeps eyeing f7.',
      'Black gains queenside space with ...a6 and ...b5 and looks for ...d5 or ...c5 breaks.',
    ],
    watch: 'Taking on e5 too early (Bxc6 then Nxe5) usually drops the pawn back to ...Qd4.',
  },
  {
    id: 'scotch',
    name: 'Scotch Game',
    match: ['scotch'],
    side: 'white',
    line: ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4', 'Nf6', 'Nxc6', 'bxc6', 'e5', 'Qe7', 'Qe2', 'Nd5', 'c4'],
    ideas: [
      'White opens the centre at once with d4 and gets free piece play.',
      'After Nxc6 bxc6 Black has doubled pawns but central control and the half-open b-file.',
    ],
  },
  {
    id: 'four-knights',
    name: 'Four Knights Game',
    match: ['four knights'],
    side: 'both',
    line: ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3', 'Nf6', 'Bb5', 'Bb4', 'O-O', 'O-O', 'd3', 'd6'],
    ideas: [
      'Symmetrical and solid: both sides develop knights first, then pin with the bishops.',
      'The plans revolve around Bg5 pins and who breaks the symmetry first.',
    ],
  },
  {
    id: 'vienna',
    name: 'Vienna Game',
    match: ['vienna'],
    side: 'white',
    line: ['e4', 'e5', 'Nc3', 'Nf6', 'Bc4', 'Nc6', 'd3', 'Bc5', 'f4', 'd6', 'Nf3'],
    ideas: [
      'Nc3 keeps the f-pawn free, so White can play f4 like a delayed King’s Gambit.',
      'Black hits back in the centre with ...d5 or develops calmly with ...Bc5 and ...d6.',
    ],
  },
  {
    id: 'bishops-opening',
    name: 'Bishop’s Opening',
    match: ['bishops opening', "bishop's opening"],
    side: 'white',
    line: ['e4', 'e5', 'Bc4', 'Nf6', 'd3', 'c6', 'Nf3', 'd5', 'Bb3'],
    ideas: [
      'White points the bishop at f7 before committing the knights.',
      'Black’s best try is ...c6 and ...d5, taking the centre with tempo on the bishop.',
    ],
  },
  {
    id: 'petrov',
    name: 'Petrov Defense',
    match: ['petrov', 'russian game'],
    side: 'black',
    line: ['e4', 'e5', 'Nf3', 'Nf6', 'Nxe5', 'd6', 'Nf3', 'Nxe4', 'd4', 'd5', 'Bd3'],
    ideas: [
      'Black counterattacks e4 instead of defending e5, aiming for a solid, symmetrical game.',
      'After the pawns come back, Black keeps the knight on e4 supported by ...d5.',
    ],
    watch: 'After 3.Nxe5 play 3...d6 first. Copying with 3...Nxe4? runs into 4.Qe2, and 4...Nf6?? 5.Nc6+ wins the queen.',
  },
  {
    id: 'philidor',
    name: 'Philidor Defense',
    match: ['philidor'],
    side: 'black',
    line: ['e4', 'e5', 'Nf3', 'd6', 'd4', 'Nf6', 'Nc3', 'Nbd7', 'Bc4', 'Be7', 'O-O', 'O-O'],
    ideas: [
      'Black holds the e5 point with ...d6 and ...Nbd7: solid but a little passive.',
      'Black waits for ...c6, ...b5 or ...exd4 at the right moment to free the position.',
    ],
    watch: 'With a white bishop on c4, watch f7: tricks like Ng5 and Bxf7+ appear if Black castles carelessly.',
  },
  {
    id: 'kings-pawn',
    name: 'King’s Pawn Game',
    match: ['kings pawn', "king's pawn"],
    side: 'both',
    line: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'O-O', 'Nf6', 'd3', 'O-O'],
    ideas: [
      'The open games after 1.e4 e5 reward fast development: knights before bishops, castle early.',
      'Fight for the centre with pawns (d4 or ...d5) once your pieces are out.',
      'Do not bring the queen out early: it gets chased and you lose time.',
    ],
    watch: 'The Scholar’s Mate (Qh5 and Bc4 on f7) is the classic danger: meet Qh5 with ...g6 or ...Qe7 after defending e5.',
  },
  {
    id: 'sicilian',
    name: 'Sicilian Defense',
    match: ['sicilian'],
    side: 'black',
    line: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6'],
    ideas: [
      'Black swaps the c-pawn for White’s d-pawn: an extra central pawn and a half-open c-file.',
      'White gets a lead in development and attacks on the kingside; Black counterattacks on the queenside.',
      'Typical black plans: ...e5 or ...e6, ...b5, and pressure down the c-file with a rook.',
    ],
  },
  {
    id: 'french',
    name: 'French Defense',
    match: ['french'],
    side: 'black',
    line: ['e4', 'e6', 'd4', 'd5', 'e5', 'c5', 'c3', 'Nc6', 'Nf3', 'Qb6'],
    ideas: [
      'Black builds the chain e6-d5 and attacks the base of White’s chain with ...c5 (and later ...f6).',
      'The c8 bishop is often Black’s problem piece: plan ...b6 and ...Ba6, or swap it.',
      'White gains space on the kingside and attacks there.',
    ],
  },
  {
    id: 'caro-kann',
    name: 'Caro-Kann Defense',
    match: ['caro kann', 'caro-kann'],
    side: 'black',
    line: ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Bf5', 'Ng3', 'Bg6', 'h4', 'h6', 'Nf3', 'Nd7'],
    ideas: [
      '...c6 supports ...d5 without locking in the c8 bishop, unlike the French.',
      'Black develops the bishop to f5 (or g4) before playing ...e6, then castles into a sound structure.',
      'Black aims for a solid middlegame and good endgames; patience is the plan.',
    ],
    watch: 'In the 4...Nd7 line, after 5.Qe2 do not play 5...Ngf6??: 6.Nd6# is a smothered mate. Play 5...Ndf6 instead.',
  },
  {
    id: 'scandinavian',
    name: 'Scandinavian Defense',
    match: ['scandinavian', 'center counter', 'centre counter'],
    side: 'black',
    line: ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qa5', 'd4', 'Nf6', 'Nf3', 'c6', 'Bc4', 'Bf5'],
    ideas: [
      'Black challenges e4 straight away; the queen recaptures and White gains time with Nc3.',
      'The queen settles on a5 (or d6); Black follows with ...c6, ...Bf5 and ...e6, a Caro-Kann-like setup.',
    ],
    watch: 'With the queen on a5, watch for Bd2 and Nd5 discoveries, and b4 ideas that trap or chase her.',
  },
  {
    id: 'alekhine',
    name: 'Alekhine’s Defense',
    match: ['alekhine'],
    side: 'black',
    line: ['e4', 'Nf6', 'e5', 'Nd5', 'd4', 'd6', 'Nf3', 'Bg4', 'Be2', 'e6', 'O-O', 'Be7'],
    ideas: [
      'Black invites White’s pawns forward, then attacks them as targets.',
      'The knight on d5 can be chased; keep it on a safe square (b6 or d5) and undermine with ...d6.',
    ],
  },
  {
    id: 'pirc',
    name: 'Pirc and Modern Defense',
    match: ['pirc', 'modern defense', 'modern defence'],
    side: 'black',
    line: ['e4', 'd6', 'd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'Qd2', 'c6', 'f3'],
    ideas: [
      'Black lets White build a big centre and fianchettoes to attack it from the side.',
      'Counterplay comes from ...e5, ...c5 or ...b5; without it, White’s Be3, Qd2 and Bh6 attack is dangerous.',
    ],
  },
  {
    id: 'nimzowitsch',
    name: 'Nimzowitsch Defense',
    match: ['nimzowitsch defense', 'nimzowitsch defence'],
    side: 'black',
    line: ['e4', 'Nc6', 'd4', 'd5', 'e5', 'Bf5', 'Nf3', 'e6', 'c3'],
    ideas: [
      'Black develops the knight first and fights for d4 and e5 with pieces.',
      'In the ...d5 lines the structure resembles a French with the c8 bishop already outside the chain.',
    ],
  },
  {
    id: 'queens-gambit',
    name: 'Queen’s Gambit',
    match: ['queens gambit', "queen's gambit"],
    side: 'white',
    line: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e3', 'O-O', 'Nf3', 'Nbd7'],
    ideas: [
      'c4 offers a pawn to pull Black’s d-pawn away from the centre.',
      'In the Declined, Black holds d5 with ...e6 and frees the game later with ...c5 or ...e5.',
      'White often plays for the minority attack: b4-b5 against Black’s queenside pawns.',
    ],
    watch: 'In the Accepted (2...dxc4), holding the pawn with ...b5 usually backfires after a4.',
  },
  {
    id: 'slav',
    name: 'Slav Defense',
    match: ['slav'],
    side: 'black',
    line: ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'dxc4', 'a4', 'Bf5', 'e3', 'e6', 'Bxc4', 'Bb4'],
    ideas: [
      '...c6 holds d5 and keeps the c8 bishop free to develop to f5 or g4.',
      'Black takes on c4 and develops; White regains the pawn and gets a central majority.',
    ],
  },
  {
    id: 'london',
    name: 'London System',
    match: ['london'],
    side: 'white',
    line: ['d4', 'd5', 'Bf4', 'Nf6', 'e3', 'e6', 'Nf3', 'c5', 'c3', 'Nc6', 'Nbd2', 'Bd6', 'Bg3', 'O-O', 'Bd3'],
    ideas: [
      'One setup against almost anything: Bf4 early, then e3, Nf3, c3, Nbd2 and Bd3.',
      'White often attacks with Ne5, Qf3 or h4; the c3-d4-e3 pyramid is hard to break.',
    ],
    watch: '...Qb6 hitting b2 is Black’s standard try; answer it with Qb3 or Qc1 rather than leaving the pawn.',
  },
  {
    id: 'queens-pawn',
    name: 'Queen’s Pawn Game',
    match: ['queens pawn', "queen's pawn", 'colle', 'zukertort'],
    side: 'both',
    line: ['d4', 'd5', 'Nf3', 'Nf6', 'e3', 'e6', 'Bd3', 'c5', 'c3', 'Nc6', 'O-O', 'Bd6'],
    ideas: [
      'Quiet development: knights out, bishop to d3, castle, then e4 (White) or ...c5 (Black) to open the centre.',
      'Without c4, White gives Black an easy time; with ...c5 Black takes space on the queenside.',
    ],
  },
  {
    id: 'kings-indian',
    name: 'King’s Indian Defense',
    match: ['kings indian', "king's indian"],
    side: 'black',
    line: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'Nf3', 'O-O', 'Be2', 'e5', 'O-O', 'Nc6', 'd5', 'Ne7'],
    ideas: [
      'Black allows a big white centre, then strikes at it with ...e5 or ...c5.',
      'Once the centre locks (d5), Black attacks on the kingside with ...f5 and White on the queenside with c5.',
    ],
  },
  {
    id: 'nimzo-indian',
    name: 'Nimzo-Indian Defense',
    match: ['nimzo indian', 'nimzo-indian'],
    side: 'black',
    line: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4', 'e3', 'O-O', 'Bd3', 'd5', 'Nf3', 'c5', 'O-O'],
    ideas: [
      '...Bb4 pins the knight that controls e4, so Black fights for the centre with pieces.',
      'Black is often happy to give the bishop for the knight and leave White with doubled c-pawns.',
    ],
  },
  {
    id: 'dutch',
    name: 'Dutch Defense',
    match: ['dutch'],
    side: 'black',
    line: ['d4', 'f5', 'g3', 'Nf6', 'Bg2', 'e6', 'Nf3', 'Be7', 'O-O', 'O-O', 'c4', 'd6'],
    ideas: [
      '...f5 grabs e4 and prepares a kingside attack, at the cost of a slightly airy king.',
      'Black’s plans: ...Qe8-h5, ...Ne4, or ...e5 in the Leningrad and Stonewall structures.',
    ],
  },
  {
    id: 'english',
    name: 'English Opening',
    match: ['english'],
    side: 'white',
    line: ['c4', 'e5', 'Nc3', 'Nf6', 'g3', 'd5', 'cxd5', 'Nxd5', 'Bg2', 'Nb6'],
    ideas: [
      'A reversed Sicilian: White controls d5 from the side and fianchettoes the king’s bishop.',
      'White plays on the queenside and the long diagonal; the centre comes later with d3 or d4.',
    ],
  },
  {
    id: 'reti',
    name: 'Réti Opening',
    match: ['reti', 'réti'],
    side: 'white',
    line: ['Nf3', 'd5', 'c4', 'e6', 'g3', 'Nf6', 'Bg2', 'Be7', 'O-O', 'O-O'],
    ideas: [
      'Hypermodern: control the centre from the flanks with Nf3, c4 and a fianchetto, not with pawns.',
      'White waits to see Black’s setup before choosing d4, d3 or b3.',
    ],
  },
]

const norm = (s: string) => s.toLowerCase().replace(/[’']/g, '').replace(/[^a-z\- ]+/g, ' ').replace(/\s+/g, ' ')

/** The guide for an opening name, longest keyword first so "Nimzo-Indian" beats "Indian". */
export function guideFor(name: string): OpeningGuide | undefined {
  const n = norm(name)
  let best: { g: OpeningGuide; len: number } | undefined
  for (const g of GUIDES) {
    for (const m of g.match) {
      const k = norm(m)
      if (n.includes(k) && (!best || k.length > best.len)) best = { g, len: k.length }
    }
  }
  return best?.g
}

/** The line most often played in these games, following the commonest move at each step. */
export function commonLine(games: Game[], maxPly = 12): string[] {
  const line: string[] = []
  let pool = games
  for (let i = 0; i < maxPly; i++) {
    const counts = new Map<string, number>()
    for (const g of pool) if (g.sans[i]) counts.set(g.sans[i], (counts.get(g.sans[i]) ?? 0) + 1)
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]
    if (!top || top[1] < 2) break
    line.push(top[0])
    pool = pool.filter((g) => g.sans[i] === top[0])
  }
  return line
}

export interface Deviation {
  ply: number
  /** what the main line plays here */
  expected: string
  /** the user's most common move instead */
  played: string
  count: number
  /** games that reached this point following the line */
  reached: number
}

/** Where the user most often leaves the main line on their own move. */
export function userDeviation(games: Game[], line: string[], color: Color): Deviation | undefined {
  const tally = new Map<string, Deviation>()
  const reachedAt = new Map<number, number>()
  for (const g of games) {
    for (let i = 0; i < line.length && i < g.sans.length; i++) {
      reachedAt.set(i, (reachedAt.get(i) ?? 0) + 1)
      if (g.sans[i] === line[i]) continue
      const mine = (i % 2 === 0) === (color === 'white')
      if (mine) {
        const k = `${i}:${g.sans[i]}`
        const d = tally.get(k) ?? { ply: i, expected: line[i], played: g.sans[i], count: 0, reached: 0 }
        d.count++
        tally.set(k, d)
      }
      break
    }
  }
  const top = [...tally.values()].sort((a, b) => b.count - a.count)[0]
  if (!top || top.count < 2) return undefined
  return { ...top, reached: reachedAt.get(top.ply) ?? top.count }
}

/** How far the user's games follow the line, on average, in moves. */
export function followDepth(games: Game[], line: string[]): number {
  if (!games.length) return 0
  let total = 0
  for (const g of games) {
    let i = 0
    while (i < line.length && g.sans[i] === line[i]) i++
    total += i
  }
  return total / games.length / 2
}
