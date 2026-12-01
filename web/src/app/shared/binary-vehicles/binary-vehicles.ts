/**
 * Binary vehicles: an SUV, a sedan and a pickup truck drawn entirely from flickering 0s and 1s,
 * morphing into each other in a loop. Canvas 2D, no dependencies, transparent background.
 *
 * Framework-free: give it a <canvas> and call destroy() when done. The Angular component next to
 * this file wraps it; a React wrapper is a few lines (see docs/binary-vehicles.md).
 *
 * How it works
 *  1. Each vehicle is hand-drawn as vector paths (body, windows, wheels, seams, lights) in a
 *     1000 x 400 box, and rendered once to an offscreen mask: red = body, green = contour lines.
 *  2. N target points are sampled from each mask: half on contours (so outlines read crisply),
 *     half inside the body. Sorting targets by x lets particle i travel to a nearby spot in the
 *     next vehicle, so a morph looks like the same data reorganising.
 *  3. Each frame, every particle (one digit) is positioned between its current and next target,
 *     with a scatter "bump" mid-morph (the dissolve into flowing data), a small drift, and its own
 *     flicker timer that flips it between 0 and 1.
 *  4. Digits are pre-rendered sprites (2 digits x 3 sizes x 3 tones), so a frame is ~1,500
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
}

const BOX_W = 1000;
const BOX_H = 400;
const MASK_SCALE = 0.5; // mask is 500 x 200 px; 1 mask px = 2 box units
const AMBIENT_SHARE = 0.06; // share of digits that float freely around the vehicle
const EDGE_SHARE = 0.6; // share of vehicle digits placed on contour lines
const TAU = Math.PI * 2;

// ---------------------------------------------------------------------------------------------
// Vehicle geometry, side view facing right, in a 1000 x 400 box. SVG path syntax, read by Path2D.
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
  },
];

// ---------------------------------------------------------------------------------------------

interface Point {
  x: number;
  y: number;
}

/** Small seeded RNG, so every page load lays digits out the same way (no "lucky/unlucky" loads). */
function rng(seed: number): () => number {
  let s = seed % 2147483647 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/** Renders a vehicle to an offscreen mask and returns its body pixels and contour pixels. */
function sampleVehicle(shape: VehicleShape): { fill: Point[]; edge: Point[] } {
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

  const data = ctx.getImageData(0, 0, w, h).data;
  const fill: Point[] = [];
  const edge: Point[] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const p = { x: x / MASK_SCALE, y: y / MASK_SCALE };
      if (data[i + 1] > 128) edge.push(p);
      else if (data[i] > 128) fill.push(p);
    }
  }
  return { fill, edge };
}

/** Picks exactly `count` points (with jitter) from a pool, roughly evenly spread. */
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

function shuffle<T>(items: T[], random: () => number): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

export class BinaryVehicles {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly amber: string;
  private readonly ivory: string;
  private readonly density: number;
  private readonly hold: number;
  private readonly morph: number;

  // Layout (CSS pixels)
  private width = 0;
  private height = 0;
  private dpr = 1;
  private scale = 1; // box units -> CSS px
  private offsetX = 0;
  private offsetY = 0;
  private digitPx = 8; // base digit size in CSS px

  // Particles (struct of arrays, for speed)
  private count = 0;
  private targets: Float32Array[] = []; // per stage: x,y pairs in box units
  private onEdge: Uint8Array[] = []; // per stage: 1 if the digit sits on a contour there
  private cloud!: Float32Array; // starting positions: a loose cloud of data
  private size!: Uint8Array; // 0 small, 1 medium, 2 large
  private tone!: Uint8Array; // 0 amber, 1 ivory
  private digit!: Uint8Array; // 0 or 1
  private nextFlip!: Float32Array; // time of the next 0/1 flip
  private flipRate!: Float32Array; // mean seconds between flips
  private baseAlpha!: Float32Array;
  private flash!: Float32Array; // 0..1, decays
  private delay!: Float32Array; // morph wave delay, 0..0.45
  private scatterX!: Float32Array; // where a digit drifts mid-morph (box units)
  private scatterY!: Float32Array;
  private phase!: Float32Array; // drift phase
  private ambient!: Uint8Array; // 1 = floats freely, never part of the vehicle

  // Sprites[digit][size][tone]: tone 0 amber, 1 ivory, 2 flash (ivory with a soft glow)
  private sprites: HTMLCanvasElement[][][] = [];

  // Timeline
  private time = 0;
  private stage = 0; // vehicle the particles are heading to
  private from: Float32Array | null = null; // positions the current morph started from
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

    // Fit the 1000 x 400 vehicle box, with room around it for the data cloud.
    this.scale = Math.min((rect.width * 0.94) / BOX_W, (rect.height * 0.82) / BOX_H);
    this.offsetX = (rect.width - BOX_W * this.scale) / 2;
    this.offsetY = (rect.height - BOX_H * this.scale) / 2;

    if (this.count === 0) this.build();
    this.buildSprites();
    this.updateLoop();
    if (!this.running) this.draw(); // reduced motion or off screen: still show a frame
  }

  private build(): void {
    const random = rng(20181);
    // About one digit per 110 px² of canvas. At least 1,000 so small screens still show detail,
    // at most 2,200 so phones keep 60 FPS.
    this.count = Math.round(Math.min(2200, Math.max(1000, (this.width * this.height) / 110)) * this.density);
    const n = this.count;
    const ambientCount = Math.round(n * AMBIENT_SHARE);
    const vehicleCount = n - ambientCount;

    this.cloud = new Float32Array(n * 2);
    this.size = new Uint8Array(n);
    this.tone = new Uint8Array(n);
    this.digit = new Uint8Array(n);
    this.nextFlip = new Float32Array(n);
    this.flipRate = new Float32Array(n);
    this.baseAlpha = new Float32Array(n);
    this.flash = new Float32Array(n);
    this.delay = new Float32Array(n);
    this.scatterX = new Float32Array(n);
    this.scatterY = new Float32Array(n);
    this.phase = new Float32Array(n);
    this.ambient = new Uint8Array(n);

    // Which digits float freely (ambient) and which build the vehicles, mixed at random.
    const order = shuffle([...Array(n).keys()], random);
    const vehicleSlots: number[] = [];
    for (let i = 0; i < n; i++) {
      if (order[i] < ambientCount) this.ambient[i] = 1;
      else vehicleSlots.push(i);
    }

    // Targets for each vehicle. Sorted by x, so vehicle slot k sits at about the same x in every
    // vehicle: a morph then moves each digit a short way, like data reorganising.
    let fillArea = 0;
    this.onEdge = [];
    this.targets = VEHICLES.map((shape) => {
      const { fill, edge } = sampleVehicle(shape);
      fillArea += (fill.length + edge.length) / (MASK_SCALE * MASK_SCALE);
      const edgeCount = Math.round(vehicleCount * EDGE_SHARE);
      const points = [...pick(edge, edgeCount, random), ...pick(fill, vehicleCount - edgeCount, random)];
      const tagged = points.map((p, k) => ({ ...p, edge: k < edgeCount }));
      tagged.sort((p, q) => p.x - q.x);
      const out = new Float32Array(n * 2);
      const edgeFlags = new Uint8Array(n);
      vehicleSlots.forEach((slot, k) => {
        out[slot * 2] = tagged[k].x;
        out[slot * 2 + 1] = tagged[k].y;
        edgeFlags[slot] = tagged[k].edge ? 1 : 0;
      });
      this.onEdge.push(edgeFlags);
      for (let i = 0; i < n; i++) {
        if (this.ambient[i]) {
          out[i * 2] = -0.05 * BOX_W + random() * 1.1 * BOX_W;
          out[i * 2 + 1] = -0.1 * BOX_H + random() * 1.2 * BOX_H;
        }
      }
      return out;
    });
    // Digit size follows the spacing between digits, so density looks the same at any size.
    this.digitPx = Math.sqrt(fillArea / VEHICLES.length / vehicleCount);

    for (let i = 0; i < n; i++) {
      const r = random();
      // Depth: many small dim digits, fewer medium, a few large bright ones.
      const size = r < 0.68 ? 0 : r < 0.92 ? 1 : 2;
      this.size[i] = size;
      this.tone[i] = random() < (size === 2 ? 0.55 : 0.22) ? 1 : 0;
      this.baseAlpha[i] = [0.32, 0.55, 0.82][size] + (random() - 0.5) * 0.18;
      this.digit[i] = random() < 0.5 ? 0 : 1;
      // Most digits flip every 0.6-4 s; one in six is "hot" and flips several times a second.
      this.flipRate[i] = random() < 0.16 ? 0.08 + random() * 0.18 : 0.6 + random() * 3.4;
      this.nextFlip[i] = random() * this.flipRate[i];
      this.phase[i] = random() * TAU;
      // Morphs sweep left to right: a digit's start is delayed by its x position.
      this.delay[i] = Math.min(0.45, (this.targets[0][i * 2] / BOX_W) * 0.38 + random() * 0.07);
      // Mid-morph the data streams forward (to the right) and spreads out vertically.
      this.scatterX[i] = (0.05 + random() * 0.3) * BOX_W;
      this.scatterY[i] = (random() - 0.5) * 0.9 * BOX_H;
      this.cloud[i * 2] = -0.1 * BOX_W + random() * 1.2 * BOX_W;
      this.cloud[i * 2 + 1] = -0.15 * BOX_H + random() * 1.3 * BOX_H;
    }

    this.from = this.cloud;
    this.stage = 0;
    this.stageStart = 0;
    this.time = 0;
  }

  private buildSprites(): void {
    const base = Math.max(4.5, Math.min(13, this.digitPx * this.scale * 0.95));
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
    const from = still ? to : (this.from ?? to);
    const toEdge = this.onEdge[still ? 0 : this.stage];
    // The cloud has no contours; otherwise "from" is the previous vehicle.
    const fromEdge = from === this.cloud ? null : this.onEdge[(this.stage + this.onEdge.length - 1) % this.onEdge.length];
    const s = this.scale;
    const ox = this.offsetX;
    const oy = this.offsetY;
    const t = this.time;
    // A soft scan band sweeps across each formed vehicle once, like a hologram refresh.
    const scan = still ? -1 : -0.15 + holdProgress * 1.3;
    const drift = still ? 0 : 0.9;

    for (let i = 0; i < this.count; i++) {
      // Left-to-right wave: each digit starts its move a little after the one to its left.
      const u = Math.min(1, Math.max(0, (progress - this.delay[i]) / 0.55));
      const e = easeInOut(u);
      const bump = Math.sin(Math.PI * u); // 0 at both ends, 1 mid-morph: the "flowing data" moment
      const a = this.ambient[i] ? 1 : 0;

      let x = from[i * 2] + (to[i * 2] - from[i * 2]) * e + this.scatterX[i] * bump * (1 - a);
      let y = from[i * 2 + 1] + (to[i * 2 + 1] - from[i * 2 + 1]) * e + this.scatterY[i] * bump * (1 - a);
      // Ambient digits wander slowly; vehicle digits shimmer in place.
      const wander = a ? 14 : 1.6;
      x += Math.sin(t * (a ? 0.35 : 1.3) + this.phase[i]) * wander * drift;
      y += Math.cos(t * (a ? 0.3 : 1.1) + this.phase[i] * 1.7) * wander * drift;

      // Contour digits are bright, body digits dim: the vehicle reads as a lit wireframe.
      const edge = (fromEdge ? fromEdge[i] * (1 - e) : 0) + toEdge[i] * e;
      let alpha = this.baseAlpha[i] * (0.42 + 0.68 * edge) * (1 - bump * 0.3);
      if (a) alpha = this.baseAlpha[i] * 0.4;
      if (scan > -0.1) {
        const d = (x / BOX_W - scan) / 0.05;
        alpha += 0.3 * Math.exp(-d * d);
      }
      const flash = this.flash[i];
      const tone = flash > 0.35 ? 2 : this.tone[i];
      alpha = Math.min(1, alpha + flash * 0.6);

      const sprite = this.sprites[this.digit[i]][this.size[i]][tone];
      const w = sprite.width / this.dpr;
      const h = sprite.height / this.dpr;
      ctx.globalAlpha = alpha;
      ctx.drawImage(
        sprite,
        Math.round((ox + x * s - w / 2) * this.dpr),
        Math.round((oy + y * s - h / 2) * this.dpr),
        sprite.width,
        sprite.height,
      );
    }
    ctx.globalAlpha = 1;
  }
}
