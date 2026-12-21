import { inject } from '@angular/core';
import { Router, ViewTransitionInfo } from '@angular/router';

/**
 * Page-transition helpers for `withViewTransitions` (see app.config.ts).
 *
 * Same-page navigations (a new #fragment, an anchor link, the /contacto link
 * cleanup) still get a view transition, but an INSTANT one (CSS class
 * `vt-instant`, see styles.css), so the page doesn't fade for no reason.
 * We never call skipTransition() or start one transition over another, because
 * both abort the transition and Angular logs that as an error.
 */
let lastTransition: Promise<unknown> = Promise.resolve();

/** Resolves once the current view transition (if any) has finished. */
export function afterViewTransition(): Promise<void> {
  return lastTransition.then(
    () => undefined,
    () => undefined,
  );
}

export function onViewTransitionCreated({ transition }: ViewTransitionInfo): void {
  const router = inject(Router);
  const target = router.currentNavigation()?.finalUrl;
  const samePage =
    !!target &&
    router.isActive(target, {
      paths: 'exact',
      matrixParams: 'exact',
      queryParams: 'ignored',
      fragment: 'ignored',
    });

  const root = document.documentElement;
  if (samePage) root.classList.add('vt-instant');
  // Angular already reports rejections in dev mode; swallow ours to avoid duplicates.
  lastTransition = transition.finished
    .catch(() => undefined)
    .then(() => {
      if (samePage) root.classList.remove('vt-instant');
    });
}
