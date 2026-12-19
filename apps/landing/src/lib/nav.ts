/** Side navigation shared by docs and guides. */

import { DOCS } from './docs.ts';
import { GUIDES } from './guides.ts';

const guideLinks = (kind: 'framework' | 'topic') =>
  GUIDES.filter((g) => g.kind === kind).map((g) => ({
    label: g.label,
    href: `/guides/${g.slug}/`,
  }));

export const DOCS_NAV = [
  { title: 'Docs', links: DOCS.map((d) => ({ label: d.title, href: `/docs/${d.slug}/` })) },
  { title: 'Guides', links: guideLinks('topic') },
];

export const GUIDES_NAV = [
  { title: 'Frameworks', links: guideLinks('framework') },
  { title: 'Topics', links: guideLinks('topic') },
];
