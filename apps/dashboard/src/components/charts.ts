export const SERIES = ["var(--accent)", "var(--cobalt)", "var(--amber)", "var(--ruby)", "var(--teal)", "var(--smoke)"];

interface LineSeries {
	label: string;
	values: number[];
	/** The same series over the previous period, drawn dashed. Aligned by index. */
	previous?: number[];
}

type ChartType = "line" | "area" | "bar";

interface ChartOptions {
	height?: number;
	type?: ChartType;
	/** X labels to use instead of formatting `buckets`. */
	labels?: string[];
	/** Format for axis ticks and the tooltip. Default: counts. */
	format?: (n: number) => string;
	/** Fixed top of the y axis (e.g. 1 for rates). */
	yMax?: number;
	/** Hide the legend even with several series. */
	legend?: boolean;
}
