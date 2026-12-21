import { Component, DestroyRef, afterNextRender, inject, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { parseContactLink } from '../../services/contact-link';
import { ContactUiService } from '../../services/contact-ui.service';
import { afterViewTransition } from '../../view-transitions';
import { Header } from '../header/header';
import { Hero } from '../hero/hero';
import { Services } from '../services/services';
import { DemoReel } from '../demo-reel/demo-reel';
import { Packages } from '../packages/packages';
import { Projects } from '../projects/projects';
import { Approach } from '../approach/approach';
import { Faq } from '../faq/faq';
import { Cta } from '../cta/cta';
import { Footer } from '../footer/footer';
import { Chatbot } from '../chatbot/chatbot';

const LINK_NOTE = 'Ya escribimos tu mensaje. Revísalo y agrega tu correo para enviarlo.';

@Component({
  selector: 'en-home',
  imports: [Header, Hero, Services, DemoReel, Packages, Projects, Approach, Faq, Cta, Footer, Chatbot],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './home.html',
})
export class Home {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly contact = inject(ContactUiService);
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    // /contacto (optionally #mensaje=…&tipo=… from another Altiora product)
    // opens the contact form for the visitor to review. Never auto-submits.
    // Listens to fragment changes too, so a new link works even when the
    // visitor is already on /contacto (same page, only the # part changes).
    afterNextRender(() => {
      if (!this.route.snapshot.data['openContact']) return;
      let first = true;
      this.route.fragment.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((fragment) => {
        const prefill = parseContactLink(fragment);
        if (prefill) {
          this.contact.open({ ...prefill, note: LINK_NOTE });
          this.clearFragment();
        } else if (first) {
          this.contact.open();
        }
        first = false;
      });
    });
  }

  /**
   * Drop the link data from the address bar and the history entry. Done
   * through the router (not Location.replaceState) so the router forgets the
   * fragment too; otherwise pasting the same link again would be ignored as
   * a "same URL" navigation.
   */
  private clearFragment(): void {
    // Wait for the running page transition, so this navigation doesn't abort it.
    void afterViewTransition().then(() =>
      this.router.navigate([], { relativeTo: this.route, fragment: undefined, replaceUrl: true }),
    );
  }
}
