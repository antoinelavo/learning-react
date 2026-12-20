'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

// Pending 플러스 bank-transfer requests. `null` while loading or when the
// query fails, so callers can show "-" instead of a wrong number.
export default function usePendingPlusCount(enabled) {
  const [count, setCount] = useState(null);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    supabase
      .from('payments')
      .select('id', { count: 'exact', head: true })
      .eq('provider', 'bank_transfer')
      .eq('status', 'pending')
      .then(({ count: n, error }) => {
        if (!cancelled && !error) setCount(n ?? 0);
      });
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  return count;
}
