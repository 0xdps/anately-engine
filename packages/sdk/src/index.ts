/**
 * anately-web — the Anately browser SDK.
 *
 * ```ts
 * import { anately } from 'anately-web';
 *
 * anately.init({ host: 'https://anately.acme.workers.dev', project: 'acme' });
 * anately.capture('signup_completed', { plan: 'pro' });
 * anately.identify(user.id, { plan: 'pro' });
 * if (anately.flag('new-checkout') === 'test') showNewCheckout();
 * ```
 *
 * No build step? Use the script tag the Worker serves instead:
 * `<script defer src="https://anately.acme.workers.dev/s.js" data-project="acme"></script>`
 */

import { Anately } from './client.ts';

export type {
  AnatelyOptions,
  AutocaptureOptions,
  ConsoleLevel,
  Persistence,
  ReplayOptions,
  WireEvent,
} from './types.ts';
export { Anately };

/** The default client. Call `anately.init()` once, as early as possible. */
export const anately = new Anately();
