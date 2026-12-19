import { useMemo, useSyncExternalStore } from 'react';
import { currentRoute, type Route } from '../state.ts';

function subscribe(onChange: () => void): () => void {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

/** The current hash, re-rendering on every navigation. */
export function useHash(): string {
  return useSyncExternalStore(subscribe, () => location.hash);
}

export function useRoute(): Route {
  const hash = useHash();
  return useMemo(() => currentRoute(hash), [hash]);
}
