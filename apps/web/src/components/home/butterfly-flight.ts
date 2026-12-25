/** Flight for the hero's butterflies: wander, land, rest, take off. Positions are pixels inside the stage. */

export interface Point {
  x: number;
  y: number;
}
export interface Perch {
  id: string;
  /** Where it is now, or null while it is off screen. Flowers move with the camera. */
  at: () => Point | null;
  size?: number;
}

interface Butterfly extends Point {
  el: HTMLElement;
  tilt: HTMLElement;
  wings: [HTMLElement, HTMLElement];
  vx: number;
  vy: number;
  heading: number;
  scale: number;
  seed: number;
  flap: number;
  /** How long this rest or this leg of the flight may last. */
  timer: number;
  alarm: number;
  mode: 'away' | 'fly' | 'rest';
  goal: Point;
  perch: Perch | null;
  restAngle: number;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const HAND = 'pointer';

export class Flight {
  private flies: Butterfly[];
  private frame = 0;
  private last = 0;
  private clock = 0;
  private pointer = { x: 0, y: 0, still: 0, speed: 0, on: false };

  constructor(
    private stage: HTMLElement,
    elements: HTMLElement[],
    private perches: () => Perch[],
    /** False where a butterfly would sit in front of words. */
    private clear: (at: Point) => boolean,
  ) {
    this.flies = elements.map((el, i) => ({
      el,
      tilt: el.querySelector<HTMLElement>('[data-tilt]')!,
      wings: [el.querySelector<HTMLElement>('[data-wing=right]')!, el.querySelector<HTMLElement>('[data-wing=left]')!],
      x: 0, y: 0, vx: 0, vy: 0, heading: 0,
      scale: [0.95, 0.72, 0.85, 0.6, 1.05, 0.66][i % 6]!,
      seed: i * 1.7 + 0.3, flap: i, timer: 0, alarm: 0, mode: 'away', goal: { x: 0, y: 0 }, perch: null, restAngle: 0,
    }));
  }

  /** The opening: they lift off the flowers one after another. */
  begin(count: number) {
    const spots = this.perches().filter((p) => p.at());
    this.flies.slice(0, count).forEach((b, i) => {
      const from = spots[i % spots.length]?.at() ?? { x: this.stage.clientWidth * 0.8, y: this.stage.clientHeight * 0.4 };
      this.place(b, from);
      this.rest(b, null);
      b.timer = 0.5 + i * 0.28;
    });
  }

  /** For people who asked for less motion: a few of them, resting. */
  still(count: number) {
    const spots = this.perches().filter((p) => p.at());
    this.flies.slice(0, count).forEach((b, i) => {
      const perch = spots[(i * 2) % spots.length];
      if (!perch) return;
      this.place(b, perch.at()!);
      this.rest(b, perch);
      this.draw(b, 28);
    });
  }

  start() {
    if (this.frame) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.step);
  }

  stop() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  /** Quick movements scare them; a still pointer gets a visitor. */
  pointerAt(x: number, y: number, over: boolean) {
    const p = this.pointer;
    const now = performance.now();
    const dt = Math.max(1, now - p.still);
    p.speed = p.on ? Math.hypot(x - p.x, y - p.y) / dt : 0;
    if (Math.hypot(x - p.x, y - p.y) > 3) p.still = now;
    Object.assign(p, { x, y, on: over });
    if (p.speed > 1.1) this.scare(x, y, 120);
  }

  pointerGone() {
    this.pointer.on = false;
  }

  scare(x: number, y: number, radius: number) {
    for (const b of this.flies) {
      const d = Math.hypot(b.x - x, b.y - y);
      if (b.mode === 'away' || d > radius) continue;
      this.takeOff(b);
      b.alarm = 1;
      b.vx = ((b.x - x) / (d || 1)) * 260;
      b.vy = ((b.y - y) / (d || 1)) * 260 - 80;
    }
  }

  release(x: number, y: number) {
    this.scare(x, y, 90);
    const b = this.flies.find((f) => f.mode === 'away') ?? this.flies.reduce((far, f) => (Math.hypot(f.x - x, f.y - y) > Math.hypot(far.x - x, far.y - y) ? f : far));
    this.place(b, { x, y });
    this.takeOff(b);
    b.alarm = 0.6;
    b.vx = rand(-90, 90);
    b.vy = -180;
  }

  private place(b: Butterfly, at: Point) {
    b.x = at.x;
    b.y = at.y;
    b.el.style.opacity = '1';
  }

  private rest(b: Butterfly, perch: Perch | null) {
    b.mode = 'rest';
    b.perch = perch;
    b.timer = perch?.id === HAND ? 30 : rand(5, 12);
    b.vx = b.vy = 0;
    b.restAngle = Math.sin(b.seed * 7) * 0.6;
  }

  private takeOff(b: Butterfly) {
    b.mode = 'fly';
    b.perch = null;
    b.timer = rand(4, 9);
    b.goal = this.somewhere();
  }

  private somewhere(): Point {
    const pick = () => ({ x: rand(0.06, 0.96) * this.stage.clientWidth, y: rand(0.12, 0.8) * this.stage.clientHeight });
    let spot = pick();
    for (let tries = 0; tries < 8 && !this.clear(spot); tries++) spot = pick();
    return spot;
  }

  private choose(b: Butterfly) {
    const taken = new Set(this.flies.map((f) => f.perch?.id));
    const free = this.perches().filter((p) => !taken.has(p.id) && p.at());
    b.timer = rand(4, 9);
    if (free.length && Math.random() < 0.6) b.perch = free[Math.floor(Math.random() * free.length)]!;
    else b.goal = this.somewhere();
  }

  private readonly hand: Perch = { id: HAND, at: () => (this.pointer.on ? { x: this.pointer.x + 3, y: this.pointer.y - 5 } : null) };

  private step = (now: number) => {
    const dt = Math.min((now - this.last) / 1000, 1 / 24);
    this.last = now;
    this.clock += dt;
    const p = this.pointer;
    if (p.on && now - p.still > 700 && !this.flies.some((f) => f.perch?.id === HAND)) {
      const near = this.flies.filter((f) => f.mode === 'fly' && !f.alarm).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
      if (near) {
        near.perch = this.hand;
        near.timer = 12;
      }
    }
    for (const b of this.flies) if (b.mode !== 'away') this.move(b, dt);
    this.frame = requestAnimationFrame(this.step);
  };

  private move(b: Butterfly, dt: number) {
    b.timer -= dt;
    b.alarm = Math.max(0, b.alarm - dt * 0.8);
    const spot = b.perch?.at() ?? null;
    if (b.perch && !spot) this.takeOff(b);

    if (b.mode === 'rest') {
      if (spot) Object.assign(b, { x: spot.x, y: spot.y });
      if (b.timer <= 0) this.takeOff(b);
      b.heading += (b.restAngle - b.heading) * Math.min(1, dt * 4);
      // Resting wings breathe: slowly open, slowly shut.
      this.draw(b, 40 + Math.sin(this.clock * 1.5 + b.seed) * 30);
      return;
    }

    const goal = spot ?? b.goal;
    const dx = goal.x - b.x;
    const dy = goal.y - b.y;
    const d = Math.hypot(dx, dy) || 1;
    if (spot && d < 7) return this.rest(b, b.perch);
    if (!spot && (d < 40 || b.timer <= 0)) this.choose(b);

    const speed = (95 + 45 * Math.sin(b.seed * 3)) * (1 + b.alarm * 1.8) * (spot ? Math.max(0.35, Math.min(1.25, d / 110)) : 1);
    const stray = Math.sin(this.clock * 1.9 + b.seed * 5) * 0.75 + Math.sin(this.clock * 4.3 + b.seed) * 0.45;
    const angle = Math.atan2(dy, dx) + stray * (spot ? Math.min(1, d / 160) : 1);
    const grip = Math.min(1, dt * (2.4 + (spot ? 3 : 0)));
    b.vx += (Math.cos(angle) * speed - b.vx) * grip;
    b.vy += (Math.sin(angle) * speed - b.vy) * grip;
    b.x += b.vx * dt;
    b.y += (b.vy + Math.cos(b.flap) * 26) * dt;

    const want = Math.atan2(b.vy, b.vx) + Math.PI / 2;
    const turn = Math.atan2(Math.sin(want - b.heading), Math.cos(want - b.heading));
    b.heading += turn * Math.min(1, dt * 4);
    // Bursts of wingbeats with short glides between them.
    const beat = 0.35 + 0.65 * Math.max(0, Math.sin(this.clock * 1.3 + b.seed * 2.3)) + b.alarm;
    b.flap += dt * (9 + 13 * Math.min(1, beat));
    this.draw(b, 32 + Math.sin(b.flap) * 44);
  }

  /** `fold` is degrees up from flat for each wing. */
  private draw(b: Butterfly, fold: number) {
    b.el.style.transform = `translate3d(${b.x.toFixed(1)}px,${b.y.toFixed(1)}px,0) scale(${b.scale * (b.perch?.size ?? 1)})`;
    b.tilt.style.transform = `perspective(420px) rotate(${b.heading.toFixed(3)}rad) rotateX(${b.mode === 'rest' ? 24 : 40}deg)`;
    b.wings[0].style.transform = `rotateY(${(-fold).toFixed(1)}deg)`;
    b.wings[1].style.transform = `rotateY(${(180 + fold).toFixed(1)}deg)`;
  }
}
