import { useSyncExternalStore } from "react";

function subscribe(onChange: () => void): () => void {
	window.addEventListener("hashchange", onChange);
	return () => window.removeEventListener("hashchange", onChange);
}

/** The current hash, re-rendering on every navigation. */
export function useHash(): string {
	return useSyncExternalStore(subscribe, () => location.hash);
}
