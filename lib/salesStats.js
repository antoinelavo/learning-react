// Pure sales and drop-off numbers for /admin/sales, from rows of `orders` and
// `payment_events`. Money received = paid or later refunded; net subtracts
// refunds. Months follow Korea time.

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 86_400_000;

export const FUNNEL_STEPS = ['pricing_viewed', 'pay_clicked', 'order_created', 'paid', 'fulfilled'];

// An unpaid order counts as dropped off after this long.
const UNPAID_AFTER_MS = { card: DAY_MS, transfer: DAY_MS, manual_bank: 7 * DAY_MS };

export function kstMonth(iso) {
  return new Date(new Date(iso).getTime() + KST_OFFSET_MS).toISOString().slice(0, 7);
}

const received = (order) => Boolean(order.paid_at) && ['paid', 'refunded'].includes(order.status);
const net = (order) => order.amount - (order.refunded_amount || 0);
const buyerKey = (row) => row.user_id || (row.teacher_id != null ? `t${row.teacher_id}` : null);

function group(orders, keyOf) {
  const rows = new Map();
  for (const order of orders) {
    const key = keyOf(order);
    const row = rows.get(key) || { key, count: 0, gross: 0, refunded: 0, net: 0 };
    row.count += 1;
    row.gross += order.amount;
    row.refunded += order.refunded_amount || 0;
    row.net += net(order);
    rows.set(key, row);
  }
  return [...rows.values()];
}

// A premium order covering several subjects is split between them, so the
// subject totals add up to the premium total.
function bySubject(orders) {
  const rows = new Map();
  for (const order of orders) {
    if (order.product !== 'premium' || !order.subjects?.length) continue;
    const total = net(order);
    const share = Math.floor(total / order.subjects.length);
    order.subjects.forEach((subject, i) => {
      const row = rows.get(subject) || { key: subject, count: 0, net: 0 };
      row.count += 1;
      row.net += i === 0 ? total - share * (order.subjects.length - 1) : share;
      rows.set(subject, row);
    });
  }
  return [...rows.values()].sort((a, b) => b.net - a.net);
}

export function salesStats(allOrders, { includeTest = false } = {}) {
  const orders = allOrders.filter((o) => (includeTest || !o.is_test) && received(o));

  // A fully refunded order doesn't make someone a buyer.
  const kept = orders.filter((o) => net(o) > 0 && buyerKey(o));
  const buyers = new Map();
  for (const order of kept) {
    const key = buyerKey(order);
    const row = buyers.get(key) || { key, name: order.buyer_name, orders: 0, net: 0, lastPaidAt: order.paid_at };
    row.orders += 1;
    row.net += net(order);
    if (order.paid_at >= row.lastPaidAt) {
      row.lastPaidAt = order.paid_at;
      row.name = order.buyer_name || row.name;
    }
    buyers.set(key, row);
  }
  const repeat = [...buyers.values()].filter((b) => b.orders > 1).sort((a, b) => b.orders - a.orders || b.net - a.net);

  return {
    total: {
      count: orders.length,
      gross: orders.reduce((sum, o) => sum + o.amount, 0),
      refunded: orders.reduce((sum, o) => sum + (o.refunded_amount || 0), 0),
      net: orders.reduce((sum, o) => sum + net(o), 0),
      buyers: buyers.size,
      repeatBuyers: repeat.length,
    },
    byMonth: group(orders, (o) => kstMonth(o.paid_at)).sort((a, b) => b.key.localeCompare(a.key)),
    byProduct: group(orders, (o) => o.product).sort((a, b) => b.net - a.net),
    byMethod: group(orders, (o) => o.method).sort((a, b) => b.net - a.net),
    bySubject: bySubject(orders),
    repeat,
  };
}

// `days` = 0 means everything.
export function dropOffStats(allOrders, allEvents, { days = 0, includeTest = false, now = new Date() } = {}) {
  const since = days ? now.getTime() - days * DAY_MS : 0;
  const inRange = (row) => (includeTest || !row.is_test) && new Date(row.created_at).getTime() >= since;
  const events = allEvents.filter(inRange);

  // People (not clicks) who reached each step. A deposit confirmed for an
  // order copied from the old tables never went through the earlier steps, so
  // it is left out of 'paid' and 'fulfilled'.
  const started = new Set(allEvents.filter((e) => e.event === 'order_created').map((e) => e.order_ref));
  const funnel = FUNNEL_STEPS.map((step) => ({
    step,
    people: new Set(
      events
        .filter((e) => e.event === step && (!['paid', 'fulfilled'].includes(step) || started.has(e.order_ref)))
        .map(buyerKey)
        .filter(Boolean)
    ).size,
  }));

  const unpaid = allOrders.filter(
    (o) =>
      inRange(o) &&
      o.status === 'pending' &&
      now - new Date(o.created_at) > (UNPAID_AFTER_MS[o.method] ?? DAY_MS)
  );

  const reasons = new Map();
  for (const e of events) {
    if (e.event !== 'checkout_failed' && e.event !== 'fulfil_failed') continue;
    const reason = e.reason || '(이유 없음)';
    reasons.set(reason, (reasons.get(reason) || 0) + 1);
  }

  return {
    funnel,
    unpaid: group(unpaid, (o) => o.method).map(({ key, count, gross }) => ({ key, count, amount: gross })),
    reasons: [...reasons.entries()]
      .map(([reason, count]) => ({ reason, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10),
  };
}
