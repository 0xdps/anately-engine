import { useEffect, useReducer, useState } from 'react';
import { api } from '../api.ts';

type Params = Record<string, string | number | undefined>;

export interface ApiState<T> {
  data: T | undefined;
  error: unknown;
  loading: boolean;
  /** Fetch again, e.g. after a change. */
  reload: () => void;
}

/** Runs `load` when `key` changes (null skips it), dropping answers that arrive after a newer key. */
function useLoad<T>(key: string | null, load: () => Promise<T>): ApiState<T> {
  const [state, setState] = useState<{ data?: T; error?: unknown; loading: boolean }>({
    loading: key !== null,
  });
  const [version, reload] = useReducer((n: number) => n + 1, 0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `key` stands for what `load` fetches
  useEffect(() => {
    if (key === null) return;
    let live = true;
    setState((s) => ({ ...s, loading: true }));
    load().then(
      (data) => live && setState({ data, loading: false }),
      (error: unknown) => live && setState({ error, loading: false }),
    );
    return () => {
      live = false;
    };
  }, [key, version]);

  return { data: state.data, error: state.error, loading: state.loading, reload };
}

/** GET an API path; fetches again when the path or params change. Pass null to skip. */
export function useApi<T>(path: string | null, params: Params = {}): ApiState<T> {
  return useLoad(path === null ? null : `${path}?${JSON.stringify(params)}`, () =>
    api.get<T>(path!, params),
  );
}

/** POST a body to an API path; posts again when the body changes. Pass null to skip. */
export function usePost<T>(path: string, body: unknown): ApiState<T> {
  return useLoad(body === null ? null : `${path} ${JSON.stringify(body)}`, () =>
    api.post<T>(path, body),
  );
}
