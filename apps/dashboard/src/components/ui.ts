import { type Child, h } from "../dom.ts";
import { type IconName, icon } from "./icons.ts";

interface PanelOptions {
	/** Queries behind this panel, shown in the SQL pane. */
	sql?: string[];
	/** Extra controls in the panel header. */
	actions?: Child;
	class?: string;
	/** Small muted line under the title. */
	subtitle?: Child;
	icon?: IconName;
}

export function copyButton(
	text: string | (() => string),
	label = "Copy",
	iconName: IconName = "copy",
): HTMLButtonElement {
	const text_ = h("span", {}, label);
	const button = h("button", { class: "ghost small", type: "button" }, icon(iconName, 14), text_);
	button.addEventListener("click", async () => {
		try {
			await navigator.clipboard.writeText(typeof text === "function" ? text() : text);
			text_.textContent = "Copied";
			button.classList.add("copied");
		} catch {
			text_.textContent = "Copy failed";
		}
		setTimeout(() => {
			text_.textContent = label;
			button.classList.remove("copied");
		}, 1500);
	});
	return button;
}

type SkeletonShape = "block" | "kpis" | "chart" | "table" | "cards" | "report";

interface EmptyOptions {
	icon?: IconName;
	title?: string;
}

/** A segmented control for switching between a few views of the same data. */
export function tabs<T extends string>(
	options: { value: T; label: string; icon?: IconName }[],
	selected: T,
	onSelect: (value: T) => void,
	className = "",
): HTMLElement {
	return h(
		"div",
		{ class: `tabs ${className}`, role: "tablist" },
		options.map((o) =>
			h(
				"button",
				{
					type: "button",
					role: "tab",
					"aria-selected": String(o.value === selected),
					class: o.value === selected ? "tab active" : "tab",
					onclick: () => onSelect(o.value),
				},
				o.icon ? icon(o.icon, 14) : null,
				o.label,
			),
		),
	);
}

/** A small button with an icon and optional text. */
export function iconButton(
	name: IconName,
	label: string,
	onClick: () => void,
	options: { text?: boolean; class?: string } = {},
): HTMLButtonElement {
	return h(
		"button",
		{
			type: "button",
			class: `${options.text ? "ghost small" : "icon-button"} ${options.class ?? ""}`,
			"aria-label": label,
			title: label,
			onclick: onClick,
		},
		icon(name, options.text ? 14 : 16),
		options.text ? label : null,
	);
}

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
