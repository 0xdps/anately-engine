<img src="https://www.anately.app/logo.webp" alt="Anately" width="64">

# anately-web

The browser SDK for [Anately](https://github.com/0xdps/anately-engine): open-source, agent-first analytics that runs in your own Cloudflare account.

You need a Anately deployment first: run `npx anately-cli init` in your project.

```sh
npm i anately-web
```

```ts
import { anately } from 'anately-web';

anately.init({ host: 'https://anately.acme.workers.dev', project: 'acme' });

anately.capture('signup_completed', { plan: 'pro' });
anately.identify(user.id, { plan: user.plan });

if (anately.flag('new-checkout') === 'test') showNewCheckout();
```

Pageviews (including client-side navigation), clicks, errors and web vitals are captured automatically. About 4 KB gzipped, no dependencies. Session replay loads a separate recorder from your Worker only for recorded sessions.

No build step? Use the script tag your Worker serves instead:

```html
<script defer src="https://anately.acme.workers.dev/s.js" data-project="acme"></script>
```

Full reference: [apps/landing/docs/sdk.md](https://github.com/0xdps/anately-engine/blob/trunk/apps/landing/docs/sdk.md). License: MIT.
