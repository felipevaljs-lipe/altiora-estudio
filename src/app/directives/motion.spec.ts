import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CountUpDirective } from './count-up.directive';
import { MagneticDirective } from './magnetic.directive';
import { TiltDirective } from './tilt.directive';

/** Fake matchMedia: `fine` toggles hover/pointer, `reduce` toggles reduced motion. */
function mockMedia(opts: { fine: boolean; reduce: boolean }) {
  window.matchMedia = ((q: string) => ({
    matches: q.includes('prefers-reduced-motion') ? opts.reduce : opts.fine,
    media: q,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
}

@Component({
  imports: [MagneticDirective, TiltDirective, CountUpDirective],
  template: `
    <button id="m" magnetic>m</button>
    <div id="t" tilt>t</div>
    <span id="c" [countUp]="price()"></span>
  `,
})
class Host {
  price = signal(12000);
}

async function mount() {
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  await fixture.whenStable();
  return fixture;
}

describe('motion directives', () => {
  beforeEach(() => {
    // jsdom has no layout: give elements a size so pointer maths is meaningful.
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      left: 0, top: 0, width: 100, height: 40, right: 100, bottom: 40, x: 0, y: 0,
      toJSON: () => ({}),
    });
    // Async (not synchronous) so Angular's own scheduler is not re-entered.
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) =>
      setTimeout(() => cb(0), 0),
    );
    vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id));
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('countUp renders the formatted value and follows changes', async () => {
    mockMedia({ fine: true, reduce: true });
    const fixture = await mount();
    const el = fixture.nativeElement.querySelector('#c') as HTMLElement;
    expect(el.textContent).toBe('12,000');
    fixture.componentInstance.price.set(25000);
    fixture.detectChanges();
    expect(el.textContent).toBe('25,000');
  });

  it('magnetic pulls toward the pointer and resets on leave', async () => {
    mockMedia({ fine: true, reduce: false });
    const fixture = await mount();
    const btn = fixture.nativeElement.querySelector('#m') as HTMLElement;
    window.dispatchEvent(new PointerEvent('pointermove', { clientX: 90, clientY: 20 }));
    expect(btn.style.transform).toContain('translate(');
    btn.dispatchEvent(new PointerEvent('pointerleave'));
    expect(btn.style.transform).toBe('');
  });

  it('magnetic ignores pointers far away', async () => {
    mockMedia({ fine: true, reduce: false });
    const fixture = await mount();
    const btn = fixture.nativeElement.querySelector('#m') as HTMLElement;
    window.dispatchEvent(new PointerEvent('pointermove', { clientX: 900, clientY: 900 }));
    expect(btn.style.transform).toBe('');
  });

  it('tilt sets rotation and spotlight variables, then resets', async () => {
    mockMedia({ fine: true, reduce: false });
    const fixture = await mount();
    const card = fixture.nativeElement.querySelector('#t') as HTMLElement;
    card.dispatchEvent(new PointerEvent('pointermove', { clientX: 80, clientY: 10 }));
    await new Promise((r) => setTimeout(r, 10));
    expect(card.style.transform).toContain('rotateX(');
    expect(card.style.getPropertyValue('--mx')).toBe('80%');
    card.dispatchEvent(new PointerEvent('pointerleave'));
    expect(card.style.transform).toBe('');
  });

  it('does nothing for reduced motion or touch devices', async () => {
    for (const opts of [{ fine: true, reduce: true }, { fine: false, reduce: false }]) {
      mockMedia(opts);
      const fixture = await mount();
      const btn = fixture.nativeElement.querySelector('#m') as HTMLElement;
      const card = fixture.nativeElement.querySelector('#t') as HTMLElement;
      window.dispatchEvent(new PointerEvent('pointermove', { clientX: 90, clientY: 20 }));
      card.dispatchEvent(new PointerEvent('pointermove', { clientX: 80, clientY: 10 }));
      await new Promise((r) => setTimeout(r, 10));
      expect(btn.style.transform).toBe('');
      expect(card.style.transform).toBe('');
      fixture.destroy();
    }
  });
});
