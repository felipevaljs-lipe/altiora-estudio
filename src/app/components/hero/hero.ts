import { Component, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MagneticDirective } from '../../directives/magnetic.directive';
import { ScrambleDirective } from '../../directives/scramble.directive';
import { ContactUiService } from '../../services/contact-ui.service';
import { Chatbot } from '../chatbot/chatbot';
import { HeroCanvas } from '../hero-canvas/hero-canvas';

@Component({
  selector: 'en-hero',
  imports: [Chatbot, RouterLink, HeroCanvas, MagneticDirective, ScrambleDirective],
  templateUrl: './hero.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './hero.css',
})
export class Hero {
  protected readonly contact = inject(ContactUiService);
  /** True once the WebGL background is drawing; hides the CSS orb fallback. */
  protected readonly shader = signal(false);
}
