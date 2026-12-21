import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { CountUpDirective } from '../../directives/count-up.directive';
import { MagneticDirective } from '../../directives/magnetic.directive';
import { RevealDirective } from '../../directives/reveal.directive';
import { TiltDirective } from '../../directives/tilt.directive';
import { ChatStateService } from '../../services/chat-state.service';
import { ContactUiService } from '../../services/contact-ui.service';
import {
  PACKAGES,
  PRICING_NOTE,
  SUPPORT_NOTE,
  ServicePackage,
  packageChatMessage,
} from './packages.config';

@Component({
  selector: 'en-packages',
  imports: [RevealDirective, TiltDirective, MagneticDirective, CountUpDirective],
  templateUrl: './packages.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './packages.css',
})
export class Packages {
  private readonly chat = inject(ChatStateService);
  private readonly contact = inject(ContactUiService);

  protected readonly packages = PACKAGES;
  protected readonly pricingNote = PRICING_NOTE;
  protected readonly supportNote = SUPPORT_NOTE;

  protected quoteWithAlti(p: ServicePackage): void {
    this.chat.openChat(packageChatMessage(p));
  }

  protected writeUs(p: ServicePackage): void {
    this.contact.open({ servicio: p.name });
  }
}
