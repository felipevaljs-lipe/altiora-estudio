import { SERVICE_OPTIONS } from '../components/packages/packages.config';

/**
 * Contact links let other Altiora products (e.g. Altiora Helpdesk) open the
 * contact form with a message already written:
 *
 *   https://altioraestudio.com/contacto#mensaje=Hola…&tipo=Chatbot%20con%20IA
 *
 * The data lives in the URL fragment (#…), which browsers never send to the
 * server. Everything in it is UNTRUSTED: only `mensaje` and `tipo` are read,
 * values are cleaned and capped, and the form shows them as plain text for the
 * visitor to review. Nothing is ever sent automatically. See docs/contact-link.md.
 */
export interface ContactLinkPrefill {
  /** One of SERVICE_OPTIONS, or '' when the link had no `tipo`. */
  servicio: string;
  mensaje: string;
}

/** Same limits the contact Lambda enforces. */
export const MAX_TIPO_CHARS = 80;
export const MAX_MENSAJE_CHARS = 2000;

/** Control characters except tab (\x09) and newline (\x0A). */
const CONTROL_CHARS = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F]/g;

function clean(value: string | null, keepNewlines: boolean): string {
  if (!value) return '';
  let v = value.replace(/\r\n?/g, '\n').replace(CONTROL_CHARS, '');
  if (!keepNewlines) v = v.replace(/\s+/g, ' ');
  return v.trim();
}

/** Lowercase without accents, for forgiving comparisons ("chatbot con ia" = "Chatbot con IA"). */
function fold(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

/** Read the fragment safely. Malformed %-encoding never throws. */
function readParams(fragment: string): URLSearchParams {
  try {
    return new URLSearchParams(fragment);
  } catch {
    return new URLSearchParams();
  }
}

function safeGet(params: URLSearchParams, key: string): string | null {
  try {
    return params.get(key);
  } catch {
    return null;
  }
}

/**
 * Turn a URL fragment into a contact-form prefill, or `null` when the link
 * carries nothing usable.
 */
export function parseContactLink(fragment: string | null | undefined): ContactLinkPrefill | null {
  if (!fragment) return null;
  const params = readParams(fragment.replace(/^#/, ''));

  const tipo = clean(safeGet(params, 'tipo'), false).slice(0, MAX_TIPO_CHARS).trim();
  const mensaje = clean(safeGet(params, 'mensaje'), true);
  if (!tipo && !mensaje) return null;

  let servicio = '';
  let text = mensaje;
  if (tipo) {
    const match = SERVICE_OPTIONS.find((o) => fold(o) === fold(tipo));
    if (match) {
      servicio = match;
    } else {
      servicio = 'Otro';
      text = mensaje ? `Tipo: ${tipo}\n\n${mensaje}` : `Tipo: ${tipo}`;
    }
  }

  return { servicio, mensaje: text.slice(0, MAX_MENSAJE_CHARS).trim() };
}

/** Build a correctly encoded contact link (used by tests and the helpdesk spec). */
export function buildContactLink(
  data: { mensaje?: string; tipo?: string },
  base = 'https://altioraestudio.com',
): string {
  const url = new URL('/contacto', base);
  const params = new URLSearchParams();
  if (data.mensaje) params.set('mensaje', data.mensaje);
  if (data.tipo) params.set('tipo', data.tipo);
  url.hash = params.toString();
  return url.toString();
}
