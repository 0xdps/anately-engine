/** A short message in the bottom-right corner. */
export function toast(message: string, kind: "ok" | "error" = "ok"): void {
	for (const old of document.querySelectorAll("[data-toast]")) old.remove();
	const el = document.createElement("div");
	el.dataset.toast = "";
	el.setAttribute("role", "status");
	el.textContent = message;
	el.className = `fixed right-6 bottom-6 z-[100] rounded-[10px] px-4 py-2.5 text-[13.5px] font-semibold shadow-lg transition-all duration-300 ${
		kind === "ok" ? "bg-foreground text-background" : "bg-bad text-white"
	}`;
	document.body.appendChild(el);
	setTimeout(() => el.classList.add("translate-y-1.5", "opacity-0"), 2800);
	setTimeout(() => el.remove(), 3200);
}
