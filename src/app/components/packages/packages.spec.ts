import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { ChatStateService } from '../../services/chat-state.service';
import { ContactUiService } from '../../services/contact-ui.service';
import { Packages } from './packages';
import {
  PACKAGES,
  SERVICE_OPTIONS,
  formatFromPrice,
  packageChatMessage,
} from './packages.config';

describe('packages.config', () => {
  it('formats starting prices in MXN', () => {
    expect(formatFromPrice(12000)).toBe('Desde $12,000 MXN');
    expect(formatFromPrice(80000)).toBe('Desde $80,000 MXN');
  });

  it('matches the prices the chatbot knowledge base quotes', () => {
    const price = (id: string) => PACKAGES.find((p) => p.id === id)!.price;
    expect(price('landing')).toBe(12000);
    expect(price('sitio')).toBe(25000);
    expect(price('chatbot')).toBe(35000);
    expect(price('integracion')).toBe(20000);
    expect(price('app')).toBe(80000);
    expect(price('aws')).toBe(18000);
  });

  it('exposes every package plus "Otro" as form options', () => {
    expect(SERVICE_OPTIONS).toEqual([...PACKAGES.map((p) => p.name), 'Otro']);
  });

  it('builds a chat message within the 300-char cap', () => {
    for (const p of PACKAGES) {
      const msg = packageChatMessage(p);
      expect(msg).toContain(p.name);
      expect(msg.length).toBeLessThanOrEqual(300);
    }
  });
});

describe('Packages', () => {
  function setup() {
    const fixture = TestBed.createComponent(Packages);
    fixture.detectChanges();
    return fixture;
  }

  it('renders one card per package with its price', () => {
    const el = setup().nativeElement as HTMLElement;
    expect(el.querySelectorAll('.pk-card').length).toBe(PACKAGES.length);
    expect(el.querySelector('.pk-price-main')?.textContent).toContain('Desde $12,000 MXN');
  });

  it('"Cotizar con Alti" opens the chat with that package', () => {
    const fixture = setup();
    const chat = TestBed.inject(ChatStateService);
    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('.pk-actions .btn')!
      .click();
    expect(chat.panelOpen()).toBe(true);
    expect(chat.pendingMessage()).toContain(PACKAGES[0].name);
  });

  it('"Escribir por correo" opens the form with the service preselected', () => {
    const fixture = setup();
    const ui = TestBed.inject(ContactUiService);
    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('.pk-link')!
      .click();
    expect(ui.isOpen()).toBe(true);
    expect(ui.servicio()).toBe(PACKAGES[0].name);
  });
});
