'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

// Open deposit requests (플러스 and premium) waiting to be confirmed. Requests
// older than this are left to /admin/sales: most were never paid.
const OPEN_DAYS = 30;

// `null` while loading or when the query fails, so callers can show "-"
// instead of a wrong number.
export default function usePendingDepositCount(enabled) {
  const [count, setCount] = useState(null);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    supabase
      .from('orders')
      .select('id', { count: 'exact', head: true })
      .eq('method', 'manual_bank')
      .eq('status', 'pending')
      .eq('is_test', false)
      .gte('created_at', new Date(Date.now() - OPEN_DAYS * 86_400_000).toISOString())
      .then(({ count: n, error }) => {
        if (!cancelled && !error) setCount(n ?? 0);
      });
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  return count;
}
