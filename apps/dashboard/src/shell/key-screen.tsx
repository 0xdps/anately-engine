import { ArrowRight, KeyRound } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api } from '../api.ts';
import { CodeBlock, ErrorState } from '../components/blocks.tsx';
import logo from '../logo.webp';
import { prefs } from '../state.ts';

/** Sign in by pasting the API key; it is kept in this browser's localStorage. */
export function KeyScreen({ onDone }: { onDone: () => void }) {
  const [key, setKey] = useState('');
  const [error, setError] = useState<unknown>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    prefs.key = key.trim();
    try {
      await api.get('/api');
      onDone();
    } catch (err) {
      prefs.key = null;
      setError(err);
    }
  };
  return (
    <main className="grid min-h-screen place-items-center bg-[radial-gradient(ellipse_at_top,color-mix(in_srgb,var(--ink)_6%,transparent),transparent_60%)] p-6">
      <div className="grid w-full max-w-md gap-5">
        <div className="grid gap-4 rounded-2xl border border-border bg-card p-7 shadow-lg">
          <div className="flex items-center gap-2.5 text-lg font-bold">
            <img src={logo} alt="" className="h-[34px] w-auto" />
            Anately
          </div>
          <div>
            <h1 className="m-0 text-[22px] font-bold tracking-tight">Open your dashboard</h1>
            <p className="m-0 mt-1.5 text-muted-foreground">
              Paste the API key that <code>anately init</code> created. Print it again any time:
            </p>
          </div>
          <CodeBlock code="npx anately-cli key" />
          <form className="grid gap-3" onSubmit={submit}>
            <Input
              type="password"
              required
              autoComplete="off"
              placeholder="Paste your Anately API key"
              aria-label="API key"
              className="h-10"
              value={key}
              onChange={(e) => setKey(e.target.value)}
            />
            {error ? <ErrorState error={error} /> : null}
            <Button type="submit" size="lg" className="h-10">
              Open dashboard
              <ArrowRight />
            </Button>
          </form>
          <p className="m-0 flex gap-1.5 text-xs text-muted-foreground">
            <KeyRound className="mt-px size-3.5 shrink-0" />
            The key stays in this browser. Share the read-only key to let people look without
            changing flags.
          </p>
        </div>
        <p className="m-0 text-center text-xs text-muted-foreground">
          Analytics that lives in your own Cloudflare account.
        </p>
      </div>
    </main>
  );
}
