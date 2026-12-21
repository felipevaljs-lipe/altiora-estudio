import { Directive, ElementRef, OnDestroy, afterNextRender, inject } from '@angular/core';
import { reducedMotion } from './motion';

/**
 * Draws a live, audio-reactive equaliser under an <audio> element while it
 * plays. If the browser won't let us tap the audio (suspended AudioContext,
 * unsupported), it does nothing and the player keeps working normally.
 */
@Directive({ selector: 'audio[waveform]' })
export class WaveformDirective implements OnDestroy {
  private readonly audio = inject<ElementRef<HTMLAudioElement>>(ElementRef).nativeElement;
  private canvas?: HTMLCanvasElement;
  private ctx?: AudioContext;
  private analyser?: AnalyserNode;
  private tapped = false;
  private frame = 0;

  constructor() {
    afterNextRender(() => {
      if (reducedMotion() || typeof AudioContext === 'undefined') return;

      const canvas = document.createElement('canvas');
      canvas.className = 'waveform';
      canvas.width = 640;
      canvas.height = 72;
      canvas.setAttribute('aria-hidden', 'true');
      canvas.style.cssText =
        'display:none;width:100%;height:72px;margin-top:0.75rem;border-radius:12px;';
      this.audio.after(canvas);
      this.canvas = canvas;

      this.audio.addEventListener('play', this.onPlay);
      this.audio.addEventListener('pause', this.onStop);
      this.audio.addEventListener('ended', this.onStop);
    });
  }

  private readonly onPlay = async () => {
    if (!this.canvas) return;
    try {
      if (!this.ctx) this.ctx = new AudioContext();
      if (this.ctx.state !== 'running') await this.ctx.resume().catch(() => undefined);
      // Never reroute the audio unless the context is really running,
      // otherwise the player would go silent.
      if (this.ctx.state !== 'running') return;
      if (!this.tapped) {
        const source = this.ctx.createMediaElementSource(this.audio);
        this.analyser = this.ctx.createAnalyser();
        this.analyser.fftSize = 64;
        this.analyser.smoothingTimeConstant = 0.8;
        source.connect(this.analyser);
        this.analyser.connect(this.ctx.destination);
        this.tapped = true;
      }
    } catch {
      return;
    }
    this.canvas.style.display = 'block';
    cancelAnimationFrame(this.frame);
    this.draw();
  };

  private readonly onStop = () => {
    cancelAnimationFrame(this.frame);
    if (this.canvas) this.canvas.style.display = 'none';
  };

  private draw = () => {
    const canvas = this.canvas;
    const analyser = this.analyser;
    const g = canvas?.getContext('2d');
    if (!canvas || !analyser || !g) return;

    const data = new Uint8Array(analyser.frequencyBinCount);
    analyser.getByteFrequencyData(data);
    g.clearRect(0, 0, canvas.width, canvas.height);

    const bars = 32;
    const gap = 6;
    const w = (canvas.width - gap * (bars - 1)) / bars;
    const grad = g.createLinearGradient(0, canvas.height, 0, 0);
    grad.addColorStop(0, '#468189');
    grad.addColorStop(1, '#F4E9CD');
    g.fillStyle = grad;

    for (let i = 0; i < bars; i++) {
      const v = data[Math.floor((i / bars) * data.length * 0.8)] / 255;
      const h = Math.max(4, v * canvas.height);
      const x = i * (w + gap);
      g.beginPath();
      g.roundRect(x, (canvas.height - h) / 2, w, h, w / 2);
      g.fill();
    }
    this.frame = requestAnimationFrame(this.draw);
  };

  ngOnDestroy(): void {
    cancelAnimationFrame(this.frame);
    this.audio.removeEventListener('play', this.onPlay);
    this.audio.removeEventListener('pause', this.onStop);
    this.audio.removeEventListener('ended', this.onStop);
    this.canvas?.remove();
    void this.ctx?.close().catch(() => undefined);
  }
}
