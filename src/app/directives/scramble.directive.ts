import { Directive, ElementRef, OnDestroy, afterNextRender, inject } from '@angular/core';
import { finePointer, reducedMotion } from './motion';

const GLYPHS = 'abcdefghijklmnopqrstuvwxyz0123456789#%&*+=?';

/**
 * Letters resolve from random glyphs into the real text on load, and again
 * when the cursor passes over it. Keeps spaces, and the element's own width
 * stable so the headline doesn't jump.
 */
@Directive({ selector: '[scramble]' })
export class ScrambleDirective implements OnDestroy {
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private frame = 0;
  private cleanup?: () => void;

  constructor() {
    afterNextRender(() => {
      if (reducedMotion()) return;
      const el = this.el;
      const finalText = el.textContent ?? '';
      el.setAttribute('aria-label', finalText);

      // Reserve the final width so random glyphs can't reflow the line.
      el.style.display = 'inline-block';
      el.style.minWidth = `${el.getBoundingClientRect().width}px`;

      const run = () => {
        cancelAnimationFrame(this.frame);
        const total = finalText.length;
        const start = performance.now();
        const perChar = 45; // ms before each next letter locks in
        const tick = (now: number) => {
          const locked = Math.floor((now - start) / perChar);
          let out = '';
          for (let i = 0; i < total; i++) {
            const c = finalText[i];
            out += i < locked || c === ' ' ? c : GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
          }
          el.textContent = out;
          if (locked < total) this.frame = requestAnimationFrame(tick);
          else el.textContent = finalText;
        };
        this.frame = requestAnimationFrame(tick);
      };

      setTimeout(run, 350);
      if (finePointer()) {
        el.addEventListener('pointerenter', run);
        this.cleanup = () => el.removeEventListener('pointerenter', run);
      }
    });
  }

  ngOnDestroy(): void {
    cancelAnimationFrame(this.frame);
    this.cleanup?.();
  }
}
