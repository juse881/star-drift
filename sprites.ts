type Palette = Record<string, string>;

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function bakeMatrix(rows: string[], palette: Palette): HTMLCanvasElement {
  const h = rows.length;
  const w = rows[0].length;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d')!;
  for (let y = 0; y < h; y++) {
    const row = rows[y];
    for (let x = 0; x < w; x++) {
      const ch = row[x];
      const color = palette[ch];
      if (color) {
        ctx.fillStyle = color;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  return c;
}

function bakeWhiteMask(source: HTMLCanvasElement, tint = '#fffdf5'): HTMLCanvasElement {
  const c = makeCanvas(source.width, source.height);
  const ctx = c.getContext('2d')!;
  ctx.drawImage(source, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = tint;
  ctx.fillRect(0, 0, c.width, c.height);
  return c;
}

// 17x18 Player Ship: sleek pearl-silver hull, sky-blue canopy, coral wing accents
const PLAYER_PALETTE: Palette = {
  '.': '',
  'o': '#182038', // dark crisp outline
  'w': '#f4f7ff', // bright hull highlight
  'l': '#c8d6ee', // light armor
  'm': '#8b9ec4', // mid armor
  'd': '#4e608a', // shadow armor
  'c': '#53d8ff', // bright canopy
  'b': '#2784cc', // canopy shade
  'r': '#ff6f5e', // coral wing accent
  'a': '#ffae42', // warm amber stripe
  'g': '#364266', // gun metal
  'e': '#7ef0ff', // thruster glow edge
};

// Level 80 reward skin: Crimson Ace
const PLAYER_CRIMSON_PALETTE: Palette = {
  ...PLAYER_PALETTE,
  'w': '#ffe0dc',
  'l': '#ff8778',
  'm': '#cf4452',
  'd': '#7a2034',
  'c': '#ffe078',
  'b': '#d98a29',
  'r': '#53d8ff',
  'a': '#ffd166',
};

// Level 100 exclusive reward skin: Sovereign Starship
const PLAYER_SOVEREIGN_PALETTE: Palette = {
  ...PLAYER_PALETTE,
  'o': '#1f1426',
  'w': '#fff9db',
  'l': '#ffd76a',
  'm': '#d9932e',
  'd': '#8a4f1b',
  'c': '#7ef0ff',
  'b': '#2998e3',
  'r': '#ff5c6c',
  'a': '#fff4bd',
  'e': '#ffe49c',
};

const PLAYER_STRAIGHT = [
  '........o........',
  '.......owo.......',
  '.......owl.......',
  '......owwlw......',
  '......owclw......',
  '.....owcclmo.....',
  '.....owbblmo.....',
  '....oowbbldwo....',
  '...og.owldo.go...',
  '..oao.olmdo.oao..',
  '.orwoowlllwwoowo.',
  '.orwllwwlwwllwro.',
  'oowwllmdwmdllwwoo',
  'oo.odm.owo.mdo.oo',
  '....o..oao..o....',
  '.......oao.......',
  '......o.e.o......',
  '.................',
];

// Subtle bank left (narrower left wing highlight, shifted silhouette)
const PLAYER_LEFT = [
  '.......o.........',
  '......owo........',
  '......owl........',
  '.....owwlw.......',
  '.....owclw.......',
  '....owcclmo......',
  '....owbblmo......',
  '...oowbbldwo.....',
  '..og.owldo.go....',
  '..ao.olmdo.oao...',
  '.rwowwlllwwoowo..',
  '.rwllwwlwwllwro..',
  'owwllmdwmdllwwoo.',
  'o.odm.owo.mdo.oo.',
  '...o..oao..o.....',
  '......oao........',
  '.....o.e.o.......',
  '.................',
];

const PLAYER_RIGHT = [
  '.........o.......',
  '........owo......',
  '........lwo......',
  '.......wlwwo.....',
  '.......wlcwo.....',
  '......omlccwo....',
  '......omlbbwo....',
  '.....owdlbbwoo...',
  '....og.odlwo.go..',
  '...oao.odmlo.oa..',
  '..owoowwllwwowr..',
  '..orwllwwlwwlwr..',
  '.oowwllmdwmdllwwo',
  '.oo.odm.owo.mdo.o',
  '.....o..oao..o...',
  '........oao......',
  '.......o.e.o.....',
  '.................',
];

// Enemy 1: Scout Drone (13x11) — crisp crimson & warm amber dart
const SCOUT_PALETTE: Palette = {
  '.': '',
  'o': '#22101c',
  'r': '#ff5c6c',
  'd': '#bd2d4b',
  's': '#731f3b',
  'y': '#ffd166',
  'w': '#fff3d1',
  'g': '#ff9248',
};

const SCOUT_ROWS = [
  '..oo.....oo..',
  '.orro...orro.',
  '.orwo...owro.',
  'oorrdrrrdrrro',
  'o.odryyyrd.oo',
  '...srywyrs...',
  '...srrgrrs...',
  '....sdgds....',
  '.....oso.....',
  '.....oyo.....',
  '......o......',
];

// Enemy 2: Wasp Striker (17x13) — violet & coral twin-wing shooter
const WASP_PALETTE: Palette = {
  '.': '',
  'o': '#181129',
  'p': '#b47aff',
  'v': '#7848c9',
  'd': '#482880',
  'c': '#ff756b',
  'y': '#ffe078',
  'w': '#ffffff',
  's': '#c9b3ff',
};

const WASP_ROWS = [
  '.oo...........oo.',
  'oppo...ooo...oppo',
  'opso..opspo..ospo',
  'opvvoopvvvpoovvpo',
  '.odvppvvsvppvvdo.',
  '..odvpvcwcypvdo..',
  '..ocdvvcwcvvdco..',
  '..oc.odvcvdo.co..',
  '......odydo......',
  '......occco......',
  '.......oyo.......',
  '.......owo.......',
  '........o........',
];

// Enemy 3: Armored Cruiser (23x18) — heavy slate-steel & teal gunship
const CRUISER_PALETTE: Palette = {
  '.': '',
  'o': '#111626',
  'h': '#d6e3f5',
  'l': '#8ea2bf',
  'm': '#5a6d8a',
  'd': '#364359',
  't': '#4ae3d1',
  'b': '#1c8e8a',
  'a': '#ffae42',
  'r': '#ff6659',
  'w': '#f5fffd',
};

const CRUISER_ROWS = [
  '....oo...........oo....',
  '...ohho..ooooo..ohho...',
  '..ohlmo.ohllhho.omlho..',
  '.ohllmoollllllloomllho.',
  '.olmmdmlmmhhmmmlmdmmlo.',
  'ohlmmdmllhtwthllmmdmlho',
  'olmdoo.olhbwbhlo.oodmlo',
  'omdo...ombtttbm o...odmo'.replace(' ', ''), // safety trim
  'omd....ommdtdmmo....dmo',
  'olo....olmdtdmlo....olo',
  'oao....omddmddmo....oao',
  'oro...o.olmhmlo.o...oro',
  '.o...or..omdmo..ro...o.',
  '.....oa...omo...ao.....',
  '..........oao..........',
  '..........oro..........',
  '...........o...........',
  '.......................',
];

// Fix CRUISER_ROWS row 7 exact width (23 chars)
CRUISER_ROWS[7] = 'omdo...ombtttbmo...odmo';

// Enemy 4: Zigzag Interceptor (15x13) — emerald & gold chevron
const INTERCEPTOR_PALETTE: Palette = {
  '.': '',
  'o': '#0f211c',
  'e': '#57f2a5',
  'g': '#28b377',
  'd': '#16664b',
  'y': '#ffe169',
  'w': '#ffffff',
  's': '#b2ffe0',
};

const INTERCEPTOR_ROWS = [
  'o.............o',
  'eo...........oe',
  'eso.........ose',
  '.ego..ooo..oge.',
  '.ogeooswsoeogo.',
  '..ogeegwgeego..',
  '..odggyyyggdo..',
  '...odggygddo...',
  '....odggddo....',
  '.....ogggo.....',
  '......oyo......',
  '......oyo......',
  '.......o.......',
];

// Boss: Sector Mothership (47x28) — dramatic pixel dreadnought
function buildBossSprite(): HTMLCanvasElement {
  const c = makeCanvas(49, 28);
  const ctx = c.getContext('2d')!;

  const px = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };

  // Outer wing armor silhouette
  px(2, 6, 45, 10, '#161329');
  px(6, 3, 37, 16, '#161329');
  px(12, 1, 25, 21, '#161329');
  px(18, 21, 13, 5, '#161329');
  px(22, 25, 5, 3, '#161329');

  // Outer wing plates
  px(3, 7, 12, 8, '#4e4273');
  px(34, 7, 12, 8, '#4e4273');
  px(4, 7, 10, 3, '#7e6ca8');
  px(35, 7, 10, 3, '#7e6ca8');
  px(4, 13, 10, 2, '#342b52');
  px(35, 13, 10, 2, '#342b52');

  // Wing thruster pods & cannons
  px(1, 10, 4, 5, '#2b2442');
  px(2, 11, 2, 3, '#ff6b5e');
  px(44, 10, 4, 5, '#2b2442');
  px(45, 11, 2, 3, '#ff6b5e');

  // Inner turrets (left & right)
  px(8, 15, 5, 5, '#1e1933');
  px(9, 15, 3, 4, '#a698c9');
  px(9, 18, 3, 2, '#ffae42');
  px(36, 15, 5, 5, '#1e1933');
  px(37, 15, 3, 4, '#a698c9');
  px(37, 18, 3, 2, '#ffae42');

  // Main dreadnought hull
  px(13, 2, 23, 17, '#5c5287');
  px(14, 2, 21, 5, '#9f94c7');
  px(15, 3, 19, 2, '#d9d4f2');
  px(13, 15, 23, 4, '#3a315c');

  // Gold armor ribs
  px(15, 6, 2, 11, '#f4b544');
  px(32, 6, 2, 11, '#f4b544');
  px(10, 6, 2, 8, '#ff7366');
  px(37, 6, 2, 8, '#ff7366');

  // Reactor bridge & glowing core
  px(19, 8, 11, 9, '#231c3d');
  px(20, 9, 9, 7, '#ff5c6c');
  px(21, 10, 7, 5, '#ffae42');
  px(22, 11, 5, 3, '#fff6cc');

  // Rear bridge viewport
  px(20, 4, 9, 2, '#4ce4d4');
  px(22, 4, 5, 1, '#d8fffb');

  // Nose mandibles
  px(19, 19, 11, 5, '#4e4273');
  px(20, 20, 9, 3, '#7e6ca8');
  px(22, 22, 5, 3, '#ff6b5e');
  px(23, 23, 3, 2, '#ffe078');
  px(24, 25, 1, 2, '#ffffff');

  // Top vents
  for (let x = 16; x <= 32; x += 4) {
    px(x, 1, 2, 2, '#2d2445');
    px(x, 1, 2, 1, '#ff9248');
  }

  return c;
}

// Level 100 Unique Final Boss: Omega Sovereign (67x36 golden-crimson celestial dreadnought)
function buildFinalBossSprite(): HTMLCanvasElement {
  const c = makeCanvas(67, 36);
  const ctx = c.getContext('2d')!;
  const px = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };

  // Crowned outer silhouette
  px(2, 9, 63, 12, '#1a0f24');
  px(6, 5, 55, 19, '#1a0f24');
  px(15, 2, 37, 25, '#1a0f24');
  px(24, 26, 19, 6, '#1a0f24');
  px(29, 31, 9, 4, '#1a0f24');

  // Sweeping golden outer wings
  px(3, 10, 16, 10, '#692a47');
  px(48, 10, 16, 10, '#692a47');
  px(4, 10, 14, 3, '#f4b94a');
  px(49, 10, 14, 3, '#f4b94a');
  px(5, 11, 12, 1, '#fff3bf');
  px(50, 11, 12, 1, '#fff3bf');
  px(4, 17, 14, 2, '#3d152a');
  px(49, 17, 14, 2, '#3d152a');

  // Wingtip energy spires
  px(1, 13, 4, 7, '#29122b');
  px(2, 14, 2, 5, '#ff5c6c');
  px(2, 15, 2, 3, '#ffe078');
  px(62, 13, 4, 7, '#29122b');
  px(63, 14, 2, 5, '#ff5c6c');
  px(63, 15, 2, 3, '#ffe078');

  // Forward twin crown spires
  px(10, 20, 6, 8, '#1a0f24');
  px(11, 20, 4, 6, '#d9932e');
  px(12, 21, 2, 5, '#ffe89e');
  px(51, 20, 6, 8, '#1a0f24');
  px(52, 20, 4, 6, '#d9932e');
  px(53, 21, 2, 5, '#ffe89e');

  // Main sovereign hull
  px(17, 3, 33, 21, '#7a2b49');
  px(19, 3, 29, 5, '#d9485f');
  px(21, 4, 25, 2, '#ff8e80');
  px(17, 19, 33, 5, '#42172f');

  // Golden armor ribs & crest
  px(19, 6, 3, 16, '#f4b94a');
  px(45, 6, 3, 16, '#f4b94a');
  px(20, 7, 1, 14, '#fff2b8');
  px(46, 7, 1, 14, '#fff2b8');
  px(29, 1, 9, 4, '#f4b94a');
  px(31, 0, 5, 3, '#fff3bf');

  // Celestial Star Reactor Core
  px(26, 9, 15, 11, '#210e24');
  px(27, 10, 13, 9, '#ff4d6d');
  px(28, 11, 11, 7, '#ff9a3d');
  px(29, 12, 9, 5, '#ffe066');
  px(31, 13, 5, 3, '#ffffff');

  // Inner bridge eyes
  px(23, 6, 6, 2, '#6df0ff');
  px(38, 6, 6, 2, '#6df0ff');
  px(25, 6, 2, 1, '#ffffff');
  px(40, 6, 2, 1, '#ffffff');

  // Sovereign mandible cannon
  px(26, 24, 15, 7, '#692a47');
  px(27, 24, 13, 3, '#f4b94a');
  px(30, 27, 7, 6, '#ff5c6c');
  px(31, 28, 5, 5, '#ffe078');
  px(32, 30, 3, 4, '#ffffff');

  return c;
}

// Procedural pixel-art asteroid with shading, highlights & craters
function buildAsteroid(sizePx: number, seed: number): HTMLCanvasElement {
  const c = makeCanvas(sizePx, sizePx);
  const ctx = c.getContext('2d')!;
  const half = (sizePx - 1) / 2;
  const maxR = half - 1;

  // deterministic pseudo-random
  let s = seed * 9301 + 49297;
  const rand = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };

  // angular radius lobes
  const lobes = 6 + (seed % 3);
  const phase1 = rand() * Math.PI * 2;
  const phase2 = rand() * Math.PI * 2;

  const inside = (x: number, y: number): boolean => {
    const dx = x - half;
    const dy = y - half;
    const dist = Math.hypot(dx, dy);
    const a = Math.atan2(dy, dx);
    const r =
      maxR *
      (0.84 +
        0.11 * Math.cos(a * lobes + phase1) +
        0.06 * Math.sin(a * 3 + phase2));
    return dist <= r;
  };

  const craters: Array<{ x: number; y: number; r: number }> = [];
  const craterCount = sizePx >= 24 ? 4 : sizePx >= 15 ? 2 : 1;
  for (let i = 0; i < craterCount; i++) {
    const ang = rand() * Math.PI * 2;
    const dist = rand() * maxR * 0.48;
    craters.push({
      x: half + Math.cos(ang) * dist,
      y: half + Math.sin(ang) * dist,
      r: Math.max(1.4, sizePx * (0.12 + rand() * 0.08)),
    });
  }

  for (let y = 0; y < sizePx; y++) {
    for (let x = 0; x < sizePx; x++) {
      if (!inside(x, y)) continue;
      // check border for crisp dark outline
      const isEdge =
        !inside(x - 1, y) ||
        !inside(x + 1, y) ||
        !inside(x, y - 1) ||
        !inside(x, y + 1);
      if (isEdge) {
        ctx.fillStyle = '#241e2e';
        ctx.fillRect(x, y, 1, 1);
        continue;
      }
      // top-left light shading (warm cosmic grey-brown rock)
      const nx = (x - half) / maxR;
      const ny = (y - half) / maxR;
      const light = -(nx * 0.6 + ny * 0.72);
      const speck = rand();

      let color = '#6e6578';
      if (light > 0.34) color = '#b8a9b8';
      else if (light > 0.08) color = '#8d8094';
      else if (light < -0.35) color = '#3c3447';
      else if (light < -0.1) color = '#53495e';

      if (speck > 0.92 && light > 0) color = '#cfc2cf';
      else if (speck < 0.07) color = '#463d52';

      // crater carving
      for (const cr of craters) {
        const cd = Math.hypot(x - cr.x, y - cr.y);
        if (cd < cr.r) {
          if (x - cr.x < 0 && y - cr.y < 0) color = '#3c3447';
          else color = '#51475c';
        } else if (cd < cr.r + 0.9 && (x - cr.x) + (y - cr.y) > 0) {
          color = '#a698ab';
        }
      }

      ctx.fillStyle = color;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return c;
}

// Collectible Power-Up capsules (13x13) with crisp icon symbols
function buildPowerUp(
  bg: string,
  hi: string,
  lo: string,
  iconRows: string[]
): HTMLCanvasElement {
  const c = makeCanvas(13, 13);
  const ctx = c.getContext('2d')!;
  const px = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };

  // Octagonal glowing badge
  px(3, 0, 7, 13, '#101324');
  px(1, 1, 11, 11, '#101324');
  px(0, 3, 13, 7, '#101324');

  px(3, 1, 7, 11, bg);
  px(1, 3, 11, 7, bg);
  px(2, 2, 9, 9, bg);

  // Inner highlight border
  px(3, 1, 7, 1, hi);
  px(2, 2, 1, 1, hi);
  px(1, 3, 1, 3, hi);

  // Inner bottom bevel
  px(3, 11, 7, 1, lo);
  px(10, 10, 1, 1, lo);
  px(11, 7, 1, 3, lo);

  // Symbol (7x7 centered at 3,3)
  for (let y = 0; y < iconRows.length; y++) {
    for (let x = 0; x < iconRows[y].length; x++) {
      const ch = iconRows[y][x];
      if (ch === 'w') px(3 + x, 3 + y, 1, 1, '#ffffff');
      else if (ch === 'd') px(3 + x, 3 + y, 1, 1, lo);
    }
  }
  return c;
}

// Banded ringed gas giant (pixel-dithered Saturn-like planet)
function buildGasGiant(): HTMLCanvasElement {
  const w = 136;
  const h = 86;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d')!;
  const cx = w / 2;
  const cy = h / 2;
  const r = 27;

  const bands = [
    '#e8b982',
    '#d99562',
    '#f2cf9e',
    '#c47551',
    '#e3aa74',
    '#9e5a49',
    '#c9825d',
    '#7d4240',
  ];

  // Back ring half
  for (let y = Math.floor(cy - 22); y <= Math.ceil(cy + 22); y++) {
    for (let x = 2; x < w - 2; x++) {
      const dx = x - cx;
      const dy = y - cy;
      // Rotate ring -18 degrees
      const ang = -0.3;
      const rx = dx * Math.cos(ang) - dy * Math.sin(ang);
      const ry = dx * Math.sin(ang) + dy * Math.cos(ang);
      const ell = (rx * rx) / (60 * 60) + (ry * ry) / (12 * 12);
      if (ell > 0.42 && ell < 1.0 && ry < 0) {
        if ((x + y) % 2 === 0 || (ell > 0.56 && ell < 0.72) || (ell > 0.8 && ell < 0.92)) {
          ctx.fillStyle = ell > 0.74 ? '#c9a68b' : '#9c786e';
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
  }

  // Planet sphere with dithered lighting terminator
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      const dx = x - cx;
      const dy = y - cy;
      const d = Math.hypot(dx, dy);
      if (d <= r) {
        const bayer = ((x & 1) * 2 + (y & 1)) / 4 - 0.375;
        const bandIdx = Math.max(
          0,
          Math.min(
            bands.length - 1,
            Math.floor(((dy + r) / (r * 2)) * bands.length + bayer * 0.45)
          )
        );
        const light = (-dx * 0.65 - dy * 0.48) / r + bayer * 0.2;
        if (light < -0.58) {
          ctx.fillStyle = '#18142b';
        } else if (light < -0.22) {
          ctx.fillStyle = '#3b283f';
        } else {
          ctx.fillStyle = bands[bandIdx];
        }
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }

  // Front ring half
  for (let y = Math.floor(cy - 22); y <= Math.ceil(cy + 22); y++) {
    for (let x = 2; x < w - 2; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const ang = -0.3;
      const rx = dx * Math.cos(ang) - dy * Math.sin(ang);
      const ry = dx * Math.sin(ang) + dy * Math.cos(ang);
      const ell = (rx * rx) / (60 * 60) + (ry * ry) / (12 * 12);
      if (ell > 0.42 && ell < 1.0 && ry >= 0) {
        const gap = ell > 0.72 && ell < 0.78;
        if (!gap) {
          const shadow = rx > 18 && ry < 6;
          if (shadow) {
            ctx.fillStyle = '#2d2138';
          } else if (ell > 0.86 || (ell > 0.56 && ell < 0.66)) {
            ctx.fillStyle = '#f0d4b4';
          } else {
            ctx.fillStyle = '#cca583';
          }
          if ((x + y) % 2 === 0 || ell > 0.54) {
            ctx.fillRect(x, y, 1, 1);
          }
        }
      }
    }
  }

  return c;
}

// Cratered teal ice moon
function buildIceMoon(): HTMLCanvasElement {
  const size = 40;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d')!;
  const half = size / 2;
  const r = 17;

  const craters = [
    { x: half - 5, y: half - 4, r: 4 },
    { x: half + 4, y: half + 3, r: 5 },
    { x: half - 7, y: half + 6, r: 2.5 },
    { x: half + 2, y: half - 9, r: 2.2 },
  ];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - half;
      const dy = y - half;
      const d = Math.hypot(dx, dy);
      if (d <= r) {
        const bayer = ((x & 1) * 2 + (y & 1)) / 4 - 0.375;
        const light = (-dx * 0.65 - dy * 0.55) / r + bayer * 0.22;
        let col = '#4f7f99';
        if (light > 0.42) col = '#a9dce3';
        else if (light > 0.08) col = '#71aab8';
        else if (light < -0.5) col = '#151c33';
        else if (light < -0.18) col = '#2a415c';

        for (const cr of craters) {
          const cd = Math.hypot(x - cr.x, y - cr.y);
          if (cd < cr.r) {
            col = light < -0.18 ? '#151c33' : '#3d6882';
          }
        }
        ctx.fillStyle = col;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  return c;
}

// Small distant coral-ochre planet
function buildCoralPlanet(): HTMLCanvasElement {
  const size = 28;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d')!;
  const half = size / 2;
  const r = 11.5;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - half;
      const dy = y - half;
      const d = Math.hypot(dx, dy);
      if (d <= r) {
        const bayer = ((x & 1) * 2 + (y & 1)) / 4 - 0.375;
        const light = (-dx * 0.7 - dy * 0.5) / r + bayer * 0.22;
        let col = '#b35663';
        if (light > 0.42) col = '#f0a686';
        else if (light > 0.1) col = '#d9786e';
        else if (light < -0.45) col = '#1f1630';
        else if (light < -0.15) col = '#5e2c45';
        ctx.fillStyle = col;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  return c;
}

// Dithered distant spiral galaxy
function buildGalaxy(outer: string, mid: string, core: string, seed: number): HTMLCanvasElement {
  const w = 96;
  const h = 56;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d')!;
  const cx = w / 2;
  const cy = h / 2;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (x - cx) * 0.6;
      const dy = (y - cy) * 1.15;
      const dist = Math.hypot(dx, dy);
      if (dist > 28) continue;
      const theta = Math.atan2(dy, dx);
      const spiral = Math.sin(theta * 2 + dist * 0.28 + seed);
      const glow = Math.max(0, 1 - dist / 26);
      const density = glow * 0.65 + (spiral * 0.5 + 0.5) * glow * 0.65;
      const hash = (((x * 37 + y * 17 + seed * 13) % 100) / 100);

      if (dist < 4 && hash < 0.92) {
        ctx.fillStyle = core;
        ctx.fillRect(x, y, 1, 1);
      } else if (dist < 9 && density > 0.55 && hash < 0.72) {
        ctx.fillStyle = mid;
        ctx.fillRect(x, y, 1, 1);
      } else if (density > 0.48 && hash < density * 0.36) {
        ctx.fillStyle = outer;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  return c;
}

export interface PlayerSkinSprites {
  straight: HTMLCanvasElement;
  left: HTMLCanvasElement;
  right: HTMLCanvasElement;
  flash: HTMLCanvasElement;
}

export interface SpriteBank {
  player: PlayerSkinSprites;
  playerSkins: {
    default: PlayerSkinSprites;
    crimson: PlayerSkinSprites;
    sovereign: PlayerSkinSprites;
  };
  enemies: {
    scout: HTMLCanvasElement;
    scoutFlash: HTMLCanvasElement;
    wasp: HTMLCanvasElement;
    waspFlash: HTMLCanvasElement;
    cruiser: HTMLCanvasElement;
    cruiserFlash: HTMLCanvasElement;
    interceptor: HTMLCanvasElement;
    interceptorFlash: HTMLCanvasElement;
    boss: HTMLCanvasElement;
    bossFlash: HTMLCanvasElement;
    finalBoss: HTMLCanvasElement;
    finalBossFlash: HTMLCanvasElement;
  };
  asteroids: {
    large: HTMLCanvasElement[];
    medium: HTMLCanvasElement[];
    small: HTMLCanvasElement[];
  };
  asteroidsFlash: {
    large: HTMLCanvasElement[];
    medium: HTMLCanvasElement[];
    small: HTMLCanvasElement[];
  };
  powerUps: {
    spread: HTMLCanvasElement;
    rapid: HTMLCanvasElement;
    shield: HTMLCanvasElement;
    heal: HTMLCanvasElement;
    nova: HTMLCanvasElement;
  };
  planets: {
    gasGiant: HTMLCanvasElement;
    iceMoon: HTMLCanvasElement;
    coralPlanet: HTMLCanvasElement;
  };
  galaxies: {
    galaxyAmber: HTMLCanvasElement;
    galaxyIndigo: HTMLCanvasElement;
    galaxyTeal: HTMLCanvasElement;
  };
}

let cachedBank: SpriteBank | null = null;

function buildSkinSet(palette: Palette): PlayerSkinSprites {
  const straight = bakeMatrix(PLAYER_STRAIGHT, palette);
  return {
    straight,
    left: bakeMatrix(PLAYER_LEFT, palette),
    right: bakeMatrix(PLAYER_RIGHT, palette),
    flash: bakeWhiteMask(straight),
  };
}

export function getSprites(): SpriteBank {
  if (cachedBank) return cachedBank;

  const defaultSkin = buildSkinSet(PLAYER_PALETTE);
  const crimsonSkin = buildSkinSet(PLAYER_CRIMSON_PALETTE);
  const sovereignSkin = buildSkinSet(PLAYER_SOVEREIGN_PALETTE);

  const scout = bakeMatrix(SCOUT_ROWS, SCOUT_PALETTE);
  const wasp = bakeMatrix(WASP_ROWS, WASP_PALETTE);
  const cruiser = bakeMatrix(CRUISER_ROWS, CRUISER_PALETTE);
  const interceptor = bakeMatrix(INTERCEPTOR_ROWS, INTERCEPTOR_PALETTE);
  const boss = buildBossSprite();
  const finalBoss = buildFinalBossSprite();

  const largeAst = [buildAsteroid(28, 3), buildAsteroid(28, 11)];
  const medAst = [buildAsteroid(19, 7), buildAsteroid(19, 19)];
  const smallAst = [buildAsteroid(12, 5), buildAsteroid(12, 17)];

  cachedBank = {
    player: defaultSkin,
    playerSkins: {
      default: defaultSkin,
      crimson: crimsonSkin,
      sovereign: sovereignSkin,
    },
    enemies: {
      scout,
      scoutFlash: bakeWhiteMask(scout),
      wasp,
      waspFlash: bakeWhiteMask(wasp),
      cruiser,
      cruiserFlash: bakeWhiteMask(cruiser),
      interceptor,
      interceptorFlash: bakeWhiteMask(interceptor),
      boss,
      bossFlash: bakeWhiteMask(boss),
      finalBoss,
      finalBossFlash: bakeWhiteMask(finalBoss, '#fff6cc'),
    },
    asteroids: {
      large: largeAst,
      medium: medAst,
      small: smallAst,
    },
    asteroidsFlash: {
      large: largeAst.map((s) => bakeWhiteMask(s, '#fff0c4')),
      medium: medAst.map((s) => bakeWhiteMask(s, '#fff0c4')),
      small: smallAst.map((s) => bakeWhiteMask(s, '#fff0c4')),
    },
    powerUps: {
      spread: buildPowerUp('#f5a623', '#ffe599', '#99580d', [
        'w..w..w',
        'w..w..w',
        '.w.w.w.',
        '..www..',
        '...w...',
        '...w...',
        '...w...',
      ]),
      rapid: buildPowerUp('#38d98c', '#b8ffe0', '#16784b', [
        '..www..',
        '.ww....',
        'wwwww..',
        '..ww...',
        '.ww....',
        'ww.....',
        'w......',
      ]),
      shield: buildPowerUp('#3cb8ff', '#c2ebff', '#165a99', [
        '.wwwww.',
        'wwwwwww',
        'wwdwdww',
        'wwwwwww',
        '.wwwww.',
        '..www..',
        '...w...',
      ]),
      heal: buildPowerUp('#ff5e6c', '#ffd1d6', '#992233', [
        '..www..',
        '..www..',
        'wwwwwww',
        'wwwwwww',
        'wwwwwww',
        '..www..',
        '..www..',
      ]),
      nova: buildPowerUp('#ffd166', '#fff6d6', '#ad7213', [
        '...w...',
        '..www..',
        '.w.w.w.',
        'wwwwwww',
        '.w.w.w.',
        '..www..',
        '...w...',
      ]),
    },
    planets: {
      gasGiant: buildGasGiant(),
      iceMoon: buildIceMoon(),
      coralPlanet: buildCoralPlanet(),
    },
    galaxies: {
      galaxyAmber: buildGalaxy('#472e4f', '#8c5a6c', '#f5cb9a', 1.2),
      galaxyIndigo: buildGalaxy('#292a5e', '#4c5496', '#b8ccff', 2.8),
      galaxyTeal: buildGalaxy('#1d3d52', '#357380', '#9ef0e6', 4.1),
    },
  };

  return cachedBank;
}
