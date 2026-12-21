import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { ChatStateService } from '../../services/chat-state.service';
import { Services } from './services';

describe('Services', () => {
  function setup() {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(Services);
    fixture.detectChanges();
    return fixture;
  }
  const titles = (el: HTMLElement) =>
    Array.from(el.querySelectorAll('.card-title')).map((n) => n.textContent?.trim());

  it('keeps a stable order across filter changes', () => {
    const fixture = setup();
    const el = fixture.nativeElement as HTMLElement;
    const first = titles(el);
    const tabs = el.querySelectorAll<HTMLButtonElement>('.filter-tab');
    tabs[1].click();
    fixture.detectChanges();
    tabs[0].click();
    fixture.detectChanges();
    expect(titles(el)).toEqual(first);
  });

  it('lists demo-enabled cards first', () => {
    const fixture = setup();
    const cards = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('.card'),
    );
    expect(cards.slice(0, 3).every((c) => c.classList.contains('card--demo'))).toBe(true);
  });

  it('navigates to the matching playground tab', () => {
    const fixture = setup();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.card--demo')!.click();
    expect(navigate).toHaveBeenCalledWith(['/playground'], {
      queryParams: { demo: 'rekognition' },
    });
  });

  it('opens the chat with a prefilled question for cards without a demo', () => {
    const fixture = setup();
    const chat = TestBed.inject(ChatStateService);
    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLElement>('.card:not(.card--demo)')!
      .click();
    expect(chat.panelOpen()).toBe(true);
    expect(chat.pendingMessage()).toContain('Quiero saber más sobre:');
  });
});
