import type { IconName } from "./icons.ts";

export interface AgentPrompt {
	title: string;
	prompt: string;
	icon: IconName;
}

const ANATELY = "Use the Anately MCP tools";

export const HOME_PROMPTS: AgentPrompt[] = [
	{
		title: "Fix the top errors",
		icon: "alert",
		prompt: `${ANATELY}: run site_health for the last 30 days, take the 3 most frequent JavaScript errors, read a replay of each with list_replays (has: ["errors"]) and summarise_replay, find the cause in this codebase and fix them. Tell me what each fix changes.`,
	},
	{
		title: "Find conversion drop-offs",
		icon: "funnel",
		prompt: `${ANATELY}: list the key events (list_events) and build the main conversion funnel from landing to the conversion event with query_funnel, broken down by device and channel. Find the biggest drop-off, watch sessions that dropped there (list_replays with did_event / not_event), and propose concrete changes to the page or flow. Save the funnel with save_insight.`,
	},
	{
		title: "Mark what success looks like",
		icon: "flag",
		prompt: `${ANATELY}: run list_events and read this codebase to work out which events mean a visitor succeeded (signup, purchase, pledge, lead). Mark them with mark_event role "conversion", and mark useful engagement events "important". If the site doesn't track its conversions yet, add the tracking (instrument tells you the code), deploy, then mark them.`,
	},
	{
		title: "What is frustrating people?",
		icon: "replay",
		prompt: `${ANATELY}: run analyse_replays for the last 14 days. For the top rage-clicked and dead-clicked elements, open an example (summarise_replay, replay_snapshot), find the element in this codebase by its selector, and fix what makes people click it repeatedly.`,
	},
	{
		title: "Weekly report",
		icon: "reports",
		prompt: `${ANATELY}: run overview for the last 7 days vs the week before, query_sources by channel and campaign, and site_health. Write me a short weekly report: what changed, which sources converted best, what broke, and the 3 things worth doing next.`,
	},
];

export const INSIGHT_PROMPT = `${ANATELY} to build the analyses this product needs. First run list_events and list_insights, and read this codebase to understand what the product does and which events mean success. Then create and save (save_insight) a small set of analyses: the main conversion funnel, weekly active users, retention of new visitors, and trends of the key events broken down by channel or campaign. Document undocumented events with define_event and mark conversions with mark_event. If an event we need isn't tracked yet, add it (instrument shows the code) and tell me.`;
