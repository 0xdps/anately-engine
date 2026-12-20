/**
 * Behaviour shared by every page: copy buttons, links that send an event, and the
 * hero's SQL see-through. Each part works without the others, and every page reads
 * fine with no JavaScript at all.
 */

declare global {
	interface Window {
		anately?: { capture(event: string, props?: Record<string, unknown>): void };
	}
}

const track = (event: string, props?: Record<string, unknown>) => window.anately?.capture(event, props);

// Copy buttons: data-copy holds the text, or data-copy-from names the element holding it.
for (const button of document.querySelectorAll<HTMLButtonElement>("button[data-copy], button[data-copy-from]")) {
	const label = button.textContent;
	button.addEventListener("click", async () => {
		const text =
			button.dataset.copy ?? document.getElementById(button.dataset.copyFrom ?? "")?.textContent?.trim() ?? "";
		try {
			await navigator.clipboard.writeText(text);
			button.textContent = "Copied";
			button.toggleAttribute("data-copied", true);
			track(button.dataset.event ?? "copied", { text: text.slice(0, 80), page: location.pathname });
		} catch {
			button.textContent = "Select and copy";
		}
		setTimeout(() => {
			button.textContent = label;
			button.toggleAttribute("data-copied", false);
		}, 1600);
	});
}

// Links that carry an analytics event
for (const link of document.querySelectorAll<HTMLAnchorElement>("a[data-event]"))
	link.addEventListener("click", () => track(link.dataset.event!, { page: location.pathname }));

export {};
