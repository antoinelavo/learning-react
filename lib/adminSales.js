// Server-only data loading for the admin sales routes.

const PAGE = 1000; // Supabase returns at most this many rows per request.

export async function fetchAll(buildQuery) {
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await buildQuery().range(from, from + PAGE - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < PAGE) return rows;
  }
}

// Contacts each 플러스 buyer has viewed, for the refund terms.
export async function revealTimes(db, orders) {
  const teacherIds = [
    ...new Set(orders.filter((o) => o.product === 'plus' && o.status === 'paid').map((o) => o.teacher_id)),
  ].filter((id) => id != null);
  if (!teacherIds.length) return new Map();

  const rows = await fetchAll(() =>
    db.from('teacher_revealed_requests').select('teacher_id, revealed_at').in('teacher_id', teacherIds).order('id')
  );
  const times = new Map();
  for (const row of rows) {
    if (!times.has(row.teacher_id)) times.set(row.teacher_id, []);
    times.get(row.teacher_id).push(row.revealed_at);
  }
  return times;
}

export function revealsSince(times, order) {
  if (!order.paid_at) return 0;
  const paidAt = new Date(order.paid_at);
  return (times.get(order.teacher_id) || []).filter((at) => new Date(at) >= paidAt).length;
}
