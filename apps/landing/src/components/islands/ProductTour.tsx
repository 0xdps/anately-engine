import { CheckIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { TourItem } from '@/lib/content';

declare global {
  interface Window {
    anately?: { capture(event: string, props?: Record<string, unknown>): void };
  }
}

/** The product tour: one tab per tool, each with a real dashboard screenshot. */
export default function ProductTour({ items }: { items: TourItem[] }) {
  return (
    <Tabs
      defaultValue={items[0]!.id}
      className="gap-10"
      onValueChange={(value) => window.anately?.capture('tour_tab_selected', { tab: value })}
    >
      <TabsList variant="line" className="h-auto w-full flex-wrap justify-center gap-x-2 gap-y-1">
        {items.map((t) => (
          <TabsTrigger
            key={t.id}
            value={t.id}
            className="data-active:text-foreground flex-none px-3 py-1.5 text-sm after:!bottom-0"
          >
            {t.label}
          </TabsTrigger>
        ))}
      </TabsList>
      {items.map((t) => (
        <TabsContent
          key={t.id}
          value={t.id}
          keepMounted
          className="grid items-start gap-10 data-[hidden]:hidden lg:grid-cols-[minmax(0,21rem)_minmax(0,1fr)]"
        >
          <div className="lg:pt-4">
            <h3 className="text-2xl font-semibold md:text-3xl">{t.title}</h3>
            <p className="text-muted-foreground mt-4 text-[0.9375rem] leading-7">{t.text}</p>
            <ul className="mt-6 grid gap-3 text-[0.9375rem]">
              {t.bullets.map((b) => (
                <li key={b} className="flex gap-3">
                  <CheckIcon className="text-primary mt-1 size-4 shrink-0" aria-hidden />
                  <span>{b}</span>
                </li>
              ))}
            </ul>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Button render={<a href={t.demo} />} nativeButton={false} size="lg">
                Open in the demo
              </Button>
              <a href={t.docs} className="text-sm font-medium underline-offset-4 hover:underline">
                Read the docs
              </a>
            </div>
          </div>
          <div className="bg-card shadow-pane overflow-hidden rounded-xl border">
            {(['light', 'dark'] as const).map((mode) => (
              <img
                key={mode}
                src={`/img/${t.shot}-${mode}.webp`}
                alt={t.alt}
                width={1440}
                height={900}
                loading="lazy"
                decoding="async"
                className={
                  mode === 'light' ? 'block w-full dark:hidden' : 'hidden w-full dark:block'
                }
              />
            ))}
          </div>
        </TabsContent>
      ))}
    </Tabs>
  );
}
