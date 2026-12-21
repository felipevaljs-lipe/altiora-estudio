import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { ChatStateService } from '../../services/chat-state.service';
import { DemoReel } from './demo-reel';
import { REEL_SCRIPT } from './demo-reel.config';

describe('DemoReel', () => {
  function setup() {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(DemoReel);
    fixture.detectChanges();
    return fixture;
  }

  it('shows the full labelled example conversation when it cannot animate', () => {
    const el = setup().nativeElement as HTMLElement;
    expect(el.querySelectorAll('.reel-bubble').length).toBe(
      REEL_SCRIPT.filter((s) => s.role === 'user' || s.role === 'bot').length,
    );
    expect(el.querySelector('.reel-lead-card')).toBeTruthy();
    expect(el.querySelector('figcaption')?.textContent).toContain('Conversación de ejemplo');
    expect(el.querySelector('video')).toBeNull();
  });

  it('"Pruébalo ahora" opens the chat', () => {
    const fixture = setup();
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.btn-primary')!.click();
    expect(TestBed.inject(ChatStateService).panelOpen()).toBe(true);
  });
});
