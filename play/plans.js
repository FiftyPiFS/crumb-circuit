// The rooms as real objects. Each plan fixes a room's shape, its furniture and the grid that tracks are routed along,
// so a table keeps its size and place settings whichever track you race. No rendering in here.
(() => {
  const H = Math.PI / 2;
  const lines = gaps => {
    const out = [-gaps.reduce((a, b) => a + b, 0) / 2];
    for (const g of gaps) out.push(out.at(-1) + g);
    return out;
  };
  const same = (n, size) => Array(n).fill(size);
  const mids = L => L.slice(1).map((v, i) => (v + L[i]) / 2);

  // cols and rows are the spaces between grid lines. put(X, Z) returns the furniture, using the centre of each grid cell.
  const plan = ({ cols, rows, put, ...rest }) => {
    const c = lines(cols),
      r = lines(rows);
    return { ...rest, cols: c, rows: r, items: put(mids(c), mids(r)) };
  };

  // One place at the table, facing the edge it sits at. The road needs the outer part of each grid cell.
  const place = (x, z, a, extra) => {
    const at = (dx, dz) => [x + dx * Math.cos(a) - dz * Math.sin(a), z + dx * Math.sin(a) + dz * Math.cos(a)];
    return [
      [extra || 'plate', ...at(0, 3), a],
      ['fork', ...at(-16.5, 1), a - H],
      ['knife', ...at(16.5, 1), a - H],
      ['mug', ...at(9, -17), a + 0.6],
    ];
  };

  const PLACES = [
    [-124, 120, 0],
    [0, 120, 0],
    [124, 120, 0],
    [-124, -120, 2 * H],
    [0, -120, 2 * H],
    [124, -120, 2 * H],
    [-186, 0, H],
    [186, 0, -H],
  ];

  globalThis.Plans = {
    breakfast: plan({
      big: 1.7,
      cols: same(7, 62),
      rows: same(5, 60),
      hx: 238,
      hz: 170,
      r: 26,
      scatter: 35,
      places: PLACES,
      put(X, Z) {
        const seats = PLACES.flatMap(([x, z, a], i) => place(x, z, a, i % 3 === 1 ? 'bowl' : 'plate'));
        return [
          ...seats,
          ['milk', X[3] - 8, Z[2] - 4, 0.3],
          ['jam', X[3] + 8, Z[2] + 5, 0],
          ['cereal', X[2] + 3, Z[2], 0.35],
          ['rack', X[4], Z[2] + 1, 0.15],
          ['jam', X[1] + 6, Z[2] - 5, 0],
          ['eggcup', X[2], Z[1], 0],
          ['eggcup', X[4], Z[3], 0],
          ['jam', X[4] + 4, Z[1], 0],
          ['milk', X[2] - 3, Z[3], 1.1],
          ['fruit', X[5] - 2, Z[2], 0],
          ['spoon', X[0], Z[0] + 4, 0.7],
          ['spoon', X[6], Z[4] - 4, 0.8],
        ];
      },
    }),
    // Two desks pushed together, face to face
    desk: plan({
      big: 1.75,
      cols: same(7, 60),
      rows: [54, 54, 90, 54, 54],
      hx: 230,
      hz: 172,
      r: 7,
      gap: { z: 0 },
      scatter: 32,
      put(X, Z) {
        const desk = s => {
          const q = i => (s > 0 ? X[i] : X[6 - i]),
            near = s > 0 ? Z[4] : Z[0],
            far = s > 0 ? Z[3] : Z[1],
            a = s > 0 ? 0 : 2 * H;
          return [
            ['laptop', q(3), far, a],
            ['mouse', q(4) - 34 * s, far + 6 * s, a],
            ['books', q(0), far, a + 0.1],
            ['lamp', q(1), far - 3 * s, a],
            ['pot', q(5), far - 4 * s, 0],
            ['globe', q(6), far, 0],
            ['calc', q(2), near, a + 0.15],
            ['pencil', q(4), near, a + 0.4],
            ['notes', q(5), near, a - 0.1],
            ['tape', q(6), near, 0],
            ['stapler', q(1), near, a + 0.3],
            ['pencil', q(0) + 3, near, a + 1.9],
          ];
        };
        return [...desk(1), ...desk(-1)];
      },
    }),
    // A real table is twice as long as it is wide, with six pockets
    pool: plan({
      big: 1.4,
      size: 1.4,
      cols: same(10, 50),
      rows: same(5, 50),
      hx: 274,
      hz: 137,
      r: 1,
      scatter: 13,
      holes: [
        ...[-1, 1].flatMap(x => [-1, 1].map(z => ({ x: x * 272, z: z * 135, r: 8.5, pocket: 1 }))),
        ...[-1, 1].map(z => ({ x: 0, z: z * 138.5, r: 7.5, pocket: 1 })),
      ],
      put: (X, Z) => [
        ['rack', X[7], Z[2], 0],
        ...[
          [3, 3],
          [5, 1],
          [8, 0],
          [8, 4],
          [9, 2],
          [1, 3],
          [4, 2],
          [6, 3],
          [0, 0],
          [3, 0],
        ].map(([i, j], k) => [k % 2 ? 'stripe' : 'ball', X[i] + ((k * 7) % 11) - 5, Z[j] + ((k * 5) % 9) - 4, k]),
        ['eight', X[6] + 4, Z[1], 0],
        ['chalk', X[0], Z[4], 0.4],
      ],
    }),
    // One bath: taps and the plughole at the left-hand end
    bath: plan({
      big: 1.7,
      cols: same(8, 58),
      rows: same(4, 58),
      hx: 248,
      hz: 132,
      r: 74,
      not: ['0,0', '7,0', '0,3', '7,3'],
      scatter: 26,
      holes: [{ x: -203, z: 8, r: 4.2 }],
      put: (X, Z) => [
        ['duck', X[5], Z[1], 0.6],
        ['whale', X[2], Z[2], 2.4],
        ['duck', X[3], Z[0], 3.6],
        ['foam', X[1], Z[1], 0],
        ['foam', X[6], Z[2], 0],
        ['foam', X[4], Z[3], 0],
        ['foam', X[4] + 5, Z[2], 0],
        ['bottle', X[6], Z[1], 0.4],
        ['loofah', X[3], Z[2], 1],
        ['sponge', X[2], Z[1], 0.5],
        ['sail', X[5], Z[2], 0.3],
        ['sail', X[2], Z[3], 2],
        ['soap', X[3], Z[1], 0.8],
      ],
    }),
    // A timber-framed sandpit with a channel dug across it
    sand: plan({
      big: 1.7,
      cols: [58, 58, 58, 90, 58, 58, 58],
      rows: same(5, 58),
      hx: 242,
      hz: 168,
      r: 3,
      gap: { x: 0 },
      loose: 7,
      scatter: 38,
      put: (X, Z) => [
        ['castle', X[1], Z[2], 0.1],
        ['bucket', X[1] + 6, Z[1] - 2, 0],
        ['spade', X[2] - 4, Z[2], 1.2],
        ['castle', X[5], Z[1], 0.3],
        ['bucket', X[5], Z[2], 0],
        ['rake', X[6], Z[3], 1.4],
        ['towel', X[5], Z[4], 0.1],
        ['flop', X[5] + 12, Z[3], 0.2],
        ['star', X[0], Z[4], 0],
        ['star', X[4] + 24, Z[0], 0],
        ['lolly', X[2], Z[4], 0.6],
        ['beach', X[0], Z[0], 0],
        ['spade', X[6], Z[0], 0.5],
      ],
    }),
    // A mown lawn with a stream running through it
    garden: plan({
      big: 1.7,
      cols: [58, 58, 92, 58, 58, 58, 58],
      rows: same(5, 58),
      hx: 244,
      hz: 170,
      r: 3,
      gap: { x: -55 },
      loose: 8,
      scatter: 32,
      put: (X, Z) => [
        ['gnome', X[1], Z[1], 1.2],
        ['mush', X[1] + 8, Z[1] + 6, 0],
        ['log', X[0], Z[3], 1.5],
        ['can', X[3], Z[1], 0.4],
        ['trowel', X[3] + 3, Z[3], 0.8],
        ...[-8, 8].flatMap(d => [-8, 8].map(e => ['tuft', X[5] + d, Z[2] + e, d + e])),
        ['pot', X[6], Z[4], 0],
        ['pot', X[6], Z[0], 0],
        ['pot', X[0], Z[0], 0],
        ['gnome', X[4], Z[4], -1.4],
        ['daisy', X[4], Z[1], 0],
        ['daisy', X[4] + 6, Z[1] + 5, 0],
        ['daisy', X[1], Z[4], 0],
        ['mush', X[4], Z[3], 0],
        ['log', X[5], Z[0], 0.1],
      ],
    }),
    // A folding workbench: two long jaws with a slot between them
    bench: plan({
      big: 1.75,
      cols: same(7, 62),
      rows: [54, 54, 90, 54, 54],
      hx: 238,
      hz: 172,
      r: 4,
      gap: { z: 0 },
      scatter: 42,
      put: (X, Z) => [
        ['spanner', X[1], Z[0], 0.2],
        ['spanner', X[1] + 2, Z[0] + 8, 0.2],
        ['hammer', X[3], Z[1], 0.5],
        ['tin', X[5], Z[1], 0],
        ['tin', X[5] + 13, Z[1] + 6, 0],
        ['measure', X[2], Z[1], 0.4],
        ['driver', X[4], Z[0], 1.3],
        ['driver', X[4] + 7, Z[0], 1.3],
        ['offcut', X[0], Z[1], 0.2],
        ['saw', X[6], Z[0], 0],
        ['glue', X[6], Z[1], 0.9],
        ['drill', X[2], Z[3], 0.3],
        ['drill', X[2] + 1, Z[3] + 6, 0.3],
        ['tin', X[0], Z[3], 0],
        ['saw', X[4], Z[3], 0],
        ['hammer', X[5], Z[4], 2.7],
        ['offcut', X[3], Z[4], 0.1],
        ['offcut', X[3] + 1, Z[4] + 7, 0.1],
        ['measure', X[6], Z[3], 0.2],
        ['spanner', X[1], Z[4], 2.8],
        ['glue', X[5], Z[3], 0.4],
      ],
    }),
    // Two rugs on a playroom floor. The floor is lava.
    carpet: plan({
      big: 1.6,
      cols: [58, 58, 58, 92, 58, 58, 58],
      rows: same(5, 60),
      hx: 240,
      hz: 172,
      r: 5,
      gap: { x: 0 },
      loose: 5,
      scatter: 35,
      put: (X, Z) => [
        ['teddy', X[0], Z[1], 0.4],
        ['tower', X[1], Z[1], 0],
        ['tower', X[1] + 9, Z[1] + 7, 0.6],
        ['train', X[1], Z[3], 0],
        ['brick', X[2] - 4, Z[2], 0.3],
        ['brick', X[2] - 2, Z[2] + 8, 0.1],
        ['drum', X[2], Z[4], 0],
        ['rings', X[0], Z[4], 0],
        ['crayon', X[1], Z[0], 0.7],
        ['crayon', X[1] + 7, Z[0] + 3, 1],
        ['teddy', X[6], Z[3], -2.4],
        ['xylo', X[5], Z[1], 0.2],
        ['drum', X[4], Z[2], 0],
        ['train', X[5], Z[4], 0.1],
        ['rings', X[6], Z[0], 0],
        ['tower', X[5], Z[2], 0.3],
        ['crayon', X[4], Z[4], 0.4],
        ['brick', X[4], Z[0], 1.2],
      ],
    }),
    // A run of worktop against the wall: drainer, double sink, hob
    sink: plan({
      big: 1.75,
      cols: same(9, 58),
      rows: same(3, 58),
      hx: 284,
      hz: 110,
      r: 3,
      most: 13,
      scatter: 22,
      solids: [{ x: 0, z: -112, a: 0, hx: 284, hz: 1, r: 2, h: 40 }],
      waters: [
        { x: -60, z: 0, a: 0, hx: 42, hz: 44, r: 14 },
        { x: 60, z: 0, a: 0, hx: 42, hz: 44, r: 14 },
      ],
      holes: [
        { x: -58, z: -20, r: 3.4 },
        { x: 58, z: -20, r: 3.4 },
      ],
      put: (X, Z) => [
        ['board', X[0], Z[1], 0.05],
        ['pin', X[0], Z[2], 0.1],
        ['mill', X[0] - 6, Z[0], 0],
        ['mill', X[0] + 9, Z[0], 0],
        ['bottle', X[2] - 6, Z[0], 0],
        ['bottle', X[2] + 6, Z[0], 0],
        ['pot', X[3], Z[1] + 5, 0],
        ['ladle', X[5], Z[1] + 4, 0.7],
        ['sponge', X[5] - 4, Z[1] - 8, 0.2],
        ['suds', X[3] + 5, Z[1] - 7, 0],
        ['pan', X[7], Z[1], 0.6],
        ['kettle', X[8], Z[0], 0.5],
        ['whisk', X[6] + 3, Z[2], 0.3],
        ['tile', X[1], Z[1], 0.4],
        ['board', X[8], Z[2], 0],
      ],
    }),
    // One pond in the middle of a fenced lawn
    pond: plan({
      big: 1.65,
      cols: same(8, 58),
      rows: same(5, 58),
      hx: 252,
      hz: 166,
      r: 3,
      loose: 8,
      scatter: 22,
      waters: [{ x: 0, z: 0, a: 0, hx: 58, hz: 16, r: 98 }],
      put: (X, Z) => [
        ...[
          [2, 2],
          [3, 1],
          [5, 3],
          [4, 2],
        ].flatMap(([i, j]) => [
          ['lily', X[i], Z[j], i],
          ['lily', X[i] + 7, Z[j] + 4, j],
          ['lotus', X[i] - 3, Z[j] + 8, 0],
        ]),
        ['reeds', X[5], Z[1], 0],
        ['reeds', X[5] + 5, Z[1] + 3, 1],
        ['reeds', X[2], Z[3], 0],
        ['reeds', X[2] - 4, Z[3] + 2, 2],
        ['bench', X[0], Z[2], H],
        ['lantern', X[7], Z[1], 0],
        ['lantern', X[0], Z[4], 0],
        ['pot', X[0], Z[0], 0],
        ['pot', X[7], Z[4], 0],
        ['gnome', X[7], Z[3], 2.6],
        ['can', X[7], Z[0], 0.7],
        ['daisy', X[0] + 6, Z[3], 0],
      ],
    }),
  };

  // The whole house, at floor level. Rooms meet at walls. The wall along the middle is hollow, and wide enough to
  // drive inside, so tracks can go in by one mouse hole and out by another.
  const area = (id, x0, x1, z0, z1) => ({ id, x0, x1, z0, z1 });
  const split = (x, kind) => [
    { x, from: -198, to: -22, kind },
    { x, from: 22, to: 198, kind },
  ];
  globalThis.Plans.house = plan({
    big: 1.45,
    cols: [56, 84, 56, 84, 56, 56, 84, 56],
    rows: [56, 56, 66, 66, 56, 56],
    hx: 286,
    hz: 198,
    r: 1,
    scatter: 48,
    areas: [
      area('cavity', -286, 168, -22, 22),
      area('bath', -286, -168, -198, -22),
      area('breakfast', -168, -28, -198, -22),
      area('carpet', -28, 168, -198, -22),
      area('bench', -286, -168, 22, 198),
      area('desk', -168, -28, 22, 198),
      area('pool', -28, 168, 22, 198),
      area('garden', 168, 287, -198, 22),
      area('sand', 168, 287, 22, 199),
    ],
    walls: [
      ...split(-168, 'inside'),
      ...split(-28, 'inside'),
      { z: -22, from: -286, to: 168, kind: 'cavity' },
      { z: 22, from: -286, to: 168, kind: 'cavity' },
      { x: 168, from: -198, to: 198, kind: 'outside' },
      { z: 22, from: 168, to: 286, kind: 'fence' },
    ],
    put: (X, Z) => [
      ['duck', X[0], Z[0], 0.7, 'bath'],
      ['foam', X[0] + 4, Z[1] + 4, 0, 'bath'],
      ['sponge', X[0] - 6, Z[1] - 5, 0.4, 'bath'],
      ['bowl', X[2] - 4, Z[0], 0, 'breakfast'],
      ['milk', X[2] + 8, Z[0] - 4, 0.3, 'breakfast'],
      ['cereal', X[2], Z[1], 0.4, 'breakfast'],
      ['teddy', X[4], Z[0], 0.3, 'carpet'],
      ['tower', X[4], Z[1], 0, 'carpet'],
      ['tower', X[4] + 9, Z[1] + 7, 0.5, 'carpet'],
      ['train', X[5], Z[0], 0, 'carpet'],
      ['drum', X[5], Z[1], 0, 'carpet'],
      ['pot', X[7], Z[0], 0, 'garden'],
      ['gnome', X[7] - 4, Z[1], 1.5, 'garden'],
      ['mush', X[7] + 6, Z[1] + 5, 0, 'garden'],
      ['tin', X[0], Z[4], 0, 'bench'],
      ['tin', X[0] + 12, Z[4] + 4, 0, 'bench'],
      ['hammer', X[0], Z[5], 0.5, 'bench'],
      ['books', X[2], Z[4], 0.2, 'desk'],
      ['globe', X[2], Z[5], 0, 'desk'],
      ['rack', X[4], Z[4], 0, 'pool'],
      ['ball', X[5], Z[4], 0, 'pool'],
      ['stripe', X[5] + 6, Z[4] - 7, 1, 'pool'],
      ['castle', X[7], Z[4], 0.1, 'sand'],
      ['bucket', X[7] + 3, Z[5], 0, 'sand'],
      ['cheese', -238, 0, 0.4, 'cavity'],
      ['bobbin', -98, 3, 0, 'cavity'],
      ['cheese', 42, -2, 2, 'cavity'],
      ['bobbin', 98, 0, 1, 'cavity'],
    ],
  });
})();
