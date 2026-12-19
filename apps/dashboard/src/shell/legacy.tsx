import { useEffect, useRef, useState } from 'react';
import { type Child, mount } from '../dom.ts';

/**
 * Mounts DOM built by a page not yet ported to React. It renders once; give it a `key`
 * that changes whenever the page should render again (the route, a preference).
 */
export function Legacy({ render, className }: { render: () => Child; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [first] = useState(() => render);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    mount(el, first());
    return () => el.replaceChildren();
  }, [first]);
  return <div ref={ref} className={className} />;
}
