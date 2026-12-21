import { describe, expect, it } from 'vitest';
import {
  MAX_MENSAJE_CHARS,
  MAX_TIPO_CHARS,
  buildContactLink,
  parseContactLink,
} from './contact-link';

const hashOf = (url: string) => new URL(url).hash;

describe('parseContactLink', () => {
  it('selects a matching tipo, ignoring case and accents', () => {
    expect(parseContactLink('#mensaje=Hola&tipo=chatbot%20con%20ia')).toEqual({
      servicio: 'Chatbot con IA',
      mensaje: 'Hola',
    });
    expect(parseContactLink('tipo=INTEGRACIÓN%20O%20API')?.servicio).toBe('Integración o API');
  });

  it('maps an unknown tipo to "Otro" and keeps it as a first line', () => {
    expect(parseContactLink('#mensaje=Tengo%20una%20panader%C3%ADa&tipo=Cotizaci%C3%B3n%20de%20software')).toEqual({
      servicio: 'Otro',
      mensaje: 'Tipo: Cotización de software\n\nTengo una panadería',
    });
  });

  it('handles message only and type only', () => {
    expect(parseContactLink('#mensaje=Solo%20mensaje')).toEqual({ servicio: '', mensaje: 'Solo mensaje' });
    expect(parseContactLink('#tipo=Soporte')).toEqual({ servicio: 'Otro', mensaje: 'Tipo: Soporte' });
    expect(parseContactLink('#tipo=Landing%20page')).toEqual({ servicio: 'Landing page', mensaje: '' });
  });

  it('returns null when there is nothing usable', () => {
    expect(parseContactLink(null)).toBeNull();
    expect(parseContactLink('')).toBeNull();
    expect(parseContactLink('#')).toBeNull();
    expect(parseContactLink('#mensaje=%20%20&tipo=')).toBeNull();
    expect(parseContactLink('#precio=%24120%2C000')).toBeNull();
  });

  it('ignores keys other than mensaje and tipo', () => {
    const r = parseContactLink('#mensaje=Hola&precio=%241&email=a%40b.com&servicio=Otro');
    expect(r).toEqual({ servicio: '', mensaje: 'Hola' });
  });

  it('caps tipo and the final message', () => {
    const tipo = 'x'.repeat(200);
    const r = parseContactLink(`#tipo=${tipo}&mensaje=${'y'.repeat(5000)}`)!;
    expect(r.mensaje.startsWith(`Tipo: ${'x'.repeat(MAX_TIPO_CHARS)}\n`)).toBe(true);
    expect(r.mensaje.length).toBeLessThanOrEqual(MAX_MENSAJE_CHARS);
  });

  it('removes control characters but keeps line breaks in the message', () => {
    const r = parseContactLink('#mensaje=' + encodeURIComponent('Línea 1\r\nLínea\u0007 2\u0000') + '&tipo=' + encodeURIComponent('Sop\norte\u001b'))!;
    expect(r.mensaje).toBe('Tipo: Sop orte\n\nLínea 1\nLínea 2');
  });

  it('never throws on malformed encoding', () => {
    expect(() => parseContactLink('#mensaje=%E0%A4%A&tipo=%')).not.toThrow();
    expect(() => parseContactLink('#%%%&&&==')).not.toThrow();
  });

  it('keeps markup as plain text (rendering is escaped by Angular)', () => {
    expect(parseContactLink('#mensaje=' + encodeURIComponent('<script>alert(1)</script>'))?.mensaje).toBe(
      '<script>alert(1)</script>',
    );
  });
});

describe('buildContactLink', () => {
  it('round-trips accents, $ and en dashes', () => {
    const mensaje = 'Hola, tengo una panadería y quiero cotizar: $120,000–$250,000 MXN & más';
    const link = buildContactLink({ mensaje, tipo: 'Chatbot con IA' });
    expect(link.startsWith('https://altioraestudio.com/contacto#')).toBe(true);
    expect(parseContactLink(hashOf(link))).toEqual({ servicio: 'Chatbot con IA', mensaje });
  });

  it('omits empty values and accepts another base (e.g. localhost)', () => {
    const link = buildContactLink({ mensaje: 'Hola' }, 'http://localhost:4200');
    expect(link).toBe('http://localhost:4200/contacto#mensaje=Hola');
  });
});
