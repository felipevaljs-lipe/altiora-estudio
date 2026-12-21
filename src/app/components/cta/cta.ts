import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { MagneticDirective } from '../../directives/magnetic.directive';
import { RevealDirective } from '../../directives/reveal.directive';
import { ChatStateService } from '../../services/chat-state.service';
import { ContactUiService } from '../../services/contact-ui.service';
import { ContactForm } from '../contact-form/contact-form';

@Component({
  selector: 'en-cta',
  imports: [RevealDirective, MagneticDirective, ContactForm],
  templateUrl: './cta.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './cta.css',
})
export class Cta {
  protected readonly email = 'hola@altioraestudio.com';
  protected readonly ui = inject(ContactUiService);
  private readonly chat = inject(ChatStateService);

  protected talkToAlti(): void {
    this.chat.openChat();
  }
}
