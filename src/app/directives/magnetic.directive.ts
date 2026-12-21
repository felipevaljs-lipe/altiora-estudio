import { Directive, ElementRef, OnDestroy, afterNextRender, inject } from '@angular/core';
import { finePointer, reducedMotion } from './motion';

/**
 * The element drifts toward the cursor while the pointer is near it and eases
 * back when it leaves. Disabled on touch devices and for reduced motion.
 */
@Directive({ selector: '[magnetic]' })
export class MagneticDirective implements OnDestroy {
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private cleanup?: () => void;

  constructor() {
    afterNextRender(() => {
      if (reducedMotion() || !finePointer()) return;
      const el = this.el;
      const REACH = 70; // px around the element where the pull starts
      const PULL = 0.28;

      const onMove = (e: PointerEvent) => {
        const r = el.getBoundingClientRect();
        const dx = e.clientX - (r.left + r.width / 2);
        const dy = e.clientY - (r.top + r.height / 2);
        const near =
          Math.abs(dx) < r.width / 2 + REACH && Math.abs(dy) < r.height / 2 + REACH;
        el.style.transform = near ? `translate(${dx * PULL}px, ${dy * PULL}px)` : '';
      };
      const onLeave = () => (el.style.transform = '');

      window.addEventListener('pointermove', onMove, { passive: true });
      el.addEventListener('pointerleave', onLeave);
      this.cleanup = () => {
        window.removeEventListener('pointermove', onMove);
        el.removeEventListener('pointerleave', onLeave);
      };
    });
  }

  ngOnDestroy(): void {
    this.cleanup?.();
  }
}
