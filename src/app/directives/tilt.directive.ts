import { Directive, ElementRef, OnDestroy, afterNextRender, inject } from '@angular/core';
import { finePointer, reducedMotion } from './motion';

/**
 * 3D tilt toward the cursor, plus --mx / --my custom properties so CSS can
 * draw a spotlight under the pointer (see `[tilt]::after` in styles.css).
 * Disabled on touch devices and for reduced motion.
 */
@Directive({ selector: '[tilt]' })
export class TiltDirective implements OnDestroy {
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private cleanup?: () => void;

  constructor() {
    afterNextRender(() => {
      if (reducedMotion() || !finePointer()) return;
      const el = this.el;
      let frame = 0;

      const onMove = (e: PointerEvent) => {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => {
          const r = el.getBoundingClientRect();
          const x = (e.clientX - r.left) / r.width;
          const y = (e.clientY - r.top) / r.height;
          el.style.setProperty('--mx', `${x * 100}%`);
          el.style.setProperty('--my', `${y * 100}%`);
          el.style.transform =
            `perspective(900px) translateY(-6px) ` +
            `rotateX(${((0.5 - y) * 7).toFixed(2)}deg) rotateY(${((x - 0.5) * 9).toFixed(2)}deg)`;
        });
      };
      const onLeave = () => {
        cancelAnimationFrame(frame);
        el.style.transform = '';
      };

      el.addEventListener('pointermove', onMove);
      el.addEventListener('pointerleave', onLeave);
      this.cleanup = () => {
        cancelAnimationFrame(frame);
        el.removeEventListener('pointermove', onMove);
        el.removeEventListener('pointerleave', onLeave);
      };
    });
  }

  ngOnDestroy(): void {
    this.cleanup?.();
  }
}
