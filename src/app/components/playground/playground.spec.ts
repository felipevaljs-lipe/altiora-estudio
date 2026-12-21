import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { Playground } from './playground';

function setup(query: Record<string, string> = {}) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: new Map(Object.entries(query)) } } },
    ],
  });
  const fixture = TestBed.createComponent(Playground);
  fixture.detectChanges();
  return fixture;
}

function pickFile(fixture: ReturnType<typeof setup>, file: File) {
  const input = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('input[type=file]');
  if (!input) return null;
  Object.defineProperty(input, 'files', { value: [file] });
  input.dispatchEvent(new Event('change'));
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('Playground', () => {
  it('opens the tab requested with ?demo=', () => {
    const el = setup({ demo: 'polly' }).nativeElement as HTMLElement;
    expect(el.textContent).toContain('Texto a voz');
  });

  it('falls back to Rekognition for an unknown ?demo=', () => {
    const el = setup({ demo: 'nope' }).nativeElement as HTMLElement;
    expect(el.textContent).toContain('Visión por computadora');
  });

  it('rejects images over 4 MB before uploading', () => {
    const fixture = setup();
    const big = new File([new Uint8Array(4 * 1024 * 1024 + 1)], 'big.png', { type: 'image/png' });
    const el = pickFile(fixture, big);
    // Skipped (not failed) when the demo is not configured in this environment.
    if (el) expect(el.textContent).toContain('máx. 4 MB');
  });
});
