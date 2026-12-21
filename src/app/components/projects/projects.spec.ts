import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { Projects } from './projects';

describe('Projects', () => {
  function cards() {
    const fixture = TestBed.createComponent(Projects);
    fixture.detectChanges();
    return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('.project'));
  }
  const byName = (list: HTMLElement[], name: string) =>
    list.find((c) => c.querySelector('.project-name')?.textContent?.trim() === name)!;

  it('renders the helpdesk and Mejores Tasas', () => {
    const list = cards();
    expect(list.length).toBe(2);
    expect(list[0].querySelector('.project-name')?.textContent?.trim()).toBe('Altiora Helpdesk');
  });

  it('shows the helpdesk cover, Demo badge and a safe external link', () => {
    const card = byName(cards(), 'Altiora Helpdesk');
    const img = card.querySelector<HTMLImageElement>('.project-cover img')!;
    expect(img.getAttribute('src')).toBe('/helpdesk-cover.webp');
    expect(img.alt).toContain('Altiora Helpdesk');
    expect(card.querySelector('.project-logo')).toBeNull();
    expect(card.querySelector('.project-badge')?.textContent?.trim()).toBe('Demo');
    const link = card.querySelector<HTMLAnchorElement>('.project-link')!;
    expect(link.getAttribute('href')).toBe('https://d2uqut7uy77f0i.cloudfront.net');
    expect(link.target).toBe('_blank');
    expect(link.rel).toBe('noopener noreferrer');
  });

  it('keeps the Mejores Tasas logo, with no cover or badge', () => {
    const card = byName(cards(), 'Mejores Tasas');
    expect(card.querySelector('.project-logo img')?.getAttribute('src')).toBe('/mejorestasas-logo.png');
    expect(card.querySelector('.project-cover')).toBeNull();
    expect(card.querySelector('.project-badge')).toBeNull();
  });
});
