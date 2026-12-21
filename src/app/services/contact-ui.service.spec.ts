import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { environment } from '../../environments/environment';
import { ContactUiService } from './contact-ui.service';

describe('ContactUiService', () => {
  const make = () => TestBed.inject(ContactUiService);

  it('opens with a prefill and clears it on the next plain open', () => {
    const ui = make();
    ui.open({ servicio: 'Chatbot con IA' });
    expect(ui.isOpen()).toBe(true);
    expect(ui.servicio()).toBe('Chatbot con IA');
    ui.close();
    ui.open();
    expect(ui.servicio()).toBe('');
  });

  it('bookCall() falls back to the form when no booking URL is configured', () => {
    const ui = make();
    environment.booking.url = '';
    ui.bookCall();
    expect(ui.isOpen()).toBe(true);
    expect(ui.mensaje()).toContain('agendar una llamada');
  });

  it('bookCall() opens the scheduler in a new tab when a URL is configured', () => {
    const ui = make();
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    environment.booking.url = 'https://example.com/book';
    ui.bookCall();
    expect(open).toHaveBeenCalledWith('https://example.com/book', '_blank', 'noopener');
    expect(ui.isOpen()).toBe(false);
    environment.booking.url = '';
  });
});
