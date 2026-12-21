import { Injectable, signal } from '@angular/core';
import { environment } from '../../environments/environment';

/**
 * Shared open/close state for the contact-form overlay, so any section
 * (packages, CTA, hero) can open it, optionally prefilled.
 */
@Injectable({ providedIn: 'root' })
export class ContactUiService {
  readonly isOpen = signal(false);
  readonly servicio = signal('');
  readonly mensaje = signal('');
  /** Short line shown at the top of the form (e.g. when a link prefilled it). */
  readonly note = signal('');

  open(prefill?: { servicio?: string; mensaje?: string; note?: string }): void {
    this.servicio.set(prefill?.servicio ?? '');
    this.mensaje.set(prefill?.mensaje ?? '');
    this.note.set(prefill?.note ?? '');
    this.isOpen.set(true);
  }

  close(): void {
    this.isOpen.set(false);
  }

  /**
   * "Agendar una llamada": opens the scheduling page when `booking.url` is set
   * in the environment; otherwise falls back to the contact form with a
   * prefilled message so the button works before a scheduler exists.
   */
  bookCall(): void {
    const url = environment.booking.url;
    if (url) {
      window.open(url, '_blank', 'noopener');
    } else {
      this.open({ mensaje: 'Quiero agendar una llamada para platicar mi proyecto. Mi horario preferido es: ' });
    }
  }
}
