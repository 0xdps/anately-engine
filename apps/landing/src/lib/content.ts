/** Copy shared by the homepage, the pricing page and the markdown twins (index.md, llms.txt). */

/** [question, answer]; answers may hold <a> and <code>. */
export const FAQ: [string, string][] = [
  [
    'Is Anately free?',
    'The software is free and MIT licensed. It runs in your Cloudflare account, so you pay Cloudflare\'s list prices and nothing else. A small site fits in the Workers Free plan ($0). Above that, the Workers Paid plan is $5 a month and includes 10 million requests and 50 million D1 rows written; most sites never go past it. The <a href="/pricing/">calculator</a> shows your number.',
  ],
  [
    'Where is my data stored?',
    'In a D1 database and an R2 bucket in your own Cloudflare account. There is no Anately server: nothing is sent to the Anately project or any third party. Add <code>--eu</code> at install to keep data in the EU jurisdiction.',
  ],
  [
    'Does my site have to be on Cloudflare?',
    'No. Any website or app can send events to the Anately Worker on its <code>workers.dev</code> address. If your domain is on Cloudflare, you can also serve Anately from a path on it (<code>--route example.com</code> serves it at <code>/_anately</code>), which keeps it first-party and out of reach of most ad blockers.',
  ],
  [
    'Do I need a cookie banner?',
    'In cookieless mode Anately stores nothing on the device and never stores IP addresses. Whether you need consent depends on your jurisdiction and on everything else your site does, so take your own legal advice. <a href="/guides/cookieless-analytics/">How cookieless mode works</a>.',
  ],
  [
    'What happens when I outgrow D1?',
    'A D1 database holds up to 10 GB on Workers Paid, which is tens of millions of events. Set <code>ANATELY_RETENTION_DAYS</code> to keep a rolling window, or install with <code>--lake</code> to stream events into Apache Iceberg tables in R2, which have no size limit.',
  ],
  [
    'Can my coding agent use it?',
    '<code>anately init</code> writes <code>AGENTS.md</code>, a Claude Code skill and an MCP server entry into your project. The agent can then query trends, funnels, retention, people and replays, run read-only SQL, and create flags and experiments. Every answer comes with the SQL that produced it and a dashboard link.',
  ],
  [
    'Can I get my data out?',
    'It is already yours: a SQLite database in your account. Query it with SQL in the dashboard or CLI, export it with <code>wrangler d1 export</code>, or point any Iceberg reader at the lake tables.',
  ],
  [
    'Is it ready for production?',
    'Anately is new (0.x). The D1 store, SDK, dashboard, MCP server and CLI are covered by unit, integration and browser end-to-end tests, and the lake store is checked against DataFusion in CI.',
  ],
];

export interface TourItem {
  id: string;
  label: string;
  title: string;
  text: string;
  bullets: string[];
  shot: string;
  alt: string;
  demo: string;
  docs: string;
}

export const TOUR: TourItem[] = [
  {
    id: 'web',
    label: 'Web analytics',
    title: 'Every visitor, source and page, at a glance',
    text: 'The numbers you check every morning: visitors, page views, sessions, bounce rate and time on site against the previous period, with sources, campaigns, pages, countries and devices. Click any row to filter the whole report.',
    bullets: [
      'Core Web Vitals and JavaScript errors on the same page',
      'UTM campaigns and channels, with conversion per source',
      'Cookieless mode: nothing stored on the device',
    ],
    shot: 'web',
    alt: 'Anately web analytics report: visitors, page views, sessions and bounce rate with a 30-day chart against the previous period, and tables of pages, countries and devices.',
    demo: '/demo/#/reports?project=demo&from=-30d',
    docs: '/docs/queries/#web',
  },
  {
    id: 'product',
    label: 'Product analytics',
    title: 'Funnels, retention and trends on any event',
    text: 'Ask product questions without a data team: where people drop out of signup, which week’s users stick around, how revenue splits by plan. Filter and break down by any event or person property, or a saved cohort.',
    bullets: [
      'Trends, funnels and retention, with the previous period overlaid',
      'People and cohorts: identify() joins anonymous visits to accounts',
      'Read-only SQL on raw events when a chart isn’t enough',
    ],
    shot: 'funnel',
    alt: 'An Anately funnel from visit to signup to payment, with conversion and drop-off at each step.',
    demo: '/demo/#/insights?project=demo&from=-30d',
    docs: '/docs/queries/',
  },
  {
    id: 'replay',
    label: 'Session replay',
    title: 'Watch the session, or read it',
    text: 'Recordings with every input masked, plus a timeline of what went wrong: rage and dead clicks, errors with stack frames, failed requests and console errors. Each session is also a text transcript your agent can read.',
    bullets: [
      'Record a sample of sessions, and every session with an error',
      'Search by what happened: errors, rage clicks, events, pages',
      'Patterns across sessions: the most frustrating elements and errors',
    ],
    shot: 'replay',
    alt: 'An Anately session replay: the recorded page on the left and a timeline of clicks, a TypeError, a failed request and rage clicks on the right.',
    demo: '/demo/#/replays?project=demo&from=-7d',
    docs: '/docs/sdk/#session-replay',
  },
  {
    id: 'experiments',
    label: 'Flags and A/B tests',
    title: 'Ship behind a flag, then prove it worked',
    text: 'Feature flags evaluated in your own Worker, with rollouts and targeting. Experiments on the same events as your analytics, with conversion per variant, the probability to beat control, lift intervals and sample-ratio checks.',
    bullets: [
      'Bayesian results you can read without a statistics course',
      'Ship the winner in one click: the flag serves it to everyone',
      'Your agent can create, start and read experiments',
    ],
    shot: 'experiment',
    alt: 'An Anately experiment: the test variant converts at 23.9% against 16.8% for control, with a 98% chance to beat control.',
    demo: '/demo/#/experiments/pricing-page-v2?project=demo&from=-30d',
    docs: '/docs/experiments/',
  },
  {
    id: 'sql',
    label: 'SQL',
    title: 'Every number shows the query behind it',
    text: 'Turn on the SQL switch and every panel shows the query that produced it. Copy it, change it, or start from scratch in the SQL editor. The same SQL runs on D1 and on the lake store.',
    bullets: [
      'Read-only SQL in the dashboard, the CLI and MCP',
      'Schema browser, results as a table or a chart, copy as CSV',
      'Nothing is hidden: the Worker in your account is the open-source code',
    ],
    shot: 'sql',
    alt: 'The Anately SQL editor with a query grouping events by name, and the results as a table.',
    demo: '/demo/#/sql?project=demo&from=-7d',
    docs: '/docs/queries/#sql',
  },
];

export function pricingFaq(checked: string): [string, string][] {
  return [
    [
      'Why is there no Anately plan?',
      'Anately is software you run, not a service. It deploys into your Cloudflare account, so Cloudflare bills you directly for what it uses. There is nothing to pay the Anately project.',
    ],
    [
      'Is the $5 Workers Paid plan just for Anately?',
      "No. It's per Cloudflare account and covers every Worker in it, along with the included requests, D1 and other allowances. If you already pay it, Anately's extra cost is usually $0.",
    ],
    [
      'How accurate is this?',
      `It's an estimate from Cloudflare's published list prices (checked ${checked}) and Anately's own write pattern: about three Worker requests per page view, five D1 row writes per event (the row plus four indexes) and about 450 bytes stored per event. Your Cloudflare dashboard has the real numbers. Once Anately is installed, Data › Usage &amp; cost in the Anately dashboard makes the same estimate from your actual volume.`,
    ],
    [
      'What uses the most?',
      'For most sites, D1 row writes from events, then session replay uploads. Recording 10% of sessions instead of all of them, dropping events nobody looks at, and setting a retention period all reduce the bill; the calculator shows each line.',
    ],
    [
      'What about very high traffic?',
      'Above tens of millions of events a month, D1’s 10 GB database limit matters more than price. Keep a rolling window with <code>ANATELY_RETENTION_DAYS</code>, or use the lake store (<code>--lake</code>), which streams events into Iceberg tables in R2 instead of D1.',
    ],
  ];
}

/** Plain text for JSON-LD and markdown twins. */
export const stripTags = (html: string) => html.replace(/<[^>]+>/g, '').replaceAll('&amp;', '&');
