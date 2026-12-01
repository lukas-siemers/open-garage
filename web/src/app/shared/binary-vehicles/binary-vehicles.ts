/**
 * Binary vehicles: an SUV, a sedan and a pickup truck built in 3D from flickering 0s and 1s,
 * slowly rotating and morphing into each other in a loop. Canvas 2D, no dependencies,
 * transparent background.
 *
 * Framework-free: give it a <canvas> and call destroy() when done. The Angular component next to
 * this file wraps it; a React wrapper is a few lines (see docs/binary-vehicles.md).
 *
 * How it works
 *  1. Each vehicle is hand-drawn as a side profile (vector paths: body, windows, wheels, seams,
 *     lights) in a 1000 x 400 box and rendered once to an offscreen mask: red = body,
 *     green = contour lines.
 *  2. The profile becomes a 3D point cloud: contours and panels on both sides of the car (at its
 *     real width), the roofline, hood and trunk swept across the width as top surfaces, front and
 *     rear faces, and tyre treads with thickness.
 *  3. Points are sorted along the vehicle's length, so particle i sits at a similar spot in every
 *     vehicle and a morph moves each digit a short way, like data reorganising.
 *  4. Each frame every point is rotated (yaw, plus a slight downward view) and projected with
 *     perspective: nearer digits are larger and brighter. Each digit flips between 0 and 1 on
 *     its own timer.
 *  5. Digits are pre-rendered sprites (2 digits x 3 sizes x 3 tones), so a frame is ~2,000
 *     drawImage calls with no text layout. Cheap enough for 60 FPS on phones.
 */

export interface BinaryVehiclesOptions {
  /** Main digit colour. */
  amber?: string;
  /** Highlight digit colour. */
  ivory?: string;
  /** Multiplies the particle count (1 = default, picked from the canvas size). */
  density?: number;
  /** Seconds each vehicle stays formed. */
  holdSeconds?: number;
  /** Seconds a morph from one vehicle to the next takes. */
  morphSeconds?: number;
  /** Seconds per full turn; 0 stops the rotation. */
  turnSeconds?: number;
}

const BOX_W = 1000;
const BOX_H = 400;
const MASK_SCALE = 0.5; // mask is 500 x 200 px; 1 mask px = 2 box units
const AMBIENT_SHARE = 0.06; // share of digits that float freely around the vehicle
const TAU = Math.PI * 2;

// ---------------------------------------------------------------------------------------------
// Vehicle side profiles, facing right, in a 1000 x 400 box (made 3D by buildVehicle below). SVG path syntax, read by Path2D.
// Wheel arches are drawn into the body outline with SVG arcs (A ...), so the body wraps the tyres.
// ---------------------------------------------------------------------------------------------

interface Wheel {
  x: number;
  y: number;
  r: number;
}

interface VehicleShape {
  name: string;
  body: string; // filled outline
  windows: string; // cut out of the body (glass)
  lines: string; // contour details: seams, belt line, lights, mirror, rails
  wheels: Wheel[];
  /** Half the vehicle's width, in profile units (the vehicles are ~930 long). */
  halfWidth: number;
}

const VEHICLES: VehicleShape[] = [
  {
    name: 'SUV',
    body:
      'M 38 298 C 34 260 36 200 44 160 C 48 135 60 122 90 118 L 610 112 C 640 113 660 125 680 145 ' +
      'L 742 205 L 905 220 C 945 226 962 240 966 268 L 968 312 L 866 312 A 76 76 0 0 0 714 312 ' +
      'L 281 312 A 76 76 0 0 0 129 312 L 40 312 Z',
    windows:
      'M 70 140 C 74 132 82 130 95 130 L 215 130 L 215 196 L 62 196 Z ' +
      'M 230 130 L 430 128 L 430 196 L 230 196 Z ' +
      'M 445 128 L 600 126 C 625 127 640 137 655 152 L 700 198 L 445 198 Z',
    lines:
      'M 120 104 L 560 100 M 150 104 L 150 116 M 530 100 L 530 112 ' + // roof rails
      'M 50 208 L 920 216 ' + // belt line
      'M 225 200 L 228 292 M 437 200 L 440 300 M 700 205 L 712 290 ' + // door seams
      'M 300 230 L 330 230 M 505 232 L 535 232 ' + // door handles
      'M 900 230 L 952 240 L 952 252 L 906 246 Z ' + // headlight
      'M 40 152 L 58 152 L 56 202 L 40 202 Z ' + // taillight
      'M 690 186 L 720 180 L 724 200 L 696 204 Z', // mirror
    wheels: [
      { x: 205, y: 312, r: 64 },
      { x: 790, y: 312, r: 64 },
    ],
    halfWidth: 190,
  },
  {
    name: 'Sedan',
    body:
      'M 40 300 C 32 270 38 248 62 238 L 250 228 C 285 222 300 190 335 168 C 370 150 520 142 585 150 ' +
      'C 625 156 665 190 705 222 L 880 240 C 935 248 962 262 966 290 L 968 318 L 843 318 ' +
      'A 68 68 0 0 0 707 318 L 283 318 A 68 68 0 0 0 147 318 L 42 318 Z',
    windows:
      'M 345 182 C 372 166 420 162 468 161 L 468 224 L 318 228 C 325 210 333 195 345 182 Z ' +
      'M 482 161 C 540 160 590 163 612 170 C 640 185 662 205 680 222 L 482 224 Z',
    lines:
      'M 66 258 L 935 270 ' + // belt / character line
      'M 475 232 L 478 306 M 690 234 L 700 300 ' + // door seams
      'M 395 248 L 425 248 M 600 252 L 630 252 ' + // door handles
      'M 905 252 L 952 262 L 950 274 L 910 268 Z ' + // headlight
      'M 46 248 L 82 243 L 84 262 L 44 266 Z ' + // taillight
      'M 652 208 L 680 203 L 684 222 L 658 224 Z', // mirror
    wheels: [
      { x: 215, y: 318, r: 58 },
      { x: 775, y: 318, r: 58 },
    ],
    halfWidth: 172,
  },
  {
    name: 'Pickup truck',
    body:
      'M 36 305 L 36 212 L 395 212 L 398 128 C 400 120 408 116 420 116 L 585 114 C 605 115 618 122 630 135 ' +
      'L 700 200 L 902 216 C 942 222 960 236 965 262 L 968 315 L 864 315 A 74 74 0 0 0 716 315 ' +
      'L 289 315 A 74 74 0 0 0 141 315 L 38 315 Z',
    windows:
      'M 418 132 L 520 130 L 520 196 L 418 196 Z ' +
      'M 534 130 L 588 129 C 600 129 610 134 618 142 L 668 196 L 534 196 Z',
    lines:
      'M 40 224 L 392 224 ' + // bed rail
      'M 396 212 L 398 304 ' + // gap between bed and cab
      'M 52 218 L 52 302 ' + // tailgate edge
      'M 410 208 L 930 222 ' + // belt line
      'M 527 202 L 530 306 ' + // door seam
      'M 560 232 L 590 232 ' + // door handle
      'M 900 226 L 952 236 L 952 250 L 905 244 Z ' + // headlight
      'M 38 228 L 54 228 L 54 262 L 38 262 Z ' + // taillight
      'M 660 182 L 690 176 L 694 196 L 666 200 Z', // mirror
    wheels: [
      { x: 215, y: 315, r: 62 },
      { x: 790, y: 315, r: 62 },
    ],
    halfWidth: 185,
  },
];

interface Point {
  x: number;
  y: number;
}

interface Point3 {
  x: number;
  y: number;
  z: number;
  edge: boolean;
}

/** Small seeded RNG, so every page load lays digits out the same way (no "lucky/unlucky" loads). */
function rng(seed: number): () => number {
  let s = seed % 2147483647 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

interface Mask {
  fill: Point[];
  edge: Point[];
  /** Top of the body for each mask column (NaN where empty): the roofline, hood and trunk. */
  top: Float32Array;
  /** Front-most and rear-most body x for each mask row (NaN where empty). */
  front: Float32Array;
  rear: Float32Array;
}

/** Renders a vehicle's side profile to an offscreen mask and reads it back. */
function sampleVehicle(shape: VehicleShape): Mask {
  const w = BOX_W * MASK_SCALE;
  const h = BOX_H * MASK_SCALE;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.scale(MASK_SCALE, MASK_SCALE);

  const body = new Path2D(shape.body);
  const windows = new Path2D(shape.windows);
  const lines = new Path2D(shape.lines);

  // Red channel: body without glass, plus tyres (ring) and hubs.
  ctx.fillStyle = '#f00';
  ctx.fill(body);
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fill(windows);
  ctx.globalCompositeOperation = 'source-over';
  for (const wheel of shape.wheels) {
    const ring = new Path2D();
    ring.arc(wheel.x, wheel.y, wheel.r, 0, TAU);
    ring.arc(wheel.x, wheel.y, wheel.r * 0.6, 0, TAU, true);
    ctx.fill(ring, 'evenodd');
    ctx.beginPath();
    ctx.arc(wheel.x, wheel.y, wheel.r * 0.2, 0, TAU);
    ctx.fill();
  }

  // Green channel (added on top): every contour that makes the vehicle recognisable.
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = '#0f0';
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.lineWidth = 7;
  ctx.stroke(body);
  ctx.lineWidth = 6;
  ctx.stroke(windows);
  ctx.lineWidth = 5;
  ctx.stroke(lines);
  for (const wheel of shape.wheels) {
    // The tyre is a thick ring of contour digits: wheels are what make a vehicle read as one.
    ctx.lineWidth = wheel.r * 0.34;
    ctx.beginPath();
    ctx.arc(wheel.x, wheel.y, wheel.r * 0.83, 0, TAU);
    ctx.stroke();
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(wheel.x, wheel.y, wheel.r * 0.6, 0, TAU);
    ctx.stroke();
    for (let k = 0; k < 5; k++) {
      // spokes
      const a = (k / 5) * TAU - Math.PI / 2;
      ctx.beginPath();
      ctx.moveTo(wheel.x + Math.cos(a) * wheel.r * 0.22, wheel.y + Math.sin(a) * wheel.r * 0.22);
      ctx.lineTo(wheel.x + Math.cos(a) * wheel.r * 0.58, wheel.y + Math.sin(a) * wheel.r * 0.58);
      ctx.stroke();
    }
  }

  // Body outline only (no wheels), for the top surface and the front and rear faces.
  const outline = document.createElement('canvas');
  outline.width = w;
  outline.height = h;
  const o = outline.getContext('2d', { willReadFrequently: true })!;
  o.scale(MASK_SCALE, MASK_SCALE);
  o.fill(body);
  const outlineData = o.getImageData(0, 0, w, h).data;

  const data = ctx.getImageData(0, 0, w, h).data;
  const fill: Point[] = [];
  const edge: Point[] = [];
  const top = new Float32Array(w).fill(NaN);
  const front = new Float32Array(h).fill(NaN);
  const rear = new Float32Array(h).fill(NaN);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const p = { x: x / MASK_SCALE, y: y / MASK_SCALE };
      if (data[i + 1] > 128) edge.push(p);
      else if (data[i] > 128) fill.push(p);
      if (outlineData[i + 3] > 128) {
        if (Number.isNaN(top[x])) top[x] = p.y;
        if (Number.isNaN(rear[y])) rear[y] = p.x;
        front[y] = p.x;
      }
    }
  }
  return { fill, edge, top, front, rear };
}

/** Picks `count` points (with jitter) from a pool, roughly evenly spread. */
function pick(pool: Point[], count: number, random: () => number): Point[] {
  const out: Point[] = [];
  for (let k = 0; k < count; k++) {
    // Stratified: one random point from each slice of the pool, so no clumps or gaps.
    const index = Math.min(pool.length - 1, Math.floor(((k + random()) / count) * pool.length));
    const p = pool[index];
    out.push({ x: p.x + (random() - 0.5) / MASK_SCALE, y: p.y + (random() - 0.5) / MASK_SCALE });
  }
  return out;
}

/** Indices of a mask array that have a value. */
function filled(values: Float32Array): number[] {
  const out: number[] = [];
  values.forEach((v, i) => {
    if (!Number.isNaN(v)) out.push(i);
  });
  return out;
}

/**
 * Turns a side profile into `count` 3D points centred on the origin (x along the vehicle,
 * y down, z across). Shares: side contours 52%, side panels 9%, top surface 20%,
 * front and rear faces 8%, tyre treads 11%.
 */
function buildVehicle(shape: VehicleShape, count: number, random: () => number): Point3[] {
  const mask = sampleVehicle(shape);
  const half = shape.halfWidth;
  const side = () => (random() < 0.5 ? -half : half);
  const cx = BOX_W / 2;
  const cy = 245; // roughly the vehicle's vertical middle
  const out: Point3[] = [];
  const add = (x: number, y: number, z: number, edge: boolean) => out.push({ x: x - cx, y: y - cy, z, edge });

  const nEdge = Math.round(count * 0.52);
  const nFill = Math.round(count * 0.09);
  const nTop = Math.round(count * 0.2);
  const nEnds = Math.round(count * 0.08);
  const nTread = count - nEdge - nFill - nTop - nEnds;

  for (const p of pick(mask.edge, nEdge, random)) add(p.x, p.y, side(), true);
  for (const p of pick(mask.fill, nFill, random)) add(p.x, p.y, side(), false);

  // Top surface: the roofline swept across the width. Roofs are narrower than the body
  // ("tumblehome"), so the higher the surface, the narrower the sweep.
  const columns = filled(mask.top);
  const tops = columns.map((c) => mask.top[c]);
  const topMin = Math.min(...tops);
  const topMax = Math.max(...tops);
  for (let k = 0; k < nTop; k++) {
    const c = columns[Math.floor(random() * columns.length)];
    const y = mask.top[c];
    const taper = 0.8 + 0.18 * ((y - topMin) / Math.max(1, topMax - topMin));
    // Every fourth point traces the surface's side edges, so the top reads as a shape, not a haze.
    const rim = k % 4 === 0;
    const z = rim ? Math.sign(random() - 0.5) * half * taper : (random() * 2 - 1) * half * taper;
    add((c + random()) / MASK_SCALE, y + random() * 3, z, rim);
  }

  // Front and rear faces.
  const rows = filled(mask.front);
  for (let k = 0; k < nEnds; k++) {
    const r = rows[Math.floor(random() * rows.length)];
    const atFront = random() < 0.55;
    const x = atFront ? mask.front[r] : mask.rear[r];
    add(x + (atFront ? -random() * 6 : random() * 6), r / MASK_SCALE, (random() * 2 - 1) * half * 0.92, false);
  }

  // Tyre treads: each wheel is a cylinder at the side of the car, not a flat disc.
  const tyreWidth = half * 0.3;
  for (let k = 0; k < nTread; k++) {
    const wheel = shape.wheels[Math.floor(random() * shape.wheels.length)];
    const a = random() * TAU;
    const r = wheel.r * (0.96 + random() * 0.04);
    const z = Math.sign(random() - 0.5) * (half - random() * tyreWidth);
    add(wheel.x + Math.cos(a) * r, wheel.y + Math.sin(a) * r, z, true);
  }

  return out;
}

function shuffle<T>(items: T[], random: () => number): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

const CAMERA_DISTANCE = 1700; // perspective strength: smaller = stronger
const PITCH = 0.3; // look down slightly, so roofs and hoods are visible
const STILL_ANGLE = -0.62; // three-quarter front view (for reduced motion)

export class BinaryVehicles {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly amber: string;
  private readonly ivory: string;
  private readonly density: number;
  private readonly hold: number;
  private readonly morph: number;
  private readonly turn: number;

  // Layout (CSS pixels)
  private width = 0;
  private height = 0;
  private dpr = 1;
  private scale = 1; // world units -> CSS px
  private centerX = 0;
  private centerY = 0;
  private digitPx = 8; // base digit size in world units

  // Particles (struct of arrays, for speed). Positions are x, y, z triples in world units.
  private count = 0;
  private targets: Float32Array[] = []; // per vehicle
  private onEdge: Uint8Array[] = []; // per vehicle: 1 if the digit is on a contour there
  private cloud!: Float32Array; // starting positions: a loose cloud of data
  private size!: Uint8Array; // 0 small, 1 medium, 2 large
  private tone!: Uint8Array; // 0 amber, 1 ivory
  private digit!: Uint8Array; // 0 or 1
  private nextFlip!: Float32Array; // time of the next 0/1 flip
  private flipRate!: Float32Array; // mean seconds between flips
  private baseAlpha!: Float32Array;
  private flash!: Float32Array; // 0..1, decays
  private delay!: Float32Array; // morph wave delay, 0..0.45
  private scatter!: Float32Array; // where a digit drifts mid-morph (x, y, z)
  private phase!: Float32Array; // drift phase
  private ambient!: Uint8Array; // 1 = floats freely, never part of the vehicle

  // Sprites[digit][size][tone]: tone 0 amber, 1 ivory, 2 flash (ivory with a soft glow)
  private sprites: HTMLCanvasElement[][][] = [];

  // Timeline
  private time = 0;
  private stage = 0; // vehicle the particles are heading to
  private from: Float32Array | null = null; // positions the current morph started from
  private fromEdge: Uint8Array | null = null;
  private stageStart = 0;
  private frame = 0;
  private lastNow = 0;
  private running = false;
  private visible = true;
  private reducedMotion = false;

  private readonly resizeObserver: ResizeObserver;
  private readonly intersectionObserver: IntersectionObserver;
  private readonly motionQuery: MediaQueryList;
  private readonly onMotionChange = () => this.applyMotionPreference();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    options: BinaryVehiclesOptions = {},
  ) {
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) throw new Error('Canvas 2D is not supported');
    this.ctx = ctx;
    this.amber = options.amber ?? '#f2a540';
    this.ivory = options.ivory ?? '#f6eedb';
    this.density = options.density ?? 1;
    this.hold = options.holdSeconds ?? 3.6;
    this.morph = options.morphSeconds ?? 3;
    this.turn = options.turnSeconds ?? 22;

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);

    // Pause while scrolled off screen; the browser already pauses rAF in background tabs.
    this.intersectionObserver = new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
      this.updateLoop();
    });
    this.intersectionObserver.observe(canvas);

    this.motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
    this.motionQuery.addEventListener('change', this.onMotionChange);
    this.reducedMotion = this.motionQuery.matches;

    this.resize();
  }

  /** Stops the animation and removes every listener. Call when the canvas is removed. */
  destroy(): void {
    this.running = false;
    cancelAnimationFrame(this.frame);
    this.resizeObserver.disconnect();
    this.intersectionObserver.disconnect();
    this.motionQuery.removeEventListener('change', this.onMotionChange);
  }

  // --- setup ---------------------------------------------------------------------------------

  private resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return;
    this.width = rect.width;
    this.height = rect.height;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(rect.width * this.dpr);
    this.canvas.height = Math.round(rect.height * this.dpr);

    // Fit a side-on vehicle (the widest it gets while turning), with a little room around it.
    this.scale = Math.min((rect.width * 0.9) / 1080, (rect.height * 0.86) / 560);
    this.centerX = rect.width / 2;
    this.centerY = rect.height / 2;

    if (this.count === 0) this.build();
    this.buildSprites();
    this.updateLoop();
    if (!this.running) this.draw(); // reduced motion or off screen: still show a frame
  }

  private build(): void {
    const random = rng(20181);
    // About one digit per 100 px² of canvas. At least 1,100 so small screens still show detail,
    // at most 2,400 so phones keep 60 FPS.
    this.count = Math.round(Math.min(2400, Math.max(1100, (this.width * this.height) / 100)) * this.density);
    const n = this.count;
    const ambientCount = Math.round(n * AMBIENT_SHARE);
    const vehicleCount = n - ambientCount;

    this.cloud = new Float32Array(n * 3);
    this.size = new Uint8Array(n);
    this.tone = new Uint8Array(n);
    this.digit = new Uint8Array(n);
    this.nextFlip = new Float32Array(n);
    this.flipRate = new Float32Array(n);
    this.baseAlpha = new Float32Array(n);
    this.flash = new Float32Array(n);
    this.delay = new Float32Array(n);
    this.scatter = new Float32Array(n * 3);
    this.phase = new Float32Array(n);
    this.ambient = new Uint8Array(n);

    // Which digits float freely (ambient) and which build the vehicles, mixed at random.
    const order = shuffle([...Array(n).keys()], random);
    const vehicleSlots: number[] = [];
    for (let i = 0; i < n; i++) {
      if (order[i] < ambientCount) this.ambient[i] = 1;
      else vehicleSlots.push(i);
    }

    const floating = (out: Float32Array, i: number, spread: number) => {
      out[i * 3] = (random() * 2 - 1) * 560 * spread;
      out[i * 3 + 1] = (random() * 2 - 1) * 230 * spread;
      out[i * 3 + 2] = (random() * 2 - 1) * 380 * spread;
    };

    // Targets for each vehicle. Sorted by x (along the vehicle), so slot k sits at about the same
    // place in every vehicle: a morph then moves each digit a short way, like data reorganising.
    this.onEdge = [];
    this.targets = VEHICLES.map((shape) => {
      const points = buildVehicle(shape, vehicleCount, random).sort((p, q) => p.x - q.x);
      const out = new Float32Array(n * 3);
      const edgeFlags = new Uint8Array(n);
      vehicleSlots.forEach((slot, k) => {
        out[slot * 3] = points[k].x;
        out[slot * 3 + 1] = points[k].y;
        out[slot * 3 + 2] = points[k].z;
        edgeFlags[slot] = points[k].edge ? 1 : 0;
      });
      for (let i = 0; i < n; i++) if (this.ambient[i]) floating(out, i, 1);
      this.onEdge.push(edgeFlags);
      return out;
    });
    // Digit size follows the spacing between digits: the visible surface (both sides plus the
    // top, about 2.6 x a ~930 x 250 side profile) shared by the vehicle digits.
    this.digitPx = Math.sqrt((930 * 250 * 2.6) / vehicleCount) * 0.8;

    for (let i = 0; i < n; i++) {
      const r = random();
      // Depth: many small dim digits, fewer medium, a few large bright ones.
      const size = r < 0.7 ? 0 : r < 0.93 ? 1 : 2;
      this.size[i] = size;
      this.tone[i] = random() < (size === 2 ? 0.55 : 0.22) ? 1 : 0;
      this.baseAlpha[i] = [0.36, 0.58, 0.85][size] + (random() - 0.5) * 0.16;
      this.digit[i] = random() < 0.5 ? 0 : 1;
      // Most digits flip every 0.6-4 s; one in six is "hot" and flips several times a second.
      this.flipRate[i] = random() < 0.16 ? 0.08 + random() * 0.18 : 0.6 + random() * 3.4;
      this.nextFlip[i] = random() * this.flipRate[i];
      this.phase[i] = random() * TAU;
      // Morphs sweep from the back of the vehicle to the front.
      this.delay[i] = Math.min(0.45, ((this.targets[0][i * 3] + 500) / 1000) * 0.38 + random() * 0.07);
      // Mid-morph the data streams forward and spreads out.
      this.scatter[i * 3] = (0.05 + random() * 0.3) * 1000;
      this.scatter[i * 3 + 1] = (random() - 0.5) * 360;
      this.scatter[i * 3 + 2] = (random() - 0.5) * 420;
      floating(this.cloud, i, 1.15);
    }

    this.from = this.cloud;
    this.fromEdge = null;
    this.stage = 0;
    this.stageStart = 0;
    this.time = 0;
  }

  private buildSprites(): void {
    // Sprites are drawn at the largest size they'll be shown (near the camera) and scaled down.
    const base = Math.max(5, Math.min(13, this.digitPx * this.scale)) * 1.25;
    const sizes = [base, base * 1.35, base * 1.85];
    const font = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';
    this.sprites = [0, 1].map((d) =>
      sizes.map((px) =>
        [this.amber, this.ivory, this.ivory].map((color, tone) => {
          const pad = tone === 2 ? px * 0.6 : 2;
          const c = document.createElement('canvas');
          const w = Math.ceil((px * 0.75 + pad * 2) * this.dpr);
          const h = Math.ceil((px + pad * 2) * this.dpr);
          c.width = w;
          c.height = h;
          const g = c.getContext('2d')!;
          g.scale(this.dpr, this.dpr);
          g.font = `${tone === 0 ? 500 : 600} ${px}px ${font}`;
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillStyle = color;
          if (tone === 2) {
            g.shadowColor = this.amber; // a soft warm halo, only on flashes
            g.shadowBlur = px * 0.5;
          }
          g.fillText(String(d), w / this.dpr / 2, h / this.dpr / 2 + px * 0.04);
          return c;
        }),
      ),
    );
  }

  // --- loop ----------------------------------------------------------------------------------

  private applyMotionPreference(): void {
    this.reducedMotion = this.motionQuery.matches;
    this.updateLoop();
    if (!this.running) this.draw();
  }

  private updateLoop(): void {
    const shouldRun = this.visible && !this.reducedMotion && this.count > 0;
    if (shouldRun && !this.running) {
      this.running = true;
      this.lastNow = performance.now();
      this.frame = requestAnimationFrame(this.tick);
    } else if (!shouldRun && this.running) {
      this.running = false;
      cancelAnimationFrame(this.frame);
    }
  }

  private readonly tick = (now: number) => {
    if (!this.running) return;
    const dt = Math.min(0.05, (now - this.lastNow) / 1000); // clamp after tab switches
    this.lastNow = now;
    this.time += dt;
    this.update(dt);
    this.draw();
    this.frame = requestAnimationFrame(this.tick);
  };

  private update(dt: number): void {
    // Advance to the next vehicle once this one has formed and been held.
    if (this.time - this.stageStart > this.morph + this.hold) {
      this.from = this.targets[this.stage];
      this.fromEdge = this.onEdge[this.stage];
      this.stage = (this.stage + 1) % this.targets.length;
      this.stageStart = this.time;
    }

    const random = Math.random;
    for (let i = 0; i < this.count; i++) {
      if (this.time >= this.nextFlip[i]) {
        this.digit[i] ^= 1;
        this.nextFlip[i] = this.time + this.flipRate[i] * (0.5 + random());
      }
      if (this.flash[i] > 0) this.flash[i] = Math.max(0, this.flash[i] - dt * 3.2);
    }
    // Occasional bright flashes: about 4 per second for 1,000 digits, mostly on larger ones.
    const expected = this.count * dt * 0.004;
    const flashes = Math.floor(expected) + (random() < expected % 1 ? 1 : 0);
    for (let k = 0; k < flashes; k++) {
      const i = Math.floor(random() * this.count);
      if (this.size[i] > 0 || random() < 0.3) this.flash[i] = 1;
    }
  }

  // --- drawing -------------------------------------------------------------------------------

  private draw(): void {
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height); // fully transparent each frame
    if (this.count === 0 || this.sprites.length === 0) return;

    const still = this.reducedMotion;
    const elapsed = still ? this.morph + this.hold / 2 : this.time - this.stageStart;
    const progress = Math.min(1, elapsed / this.morph); // 0..1 through the morph
    const holdProgress = Math.max(0, (elapsed - this.morph) / this.hold);
    const to = this.targets[still ? 0 : this.stage];
    const toEdge = this.onEdge[still ? 0 : this.stage];
    const from = still ? to : (this.from ?? to);
    const fromEdge = still ? toEdge : this.fromEdge;
    const t = this.time;
    const drift = still ? 0 : 1;

    // Camera: turn around the vertical axis, look down slightly, with a gentle bob.
    // The turn eases: slow through side and three-quarter views (where vehicles are easiest to
    // recognise), quicker through the end-on views. Yaw 0 is side-on.
    const turn = this.turn > 0 ? (t / this.turn) * TAU - 0.75 : 0;
    const yaw = still || this.turn <= 0 ? STILL_ANGLE : turn - 0.35 * Math.sin(2 * turn);
    const pitch = PITCH + (still ? 0 : Math.sin(t * 0.4) * 0.03);
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const cosP = Math.cos(pitch);
    const sinP = Math.sin(pitch);
    const s = this.scale;
    // A soft scan band sweeps along each formed vehicle once, like a hologram refresh.
    const scan = still ? -9999 : (-0.15 + holdProgress * 1.3) * 1000 - 500;

    for (let i = 0; i < this.count; i++) {
      // Back-to-front wave: each digit starts its move a little after the one behind it.
      const u = Math.min(1, Math.max(0, (progress - this.delay[i]) / 0.55));
      const e = easeInOut(u);
      const bump = Math.sin(Math.PI * u); // 0 at both ends, 1 mid-morph: the "flowing data" moment
      const a = this.ambient[i];
      const k = a ? 0 : bump;
      const i3 = i * 3;

      let x = from[i3] + (to[i3] - from[i3]) * e + this.scatter[i3] * k;
      let y = from[i3 + 1] + (to[i3 + 1] - from[i3 + 1]) * e + this.scatter[i3 + 1] * k;
      let z = from[i3 + 2] + (to[i3 + 2] - from[i3 + 2]) * e + this.scatter[i3 + 2] * k;
      // Ambient digits wander slowly; vehicle digits shimmer in place.
      const wander = (a ? 16 : 1.8) * drift;
      x += Math.sin(t * (a ? 0.35 : 1.3) + this.phase[i]) * wander;
      y += Math.cos(t * (a ? 0.3 : 1.1) + this.phase[i] * 1.7) * wander;
      z += Math.sin(t * (a ? 0.25 : 0.9) + this.phase[i] * 2.3) * wander;

      // Rotate (yaw, then pitch) and project with perspective.
      const rx = x * cosY + z * sinY;
      const rz0 = -x * sinY + z * cosY;
      const ry = y * cosP - rz0 * sinP;
      const rz = y * sinP + rz0 * cosP;
      const p = CAMERA_DISTANCE / (CAMERA_DISTANCE + rz);
      // Nearer digits are brighter; the far side fades, so it shows through like a hologram
      // without turning the vehicle into haze.
      const depth = Math.min(1, Math.max(0.12, 0.62 - rz / 400));

      // Contour digits are bright, body digits dim: the vehicle reads as a lit wireframe.
      const edge = (fromEdge ? fromEdge[i] * (1 - e) : 0) + toEdge[i] * e;
      let alpha = a
        ? this.baseAlpha[i] * 0.35
        : this.baseAlpha[i] * (0.4 + 0.7 * edge) * (1 - bump * 0.3) * depth;
      const d = (x - scan) / 50;
      alpha += 0.28 * Math.exp(-d * d) * depth;
      const flash = this.flash[i];
      const tone = flash > 0.35 ? 2 : this.tone[i];
      alpha = Math.min(1, alpha + flash * 0.6);
      if (alpha < 0.02) continue;

      const sprite = this.sprites[this.digit[i]][this.size[i]][tone];
      // Sprites are made at near-camera size; scale them down with distance.
      const zoom = p * 0.8;
      const w = (sprite.width / this.dpr) * zoom;
      const h = (sprite.height / this.dpr) * zoom;
      ctx.globalAlpha = alpha;
      ctx.drawImage(
        sprite,
        (this.centerX + rx * p * s - w / 2) * this.dpr,
        (this.centerY + ry * p * s - h / 2) * this.dpr,
        w * this.dpr,
        h * this.dpr,
      );
    }
    ctx.globalAlpha = 1;
  }
}
