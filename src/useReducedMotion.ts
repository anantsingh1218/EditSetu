import { useSyncExternalStore } from 'react';

const query = window.matchMedia('(prefers-reduced-motion: reduce)');

function subscribe(onChange: () => void) {
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

// True when the person asked their device for less movement.
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, () => query.matches);
}
