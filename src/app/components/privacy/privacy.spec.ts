import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { routes } from '../../app.routes';
import { Footer } from '../footer/footer';
import { Privacy } from './privacy';
import { PRIVACY } from './privacy.config';

describe('Privacy', () => {
  it('renders the notice and the draft banner while it is a draft', () => {
    TestBed.configureTestingModule({ providers: [provideRouter(routes)] });
    const fixture = TestBed.createComponent(Privacy);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('h1')?.textContent).toContain('Aviso de privacidad');
    expect(el.textContent).toContain('ARCO');
    expect(el.querySelector('.pv-draft') !== null).toBe(PRIVACY.isDraft);
  });

  it('explains prefilled contact links from other Altiora products', () => {
    TestBed.configureTestingModule({ providers: [provideRouter(routes)] });
    const fixture = TestBed.createComponent(Privacy);
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent!.replace(/\s+/g, ' ');
    expect(text).toContain('Enlaces desde nuestros productos');
    expect(text).toContain('No se envía nada hasta que lo revisas y lo mandas.');
  });

  it('is linked from the footer', () => {
    TestBed.configureTestingModule({ providers: [provideRouter(routes)] });
    const fixture = TestBed.createComponent(Footer);
    fixture.detectChanges();
    const link = (fixture.nativeElement as HTMLElement).querySelector<HTMLAnchorElement>(
      '.footer-legal',
    );
    expect(link?.getAttribute('href')).toBe('/privacidad');
  });
});
