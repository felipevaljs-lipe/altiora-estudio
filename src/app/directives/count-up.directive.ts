import {
  Directive,
  ElementRef,
  OnDestroy,
  afterNextRender,
  effect,
  inject,
  input,
} from '@angular/core';
import { reducedMotion } from './motion';

const fmt = new Intl.NumberFormat('es-MX');

/**
 * Writes `fmt(value)` into the element, and when it first scrolls into view
 * counts up to it from 0. Without IntersectionObserver or with reduced motion
 * the final number is simply shown.
 */
@Directive({ selector: '[countUp]' })
export class CountUpDirective implements OnDestroy {
  readonly countUp = input.required<number>();

  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private observer?: IntersectionObserver;
  private frame = 0;
  private animated = false;

  constructor() {
    // Always keep the real value in the DOM (SEO, tests, no-JS-animation paths).
    effect(() => {
      this.el.textContent = fmt.format(this.countUp());
    });

    afterNextRender(() => {
      if (reducedMotion() || typeof IntersectionObserver === 'undefined') return;
      this.el.textContent = fmt.format(0);
      this.observer = new IntersectionObserver(
        ([entry]) => {
          if (!entry.isIntersecting || this.animated) return;
          this.animated = true;
          this.observer?.disconnect();
          this.run(this.countUp());
        },
        { threshold: 0.6 },
      );
      this.observer.observe(this.el);
    });
  }

  private run(target: number): void {
    const start = performance.now();
    const duration = 1000;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 4);
      this.el.textContent = fmt.format(Math.round(target * eased));
      if (t < 1) this.frame = requestAnimationFrame(tick);
    };
    this.frame = requestAnimationFrame(tick);
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
    cancelAnimationFrame(this.frame);
  }
}
