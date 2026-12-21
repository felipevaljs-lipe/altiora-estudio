import { Location } from '@angular/common';
import { provideLocationMocks } from '@angular/common/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { routes } from '../../app.routes';
import { buildContactLink } from '../../services/contact-link';
import { ContactUiService } from '../../services/contact-ui.service';

/** Path + hash of a link built for localhost, e.g. "/contacto#mensaje=…". */
const pathOf = (link: string) => {
  const u = new URL(link);
  return u.pathname + u.hash;
};

async function land(url: string) {
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(url);
  harness.detectChanges();
  await harness.fixture.whenStable();
  // The address-bar cleanup waits for the page transition, then navigates.
  await new Promise((r) => setTimeout(r));
  await harness.fixture.whenStable();
  harness.detectChanges();
  return harness;
}

describe('/contacto route', () => {
  beforeEach(() => {
    // jsdom has no matchMedia; the chatbot and motion directives use it.
    window.matchMedia ??= ((query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
      onchange: null,
    })) as unknown as typeof window.matchMedia;
    TestBed.configureTestingModule({ providers: [provideRouter(routes), provideLocationMocks()] });
  });

  it('opens the form prefilled from the link and cleans the address bar', async () => {
    const link = buildContactLink(
      { mensaje: 'Hola, tengo una panadería', tipo: 'chatbot con ia' },
      'http://localhost',
    );
    const harness = await land(pathOf(link));
    const el = harness.routeNativeElement!.ownerDocument.body;

    const textarea = el.querySelector<HTMLTextAreaElement>('.cf-form textarea');
    const select = el.querySelector<HTMLSelectElement>('.cf-select select');
    expect(textarea?.value).toBe('Hola, tengo una panadería');
    expect(select?.value).toBe('Chatbot con IA');
    expect(el.querySelector('.cf-note')?.textContent).toContain('Ya escribimos tu mensaje');
    expect(TestBed.inject(Location).path(true)).toBe('/contacto');
  });

  it('reads a new link while already on /contacto, and after the form was closed', async () => {
    const harness = await land('/contacto');
    const ui = TestBed.inject(ContactUiService);
    ui.close();
    const link = buildContactLink({ mensaje: 'Segundo mensaje', tipo: 'Soporte' }, 'http://localhost');
    for (let i = 0; i < 2; i++) {
      ui.close();
      await harness.navigateByUrl(pathOf(link));
      await harness.fixture.whenStable();
      await new Promise((r) => setTimeout(r));
      await harness.fixture.whenStable();
      expect(ui.isOpen()).toBe(true);
      expect(ui.mensaje()).toBe('Tipo: Soporte\n\nSegundo mensaje');
      expect(TestBed.inject(Location).path(true)).toBe('/contacto');
    }
  });

  it('opens an empty form, with no note, for a bare /contacto', async () => {
    await land('/contacto');
    const ui = TestBed.inject(ContactUiService);
    expect(ui.isOpen()).toBe(true);
    expect(ui.mensaje()).toBe('');
    expect(ui.note()).toBe('');
  });

  it('does not open the form on the home page', async () => {
    await land('/');
    expect(TestBed.inject(ContactUiService).isOpen()).toBe(false);
  });

  it('shows markup from the link as plain text', async () => {
    const link = buildContactLink({ mensaje: '<script>alert(1)</script><b>x</b>' }, 'http://localhost');
    const harness = await land(pathOf(link));
    const form = harness.routeNativeElement!.ownerDocument.querySelector('.cf-form')!;
    expect(form.querySelector('textarea')?.value).toBe('<script>alert(1)</script><b>x</b>');
    expect(form.querySelector('script')).toBeNull();
    expect(form.querySelector('b')).toBeNull();
  });
});
