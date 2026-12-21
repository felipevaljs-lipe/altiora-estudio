import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { ChatStateService } from './chat-state.service';

describe('ChatStateService', () => {
  const make = () => TestBed.inject(ChatStateService);

  it('openChat() opens the panel and queues the message', () => {
    const chat = make();
    chat.openChat('Hola');
    expect(chat.panelOpen()).toBe(true);
    expect(chat.pendingMessage()).toBe('Hola');
  });

  it('openChat() without a message does not queue anything', () => {
    const chat = make();
    chat.openChat();
    expect(chat.panelOpen()).toBe(true);
    expect(chat.pendingMessage()).toBeNull();
  });

  it('shows suggestions only before the visitor has spoken', () => {
    const chat = make();
    expect(chat.showSuggestions()).toBe(true);
    chat.countUserMessage();
    expect(chat.showSuggestions()).toBe(false);
  });

  it('shows suggestions again after reset()', () => {
    const chat = make();
    chat.countUserMessage();
    chat.reset();
    expect(chat.showSuggestions()).toBe(true);
  });

  it('gives each chip a short label and a fuller message within the length cap', () => {
    const chat = make();
    expect(chat.suggestions.length).toBeGreaterThanOrEqual(6);
    for (const q of chat.suggestions) {
      expect(q.message.length).toBeGreaterThan(q.label.length);
      expect(q.message.length).toBeLessThanOrEqual(chat.maxMessageChars);
    }
    const price = chat.suggestions.find((q) => q.label === '¿Cuánto cuesta?')!;
    expect(price.message).toContain('landing');
    expect(price.message).toContain('chatbot');
  });
});
