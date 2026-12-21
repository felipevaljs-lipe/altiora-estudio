import {
  Component,
  ElementRef,
  OnDestroy,
  ViewChild,
  afterNextRender,
  inject,
  signal,
  ChangeDetectionStrategy
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { reducedMotion } from '../../directives/motion';
import { MagneticDirective } from '../../directives/magnetic.directive';
import { RevealDirective } from '../../directives/reveal.directive';
import { ChatStateService } from '../../services/chat-state.service';
import { DEMO_VIDEO, REEL_SCRIPT, ReelStep } from './demo-reel.config';

@Component({
  selector: 'en-demo-reel',
  imports: [RouterLink, RevealDirective, MagneticDirective],
  templateUrl: './demo-reel.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './demo-reel.css',
})
export class DemoReel implements OnDestroy {
  private readonly chat = inject(ChatStateService);

  protected readonly video = DEMO_VIDEO;
  protected readonly hasVideo = !!(DEMO_VIDEO.mp4 || DEMO_VIDEO.webm);

  /** Messages revealed so far. Starts complete so no-JS / reduced motion see it all. */
  protected readonly shown = signal<ReelStep[]>(REEL_SCRIPT);
  protected readonly typing = signal(false);

  @ViewChild('stage', { static: true }) private stage!: ElementRef<HTMLElement>;
  @ViewChild('clip') private clip?: ElementRef<HTMLVideoElement>;

  private observer?: IntersectionObserver;
  private running = false;
  private timer?: ReturnType<typeof setTimeout>;

  constructor() {
    afterNextRender(() => {
      if (typeof IntersectionObserver === 'undefined') return;
      const calm = reducedMotion();
      this.observer = new IntersectionObserver(
        ([entry]) => {
          if (this.hasVideo) {
            const v = this.clip?.nativeElement;
            if (!v || calm) return;
            if (entry.isIntersecting) void v.play().catch(() => undefined);
            else v.pause();
          } else if (!calm) {
            if (entry.isIntersecting) this.startScript();
            else this.stopScript();
          }
        },
        { threshold: 0.35 },
      );
      this.observer.observe(this.stage.nativeElement);
    });
  }

  protected tryChat(): void {
    this.chat.openChat();
  }

  private wait(ms: number): Promise<void> {
    return new Promise((resolve) => {
      this.timer = setTimeout(resolve, ms);
    });
  }

  private startScript(): void {
    if (this.running) return;
    this.running = true;
    void this.loop();
  }

  private stopScript(): void {
    this.running = false;
    clearTimeout(this.timer);
    this.typing.set(false);
  }

  private async loop(): Promise<void> {
    while (this.running) {
      this.shown.set([]);
      await this.wait(600);
      for (const step of REEL_SCRIPT) {
        if (!this.running) return;
        if (step.role === 'bot') {
          this.typing.set(true);
          await this.wait(1100);
          this.typing.set(false);
        } else if (step.role === 'lead') {
          await this.wait(500);
        }
        if (!this.running) return;
        this.shown.update((s) => [...s, step]);
        await this.wait(step.role === 'user' ? 900 : 1500);
      }
      await this.wait(4000);
    }
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
    this.stopScript();
  }
}
