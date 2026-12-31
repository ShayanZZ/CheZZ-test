import * as wear from './swim-wear';
/** Themed sets: Duck, Beach, Cactus, Ghost and Formal. Original drawings; each piece has its own silhouette. */
import { circle as c, mapPath, rrect, scaleArt } from '../path';
import { casualPieces } from './casual-art';
import type { PieceArt, PieceSet } from '../types';
import { alienArt, cactusBishopArt, heraldicArt, regalArt } from './pictures';

const o = (x: number, y: number, rx: number, ry: number) =>
  `M${x - rx} ${y}A${rx} ${ry} 0 1 0 ${x + rx} ${y}A${rx} ${ry} 0 1 0 ${x - rx} ${y}Z`;
const eyes = (x: number, y: number, gap: number, r = 2.6) => [c(x - gap, y, r), c(x + gap, y, r)];
const bill = (x: number, y: number) =>
  `M${x - 10} ${y}Q${x} ${y - 6} ${x + 10} ${y}Q${x} ${y + 11} ${x - 10} ${y}Z`;
const cross = 'M46.5 4H53.5V9H59V15H53.5V21H46.5V15H41V9H46.5Z';

const set = (
  id: string,
  name: string,
  tint: string,
  description: string,
  pieces: PieceSet['pieces'],
): PieceSet => ({
  id,
  name,
  tint,
  pieces,
  description,
  symmetric: false,
  author: 'CheZZ contributors',
  license: 'CC0-1.0',
  outline: 2,
  lineWidth: 1.6,
});
const a = (body: string[], extra: Omit<PieceArt, 'body'> = {}): PieceArt => ({ body, ...extra });

export const duck = set('duck', 'Duck', '#eb9b34', 'Ducks dressed for their rank.', {
  king: a(
    [
      cross,
      'M34 32L32 18L42 24L50 17L58 24L68 18L66 32Z',
      c(50, 42, 16),
      'M30 60C18 56 8 46 6 38C4 56 12 74 28 78Z',
      'M70 60C82 56 92 46 94 38C96 56 88 74 72 78Z',
      o(50, 72, 25, 19),
    ],
    {
      tints: [bill(50, 46), 'M34 87H47L49 93H31Z', 'M53 87H66L69 93H51Z'],
      marks: eyes(50, 39, 7),
      lines: ['M36 64Q50 74 64 64'],
    },
  ),
  queen: a(
    [
      'M50 72C20 68 8 48 14 30C24 30 30 36 35 43C28 28 30 17 38 12C46 17 48 24 50 31C52 24 54 17 62 12C70 17 72 28 65 43C70 36 76 30 86 30C92 48 80 68 50 72Z',
      c(14, 28, 4),
      c(38, 11, 4),
      c(62, 11, 4),
      c(86, 28, 4),
      c(50, 48, 13),
      o(50, 74, 24, 17),
    ],
    {
      tints: [bill(50, 52)],
      marks: eyes(50, 45, 6),
      lines: ['M37 61Q50 68 63 61'],
    },
  ),
  rook: a(['M26 14H37V22H45V14H55V22H63V14H74V34L70 38L73 91H27L30 38L26 34Z'], {
    over: [[c(50, 55, 12)]],
    tints: [bill(50, 59)],
    marks: eyes(50, 51, 5),
    lines: ['M35 71V49Q35 34 50 34Q65 34 65 49V71ZM32 72H68M29 82H71M50 72V82M39 82V91M61 82V91'],
  }),
  bishop: a(
    [
      'M50 5C61 13 67 26 66 37C65 47 58 53 50 53C42 53 35 47 34 37C33 26 39 13 50 5Z',
      'M41 50C32 62 30 78 38 86H62C70 78 68 62 59 50Z',
    ],
    {
      tints: [bill(50, 43), 'M36 86H48L50 92H32Z', 'M52 86H64L68 92H50Z'],
      marks: eyes(50, 36, 6),
      lines: ['M55 12L45 26', 'M39 62Q37 74 46 79M61 62Q63 74 54 79'],
    },
  ),
  knight: a(
    [
      'M35 31C37 20 44 12 56 12C68 12 76 20 76 30C76 40 69 47 69 57C70 68 79 79 85 88Q87 91 83 91H23Q19 91 20 88C23 80 36 72 46 63C51 58 51 52 47 51L46 52C37 53 25 56 16 54C11 53 10 49 14 47C21 44 29 40 35 31Z',
    ],
    {
      tints: ['M35 31C42 36 46 44 46 52C37 53 25 56 16 54C11 53 10 49 14 47C21 44 29 40 35 31Z'],
      marks: [o(53, 29, 3.1, 3.4)],
      lines: ['M14 50Q31 51 44 44'],
    },
  ),
  pawn: scaleArt(
    a(
      [
        c(50, 53, 15),
        'M28 66L36 73L43 64L50 73L57 64L64 73L72 66C74 81 66 91 50 91C34 91 26 81 28 66Z',
      ],
      { tints: [bill(50, 57)], marks: eyes(50, 49, 6), lines: ['M50 38Q47 31 55 32'] },
    ),
    1.12,
    1.12,
    91,
  ),
});

export const beach = set(
  'beach',
  'Beach',
  '',
  'A day at the shore: shells, sandcastles and sea life.',
  {
    king: a(
      [
        'M46.5 4H53.5V10H60V16H53.5V25H46.5V16H40V10H46.5Z',
        'M31 84Q50 78 69 84L66 91H34Z',
        'M50 91L31 84C15 73 9 53 14 42Q23 34 29 40Q29 26 40 29Q43 19 50 22Q57 19 60 29Q71 26 71 40Q77 34 86 42C91 53 85 73 69 84Z',
      ],
      {
        lines: [
          'M38.6 79.5L29 40M44.3 77.6L40 29M50 77V22M55.7 77.6L60 29M61.4 79.5L71 40M31 84Q50 70 69 84',
        ],
      },
    ),
    queen: a(
      [
        'M36 26L34 8L43 15L50 5L57 15L66 8L64 26Z',
        'M33 60C25 56 26 30 34 26C38 21 44 19 50 19C56 19 62 21 66 26C74 30 75 56 67 60C71 73 80 76 88 68C91 81 80 90 68 86C64 83 62 78 60 73C62 83 66 92 55 92C52 87 52 80 50 74C48 80 48 87 45 92C34 92 38 83 40 73C38 78 36 83 32 86C20 90 9 81 12 68C20 76 29 73 33 60Z',
      ],
      {
        lines: ['M35.7 24Q50 17 64.3 24', 'M44 50Q50 55 56 50'],
        marks: [...eyes(50, 40, 8, 3.6)],
      },
    ),
    rook: a(
      ['M48 8L68 14L52 19V26H48Z', 'M22 91L30 44H26V24H36V31H45V24H55V31H64V24H74V44H70L78 91Z'],
      {
        lines: ['M33 55H47M56 64H70M30 74H42'],
        marks: ['M43 91V77Q50 66 57 77V91Z'],
      },
    ),
    bishop: a(['M50 7C66 22 70 48 66 68C63 82 57 91 50 91C43 91 37 82 34 68C30 48 34 22 50 7Z'], {
      shades: [
        'M32.8 59.0L64.9 33.1L64.9 33.1L65.7 36.4L66.3 39.6L66.8 43.0L67.1 45.9L35.0 71.0L35.0 71.0L34.9 70.8L34.9 70.7L34.8 70.5L34.8 70.4L34.7 70.2L34.7 70.1L34.6 70.0L34.6 69.8L34.5 69.7L34.5 69.5L34.4 69.4L34.4 69.2L34.3 69.1L34.3 68.9L34.2 68.8L34.2 68.6L34.1 68.4L34.1 68.3L34.0 68.2L34.0 68.0L33.5 65.0L33.0 61.9Z',
      ],
      lines: ['M50 7V45.1M50 59.3V91M32.8 59.0L64.9 33.1M35.0 71.0L67.1 45.9'],
    }),
    knight: a(
      [
        'M20 40L38 31C40 21 48 15 58 17L60 7L66 18L76 15L71 27C79 35 79 47 70 56C62 64 61 70 65 76C71 84 67 92 56 92C45 92 40 84 44 76C47 70 56 71 56 77C56 81 52 81 51 79C50 86 60 87 59 80C53 76 45 68 45 58C45 51 50 47 48 43C43 40 39 43 35 45L22 49Z',
        'M72 37C89 39 89 58 69 59C76 53 78 45 72 37Z',
      ],
      {
        marks: [c(55, 29, 3.2)],
        lines: ['M49 54H66M47 62H62', 'M72 37C78 45 76 53 69 59M74 41L83 44M76 49H86M74 54L83 55'],
      },
    ),
    pawn: scaleArt(
      a([c(50, 65, 25) + c(50, 65, 7)], {
        shades: ['M26 59Q24 65 26 71L43 68Q42 65 43 62Z', 'M74 59Q76 65 74 71L57 68Q58 65 57 62Z'],
        lines: [
          'M44 41L47 58M56 41L53 58M44 89L47 72M56 89L53 72M26 59L43 62M26 71L43 68M74 59L57 62M74 71L57 68',
        ],
      }),
      1.09,
      1.09,
    ),
  },
);

/** Ordinary chess shapes grown as ribbed cacti, each standing in a pot of the side's own piece color. */
/** Grows the plant and leaves its pot (the last outline) as it is. */
const taller = (art: PieceArt): PieceArt => {
  const big = scaleArt(art, 1.12, 1.12, 77.5);
  return { ...big, body: [...big.body.slice(0, -1), ...art.body.slice(-1)] };
};

const potted = (
  w: number,
  parts: string[],
  ribs: string,
  spines: [number, number][],
  flowers: [number, number][],
  marks: string[] = [],
): PieceArt => {
  const pot = rrect(50 - w / 2, 77.5, w, 14, 4);
  return {
    body: [...parts, pot],
    leaf: parts,
    marks,
    lines: [
      ribs,
      spines.map(([x, y]) => `M${x} ${y}L${x + (x < 50 ? -3 : 3)} ${y - 2.5}`).join(''),
      flowers.map(([x, y]) => `M${x} ${y}Q${x + 3} ${y + 4} ${x + 1} ${y + 10}`).join(''),
    ],
    blooms: flowers.map(
      ([x, y]) =>
        `M${x - 3.5} ${y - 3}L${x - 1} ${y - 1.5}L${x} ${y - 4.5}L${x + 1} ${y - 1.5}L${x + 3.5} ${y - 3}Q${x + 3.5} ${y + 2} ${x} ${y + 2}Q${x - 3.5} ${y + 2} ${x - 3.5} ${y - 3}Z`,
    ),
  };
};

export const cactus = set(
  'cactus',
  'Cactus',
  '',
  'Chess pieces grown as flowering cacti in pots.',
  {
    king: potted(
      52,
      [
        'M46 4H54V9H61V17H54V29H46V17H39V9H46Z',
        mapPath(
          'M28 31C36 23 45 26 50 31C55 26 64 23 72 31C77 41 68 47 66 56H34C32 47 23 41 28 31Z',
          (x, y) => [50 + (x - 50) * 1.24, 56 - (56 - y) * 1.24],
        ),
        'M34 60H66L72 79H28Z',
        rrect(29, 53, 42, 8, 4),
      ],
      'M50 28V51M36 28Q31 40 41 51M64 28Q69 40 59 51M43 62L40 78M57 62L60 78',
      [
        [34, 34],
        [66, 39],
        [50, 41],
        [41, 70],
        [59, 70],
      ],
      [
        [60, 31],
        [39, 68],
      ],
    ),
    queen: potted(
      52,
      [
        c(21, 28, 4.5),
        c(35, 18, 4.5),
        c(50, 11, 4.5),
        c(65, 18, 4.5),
        c(79, 28, 4.5),
        'M23 31L35 44L35 21L44 42L50 14L56 42L65 21L65 44L77 31L68 57H32Z',
        'M32 62H68L72 79H28Z',
        rrect(27, 55, 46, 8, 4),
      ],
      'M50 24V54M33 28L40 54M67 28L60 54M41 64L39 78M50 64V78M59 64L61 78',
      [
        [36, 41],
        [64, 41],
        [50, 36],
        [40, 72],
        [60, 72],
      ],
      [
        [62, 39],
        [38, 50],
        [58, 69],
      ],
    ),
    rook: taller(
      potted(
        52,
        [
          'M29 21H39V29H45V21H55V29H61V21H71V41H29Z',
          'M35 45H65L69 79H31Z',
          rrect(29, 39, 42, 8, 3.5),
        ],
        'M42 31V39M58 31V39M42 48L39 78M50 48V78M58 48L61 78',
        [
          [41, 55],
          [59, 58],
          [50, 66],
          [40, 72],
        ],
        [
          [55, 52],
          [44, 68],
        ],
      ),
    ),
    bishop: { body: [rrect(26, 77.5, 48, 14, 4)], leaf: [], pictures: cactusBishopArt },
    knight: potted(
      52,
      [
        'M19 45L35 29L39 9L50 20C69 20 80 36 76 56C74 66 72 71 73 79H30C31 68 40 62 47 52C40 52 36 58 30 59C21 60 16 53 19 45Z',
      ],
      'M55 26Q70 38 63 76M52 54Q55 65 45 77',
      [
        [61, 33],
        [66, 48],
        [61, 62],
        [53, 68],
        [44, 70],
      ],
      [
        [64, 44],
        [45, 64],
      ],
      [c(43, 34, 3), c(24, 50, 1.6)],
    ),
    pawn: potted(
      44,
      [c(50, 41, 14), 'M42 58H58C59 67 63 73 68 79H32C37 73 41 67 42 58Z', rrect(35, 52, 30, 8, 4)],
      'M50 29V50M42 31Q36 41 43 51M58 31Q64 41 57 51M46 61L42 78M54 61L58 78',
      [
        [40, 39],
        [60, 42],
        [50, 37],
        [45, 70],
      ],
      [[56, 66]],
    ),
  },
);

export const ghost = set(
  'ghost',
  'Ghost',
  '#8a6bc4',
  'Friendly ghosts with a shape for every rank.',
  {
    king: a(
      [
        cross,
        'M50 20C72 20 80 38 80 56V91Q73 82 65 91Q58 82 50 91Q42 82 35 91Q27 82 20 91V56C20 38 28 20 50 20Z',
      ],
      {
        marks: [
          o(40, 44, 4, 5.5),
          o(60, 44, 4, 5.5),
          'M31 63Q42 53 50 61Q58 53 69 63Q57 69 50 64Q43 69 31 63Z',
        ],
      },
    ),
    queen: a(
      [
        'M37 28L30 10L41 18L50 6L59 18L70 10L63 28C72 34 72 44 70 48C78 46 84 38 90 34C92 50 84 60 72 62C74 72 80 82 86 89C76 86 72 94 64 91C58 84 52 94 44 91C38 84 30 94 24 89C18 87 16 91 12 89C22 81 27 72 28 62C16 60 8 50 10 34C16 38 22 46 30 48C28 42 28 34 37 28Z',
      ],
      { marks: [...eyes(50, 40, 8, 3.5), o(50, 53, 4, 3)] },
    ),
    rook: a(
      ['M25 19H36V28H45V19H55V28H64V19H75V85Q69 95 63 85Q57 76 50 87Q43 95 37 85Q31 76 25 87Z'],
      { marks: [rrect(34, 39, 9, 12, 3), rrect(57, 39, 9, 12, 3), 'M43 70V63Q50 55 57 63V70Z'] },
    ),
    bishop: a(
      [
        'M50 6C58 18 70 30 69 50C68 66 74 78 83 87C72 84 68 93 60 91C54 84 47 94 40 90C35 84 26 91 18 89C29 79 33 66 32 50C31 30 42 18 50 6Z',
      ],
      {
        marks: [...eyes(50, 37, 6, 3.2), 'M57 55L61 59L45 75L41 71Z'],
        lines: ['M38 46Q35 22 50 20Q65 22 62 46'],
      },
    ),
    knight: a(
      [
        'M34 61C26 65 18 60 19 53C20 46 30 38 37 28C39 24 42 22 44 21L43 7L52 18L60 9L61 22C73 29 80 42 79 56C78 70 80 80 82 91Q75 83 68 91Q61 83 54 91Q47 83 40 91Q36 84 34 86C36 76 46 68 47 55C42 55 38 58 34 61Z',
      ],
      { marks: [o(48, 34, 3.6, 5), c(26, 52, 2)], lines: ['M22 58Q28 57 31 53'] },
    ),
    pawn: a(
      [
        'M50 33C67 33 74 46 72 60C71 72 77 80 87 82C75 93 59 93 46 90C31 86 26 72 28 59C27 45 35 33 50 33Z',
      ],
      { marks: [...eyes(50, 52, 8, 3.4), o(50, 66, 4, 5)] },
    ),
  },
);

const formalArt = set(
  'formal',
  'Formal',
  '#3a3f3c',
  'Pieces in evening dress: tailcoats, gowns, waistcoats and ties.',
  {
    king: a(
      [
        'M38 24L36 11L44 17H46.5V13H42V8H46.5V4H53.5V8H58V13H53.5V17H56L64 11L62 24Z',
        c(50, 31, 11),
        'M34 45Q50 38 66 45L75 89H57L50 80L43 89H25Z',
      ],
      {
        marks: [
          'M45.5 42H54.5L52.5 48H47.5Z',
          'M47.5 49H52.5L56 69L50 76L44 69Z',

          c(50, 83, 1.6),
          ...eyes(50, 30, 4, 1.6),
        ],
        lines: ['M39 44L43 64L50 80L57 64L61 44M38 24H62M33 72H40M60 72H67'],
      },
    ),
    queen: a(
      ['M43 38H57Q58 43 63 46L57 59C71 66 81 78 86 89H14C19 78 29 66 43 59L37 46Q42 43 43 38Z'],
      {
        over: [
          [c(50, 33, 10)],
          ['M39 26L35 11L44 17L50 6L56 17L65 11L61 26Z', c(35, 11, 3), c(50, 7, 3), c(65, 11, 3)],
        ],
        marks: [
          c(43, 46, 1.7),
          c(46.5, 49, 1.7),
          c(50, 50.5, 2.4),
          c(53.5, 49, 1.7),
          c(57, 46, 1.7),
          ...eyes(50, 32, 4, 1.5),
        ],
        lines: ['M43 59Q50 62 57 59M46 60.5Q40 76 30 89M54 60.5Q60 76 70 89M50 60.8V89'],
      },
    ),
    rook: a(['M31 17H40V24H45V17H55V24H60V17H69V38H31Z', 'M28 40H72L74 89H54L50 86L46 89H26Z'], {
      marks: ['M45.5 40H54.5L52.5 46H47.5Z', 'M47.5 47H52.5L56 67L50 74L44 67Z', c(50, 82, 1.8)],
      lines: ['M31 33H69M40 39L45 47L50 41L55 47L60 39M50 74V86M32 66H39V73H32ZM61 66H68V73H61Z'],
    }),
    bishop: a(
      [
        c(50, 8, 4),
        'M50 10C61 18 66 27 62 36C59 42 41 42 38 36C34 27 39 18 50 10Z',
        'M42 42H58C71 50 73 70 73 89H27C27 70 29 50 42 42Z',
      ],
      {
        marks: [
          'M40 41L50 46L60 41V52L50 47L40 52Z',
          'M41 50Q42 68 50 78Q58 68 59 50L55 52Q54 66 50 70Q46 66 45 52Z',
          c(50, 84, 1.8),
        ],
        lines: ['M55 16L45 32', 'M61 66H68L66 72H63Z'],
      },
    ),
    knight: a(
      [
        'M31 56C22 59 16 52 20 45C27 38 33 30 38 22L40 7L50 18C67 19 77 33 75 52L78 66L85 89H20L33 66C38 60 43 56 45 48C40 50 36 54 31 56Z',
      ],
      {
        marks: [
          'M48 66L57 71L66 66V77L57 72L48 77Z',
          c(46, 32, 3.2),
          c(25, 47, 1.6),
          c(57, 83, 1.7),
        ],
        lines: ['M33 66H48L57 89L66 66H78', 'M57 22Q70 34 68 54'],
      },
    ),
    pawn: a([c(50, 43, 12), 'M40 56H60C67 66 71 78 73 89H27C29 78 33 66 40 56Z'], {
      marks: [
        'M40 55L50 60L60 55V66L50 61L40 66Z',
        c(50, 73, 1.8),
        c(50, 82, 1.8),
        ...eyes(50, 41, 4.5, 1.6),
      ],
      lines: ['M41 57L47 89M59 57L53 89'],
    }),
  },
);

/** A heavier outline keeps the white pieces readable on light squares. */
export const formal: PieceSet = { ...formalArt, outline: 2.8 };

/** Traced from the owner's drawings, whose own heavy edge is part of the art. */
export const swim: PieceSet = {
  ...set('swim', 'Swim', '', 'Chess pieces dressed in swimwear.', {
    ...casualPieces,
    rook: scaleArt(casualPieces.rook, 1.1, 1.1, 91),
    bishop: scaleArt(casualPieces.bishop, 1.1, 1.1, 91),
    pawn: {
      body: scaleArt({ body: casualPieces.pawn.body }, 0.83, 0.83, 91).body,
      ...wear.pawn,
      edge: scaleArt({ body: casualPieces.pawn.body }, 0.83, 0.83, 91).body,
    },
    knight: {
      body: [
        'M58 6L63 17C76 23 80 40 77 58L73 70L78 91H22L27 70C29 62 36 56 47 50C48 46 46 44 42 45C36 47 31 54 24 52C16 50 15 42 20 37L36 22C38 17 42 14 48 14Z',
      ],
      ...wear.knight,
      marks: [c(44, 27, 3), c(23, 43, 1.6), ...wear.knight.marks],
      edge: [
        'M58 6L63 17C76 23 80 40 77 58L73 70L78 91H22L27 70C29 62 36 56 47 50C48 46 46 44 42 45C36 47 31 54 24 52C16 50 15 42 20 37L36 22C38 17 42 14 48 14Z',
      ],
      lines: ['M61 19C71 30 72 44 68 57'],
    },
  }),
  outline: 0.6,
};

export const regal = set('regal', 'Regal', '', 'Rounded royal pieces with ringed bases.', regalArt);

export const heraldic = set(
  'heraldic',
  'Heraldic',
  '',
  'Bold line-art pieces in a heraldic style.',
  heraldicArt,
);

export const alien = set(
  'alien',
  'Alien',
  '',
  'Visitors from another world in royal dress.',
  alienArt,
);

// The cactus bishop's drawn edge is fine; the other pieces match it.
// Every edge is outline + thin = 2.1, the width of the line in the bishop's drawing.
Object.assign(cactus, { outline: 1.4, lineWidth: 1.4, thin: 0.7 });
Object.assign(cactus.pieces.bishop, { clip: 77.6 });
// The alien pawn stands as tall as the pawns of other sets.
Object.assign(alienArt.pawn, { scale: 0.8 });
