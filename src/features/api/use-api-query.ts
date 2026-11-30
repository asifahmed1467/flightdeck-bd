'use client';

import { useCallback, useEffect, useState } from 'react';
import type { z } from 'zod';

import { useI18n } from '@/i18n/i18n-provider';

import { api, type ApiFailure } from './client';

export interface ApiQuery<T> {
  /** Data for the current path; undefined while loading or after a failure. */
  data: T | undefined;
  failure: ApiFailure | null;
  loading: boolean;
  reload: () => void;
}

/**
 * GET a contract-checked resource. Answers for an older path are ignored, so a
 * quick change of search never shows stale results. Pass a module-level schema.
 */
export function useApiQuery<S extends z.ZodType>(path: string | null, schema: S): ApiQuery<z.output<S>> {
  const { locale } = useI18n();
  const [attempt, setAttempt] = useState(0);
  const [answer, setAnswer] = useState<{
    key: string;
    data?: z.output<S>;
    failure?: ApiFailure;
  } | null>(null);
  const key = path === null ? null : `${locale} ${String(attempt)} ${path}`;

  useEffect(() => {
    if (path === null || key === null) return;
    let live = true;
    void api(path, schema, { locale }).then((result) => {
      if (!live) return;
      setAnswer(result.ok ? { key, data: result.data } : { key, failure: result.failure });
    });
    return () => {
      live = false;
    };
  }, [path, key, schema, locale]);

  const reload = useCallback(() => {
    setAttempt((n) => n + 1);
  }, []);
  const current = key !== null && answer?.key === key ? answer : null;
  return {
    data: current?.data,
    failure: current?.failure ?? null,
    loading: key !== null && current === null,
    reload,
  };
}
