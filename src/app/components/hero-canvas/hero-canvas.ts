import {
  Component,
  ElementRef,
  OnDestroy,
  ViewChild,
  afterNextRender,
  inject,
  output,
  ChangeDetectionStrategy
} from '@angular/core';
import { finePointer, reducedMotion } from '../../directives/motion';

type V4 = [number, number, number, number];

/** The 16 corners of a tesseract (4D cube). */
const VERTS: V4[] = [];
for (let i = 0; i < 16; i++) {
  VERTS.push([i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1, i & 8 ? 1 : -1]);
}
/** Its 32 edges: corner pairs that differ in exactly one coordinate. */
const EDGES: Array<[number, number]> = [];
for (let a = 0; a < 16; a++) {
  for (let b = a + 1; b < 16; b++) {
    const diff = a ^ b;
    if (diff === 1 || diff === 2 || diff === 4 || diff === 8) EDGES.push([a, b]);
  }
}

/** Rotate a 4D point in the plane spanned by axes i and j. */
function rot(v: V4, i: number, j: number, ang: number): V4 {
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  const out: V4 = [...v];
  out[i] = v[i] * c - v[j] * s;
  out[j] = v[i] * s + v[j] * c;
  return out;
}

interface Ripple {
  x: number;
  y: number;
  born: number;
}

/**
 * Hero background: a slowly rotating tesseract (4D cube) drawn as thin lines,
 * inside instrument-style rings. The cursor rotates it through the 4th
 * dimension and sends out expanding circles. Canvas 2D, a few dozen strokes
 * per frame, so it is cheap. Off for reduced motion; paused off-screen.
 */
@Component({
  selector: 'en-hero-canvas',
  template: '<canvas #c aria-hidden="true"></canvas>',
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: `
    :host { position: absolute; inset: 0; display: block; pointer-events: none; }
    canvas { width: 100%; height: 100%; display: block; opacity: 0; transition: opacity 1.2s ease; }
    canvas.on { opacity: 1; }
  `,
})
export class HeroCanvas implements OnDestroy {
  /** Fires once the first frame is drawn. */
  readonly ready = output<void>();

  @ViewChild('c', { static: true }) private canvasRef!: ElementRef<HTMLCanvasElement>;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private cleanup?: () => void;

  constructor() {
    afterNextRender(() => this.start());
  }

  private start(): void {
    if (reducedMotion()) return;
    const canvas = this.canvasRef.nativeElement;
    const g = canvas.getContext('2d');
    if (!g) return;

    const fine = finePointer();
    let W = 0;
    let H = 0;
    let dpr = 1;
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = this.host.clientWidth;
      H = this.host.clientHeight;
      canvas.width = Math.max(2, Math.round(W * dpr));
      canvas.height = Math.max(2, Math.round(H * dpr));
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(this.host);

    // Cursor in -1..1 (smoothed), plus expanding ripple circles.
    const target = { x: 0, y: 0 };
    const mouse = { x: 0, y: 0 };
    let px = 0; // pixel position of last ripple
    let py = 0;
    const ripples: Ripple[] = [];
    let lastRipple = 0;

    const onMove = (e: PointerEvent) => {
      const r = this.host.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      target.x = (x / r.width) * 2 - 1;
      target.y = (y / r.height) * 2 - 1;
      const now = performance.now();
      if (x >= 0 && y >= 0 && x <= r.width && y <= r.height &&
          now - lastRipple > 280 && Math.hypot(x - px, y - py) > 60) {
        ripples.push({ x, y, born: now });
        if (ripples.length > 6) ripples.shift();
        lastRipple = now;
        px = x;
        py = y;
      }
    };
    if (fine) window.addEventListener('pointermove', onMove, { passive: true });

    let visible = true;
    let tabShown = !document.hidden;
    let frame = 0;
    let t0 = performance.now();
    let elapsed = 0;
    let shown = false;

    const draw = (now: number) => {
      frame = 0;
      if (!visible || !tabShown) return;
      elapsed += (now - t0) / 1000;
      t0 = now;
      const t = elapsed;

      if (!fine) {
        target.x = Math.sin(t * 0.22) * 0.6;
        target.y = Math.cos(t * 0.17) * 0.5;
      }
      mouse.x += (target.x - mouse.x) * 0.045;
      mouse.y += (target.y - mouse.y) * 0.045;

      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, W, H);

      const narrow = W < 900;
      const cx = narrow ? W * 0.5 : W * 0.55;
      const cy = narrow ? H * 0.36 : H * 0.52;
      const base = Math.min(W, H) * (narrow ? 0.2 : 0.2);

      g.globalCompositeOperation = 'lighter';
      g.lineCap = 'round';

      // ── Rings: solid, dashed (counter-rotating) and fine ticks ──
      g.strokeStyle = 'rgba(119,172,162,0.22)';
      g.lineWidth = 1;
      g.beginPath();
      g.arc(cx, cy, base * 2.25, 0, Math.PI * 2);
      g.stroke();

      g.save();
      g.translate(cx, cy);
      g.rotate(-t * 0.08);
      g.setLineDash([3, 12]);
      g.strokeStyle = 'rgba(244,233,205,0.28)';
      g.beginPath();
      g.arc(0, 0, base * 1.85, 0, Math.PI * 2);
      g.stroke();
      g.setLineDash([]);
      g.rotate(t * 0.14 + mouse.x * 0.4);
      g.strokeStyle = 'rgba(119,172,162,0.28)';
      for (let i = 0; i < 72; i++) {
        const a = (i / 72) * Math.PI * 2;
        const len = i % 6 === 0 ? 11 : 5;
        const r1 = base * 2.25;
        g.beginPath();
        g.moveTo(Math.cos(a) * (r1 - len), Math.sin(a) * (r1 - len));
        g.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
        g.stroke();
      }
      g.restore();

      // ── Tesseract ──
      const aXY = t * 0.09;
      const aXZ = t * 0.06;
      const aXW = t * 0.16 + mouse.x * 1.4;
      const aYW = t * 0.11 + mouse.y * 1.4;
      const aZW = t * 0.08;
      const pts = VERTS.map((v0) => {
        let v = rot(v0, 0, 3, aXW);
        v = rot(v, 1, 3, aYW);
        v = rot(v, 2, 3, aZW);
        v = rot(v, 0, 1, aXY);
        v = rot(v, 0, 2, aXZ);
        // 4D → 3D → 2D perspective projections. Distances are large so the
        // shape stays compact and never flies past the "camera".
        const kw = 6 / (6 - v[3]);
        const x3 = v[0] * kw;
        const y3 = v[1] * kw;
        const z3 = v[2] * kw;
        const kz = 7 / (7 - z3);
        return { x: cx + x3 * kz * base * 0.8, y: cy + y3 * kz * base * 0.8, w: v[3], z: z3 };
      });

      for (const [a, b] of EDGES) {
        const A = pts[a];
        const B = pts[b];
        const depth = (A.w + B.w) / 2; // -1..1: colours the line by its 4th coordinate
        const k = (depth + 1) / 2;
        const r = Math.round(70 + (244 - 70) * k * k);
        const gr = Math.round(129 + (233 - 129) * k * k + 20 * (1 - k));
        const bl = Math.round(137 + (205 - 137) * k * k + 20 * (1 - k));
        g.strokeStyle = `rgba(${r},${gr},${bl},0.1)`;
        g.lineWidth = 4;
        g.beginPath();
        g.moveTo(A.x, A.y);
        g.lineTo(B.x, B.y);
        g.stroke();
        g.strokeStyle = `rgba(${r},${gr},${bl},${0.28 + 0.32 * k})`;
        g.lineWidth = 1.1;
        g.stroke();
      }
      g.fillStyle = 'rgba(244,233,205,0.8)';
      for (const p of pts) {
        g.beginPath();
        g.arc(p.x, p.y, 1.8 + (p.w + 1) * 0.9, 0, Math.PI * 2);
        g.fill();
      }

      // ── Cursor ripples ──
      for (let i = ripples.length - 1; i >= 0; i--) {
        const age = (now - ripples[i].born) / 1700;
        if (age >= 1) {
          ripples.splice(i, 1);
          continue;
        }
        const e = 1 - Math.pow(1 - age, 3);
        g.strokeStyle = `rgba(156,195,186,${(1 - age) * 0.4})`;
        g.lineWidth = 1;
        g.beginPath();
        g.arc(ripples[i].x, ripples[i].y, 8 + e * 150, 0, Math.PI * 2);
        g.stroke();
      }

      g.globalCompositeOperation = 'source-over';
      if (!shown) {
        shown = true;
        canvas.classList.add('on');
        this.ready.emit();
      }
      frame = requestAnimationFrame(draw);
    };

    const kick = () => {
      if (!frame && visible && tabShown) {
        t0 = performance.now();
        frame = requestAnimationFrame(draw);
      }
    };
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      kick();
    });
    io.observe(this.host);
    const onVis = () => {
      tabShown = !document.hidden;
      kick();
    };
    document.addEventListener('visibilitychange', onVis);
    kick();

    this.cleanup = () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('visibilitychange', onVis);
    };
  }

  ngOnDestroy(): void {
    this.cleanup?.();
  }
}
