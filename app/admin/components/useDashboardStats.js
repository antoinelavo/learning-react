'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

// Head-only count. `null` when the query fails, so the UI shows "-" instead of
// a wrong number.
async function count(query) {
  const { count: n, error } = await query;
  return error ? null : (n ?? 0);
}

const head = (table, column = 'id') =>
  supabase.from(table).select(column, { count: 'exact', head: true });

function average(total, n) {
  if (total == null || n == null) return null;
  return n > 0 ? (total / n).toFixed(1) : '0';
}

function sumOrNull(a, b) {
  return a == null || b == null ? null : a + b;
}

// Everything the overview cards, the 처리 필요 panel and the stats table show.
// `data` is null while loading; individual values are null when their query failed.
export default function useDashboardStats(enabled) {
  const [data, setData] = useState(null);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;

    async function load() {
      const weekAgo = new Date();
      weekAgo.setDate(weekAgo.getDate() - 7);
      const since = weekAgo.toISOString();

      const [
        approvedTeachers,
        pendingTeachers,
        studentJobs,
        studentViews,
        studentSubs,
        studentNew,
        studentOpen,
        studentClosed,
        hagwonRequests,
        hagwonViews,
        hagwonSubs,
        hagwonNew,
        hagwonOpen,
        hagwonClosed,
      ] = await Promise.all([
        // Test teachers are not real teachers (see CLAUDE.md).
        count(head('teachers').eq('status', 'approved').not('is_test', 'is', true)),
        count(head('teachers').eq('status', 'pending')),
        count(head('student_jobs')),
        count(head('student_job_views')),
        count(head('newsletter_subscriptions')),
        count(head('student_jobs').gte('created_at', since)),
        count(head('student_jobs').eq('status', 'OPEN')),
        count(head('student_jobs').eq('status', 'CLOSED')),
        count(head('hagwon_requests')),
        count(head('hagwon_request_views', '*')),
        count(head('hagwon_newsletter_subscriptions')),
        count(head('hagwon_requests').gte('created_at', since)),
        count(head('hagwon_requests').eq('status', 'OPEN')),
        count(head('hagwon_requests').eq('status', 'CLOSED')),
      ]);

      if (cancelled) return;
      setData({
        approvedTeachers,
        pendingTeachers,
        studentJobs,
        studentViews,
        studentSubs,
        studentNew,
        studentOpen,
        studentClosed,
        avgStudentViews: average(studentViews, studentJobs),
        hagwonRequests,
        hagwonViews,
        hagwonSubs,
        hagwonNew,
        hagwonOpen,
        hagwonClosed,
        avgHagwonViews: average(hagwonViews, hagwonRequests),
        totalSubs: sumOrNull(studentSubs, hagwonSubs),
      });
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  return data;
}
