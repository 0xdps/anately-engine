import { h } from "../dom.ts";
import { icon } from "./icons.ts";

export function toast(message: string, kind: "ok" | "error" = "ok"): void {
	for (const old of document.querySelectorAll(".toast")) old.remove();
	const el = h(
		"div",
		{ class: `toast ${kind}`, role: "status" },
		icon(kind === "ok" ? "check" : "alert", 16),
		message,
	);
	document.body.appendChild(el);
	setTimeout(() => el.classList.add("leaving"), 2800);
	setTimeout(() => el.remove(), 3200);
}
