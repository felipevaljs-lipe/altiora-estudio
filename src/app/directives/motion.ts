/** True when the visitor asked the OS/browser to minimise animation. */
export function reducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    !!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
  );
}

/** True on devices with a real hovering pointer (mouse/trackpad), not touch. */
export function finePointer(): boolean {
  return (
    typeof window !== 'undefined' &&
    !!window.matchMedia?.('(hover: hover) and (pointer: fine)')?.matches
  );
}
