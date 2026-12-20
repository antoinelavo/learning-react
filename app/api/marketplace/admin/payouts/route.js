// Admin payouts. Earnings count once an order is paid, not refunded, not yet
// in a payout, and at least 7 days old. Admin pays by bank transfer outside
// the site, then POSTs here to record it and lock those orders.
import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { requireAdmin, jsonError } from '@/lib/marketplaceAuth';
import { kstMonthStart, payoutEligibleBefore } from '@/lib/marketplace';

async function loadEligibleOrders(db, teacherId) {
  let query = db
    .from('marketplace_orders')
    .select('id, seller_teacher_id, price_krw, platform_fee_krw, seller_earning_krw, paid_at')
    .eq('status', 'paid')
    .is('payout_id', null)
    .lte('paid_at', payoutEligibleBefore().toISOString());
  if (teacherId) query = query.eq('seller_teacher_id', teacherId);
  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

export async function GET(request) {
  try {
    const auth = await requireAdmin(request);
    if (auth.response) return auth.response;
    const db = getSupabaseAdmin();

    const orders = await loadEligibleOrders(db, null);
    const groups = new Map();
    for (const o of orders) {
      const month = kstMonthStart(o.paid_at);
      const key = `${o.seller_teacher_id}|${month}`;
      const g = groups.get(key) || { teacherId: o.seller_teacher_id, month, count: 0, totalSalesKrw: 0, platformFeeKrw: 0, sellerEarningKrw: 0 };
      g.count += 1;
      g.totalSalesKrw += o.price_krw;
      g.platformFeeKrw += o.platform_fee_krw;
      g.sellerEarningKrw += o.seller_earning_krw;
      groups.set(key, g);
    }

    const teacherIds = [...new Set([...groups.values()].map((g) => g.teacherId))];
    const { data: teachers } = teacherIds.length
      ? await db.from('teachers').select('id, name, bank_name, bank_account_number, bank_account_holder').in('id', teacherIds)
      : { data: [] };
    const byId = new Map((teachers || []).map((t) => [t.id, t]));

    const { data: paid } = await db
      .from('marketplace_payouts')
      .select('id, teacher_id, period_month, seller_earning_krw, paid_at, note, teacher:teachers(name)')
      .order('paid_at', { ascending: false })
      .limit(100);

    return NextResponse.json({
      due: [...groups.values()]
        .sort((a, b) => a.month.localeCompare(b.month))
        .map((g) => ({ ...g, teacher: byId.get(g.teacherId) || null })),
      paid: paid || [],
    });
  } catch (err) {
    console.error('marketplace admin payouts GET:', err);
    return jsonError('server_error', 500);
  }
}

export async function POST(request) {
  try {
    const auth = await requireAdmin(request);
    if (auth.response) return auth.response;

    const body = await request.json().catch(() => ({}));
    const teacherId = Number(body.teacherId);
    const month = String(body.month || '');
    if (!Number.isInteger(teacherId) || !/^\d{4}-\d{2}-01$/.test(month)) return jsonError('invalid_input');
    const note = String(body.note ?? '').trim().slice(0, 500) || null;

    const db = getSupabaseAdmin();
    const orders = (await loadEligibleOrders(db, teacherId)).filter((o) => kstMonthStart(o.paid_at) === month);
    if (orders.length === 0) return jsonError('nothing_to_pay');

    const sum = (field) => orders.reduce((s, o) => s + o[field], 0);
    const { data: payout, error } = await db
      .from('marketplace_payouts')
      .insert({
        teacher_id: teacherId,
        period_month: month,
        total_sales_krw: sum('price_krw'),
        platform_fee_krw: sum('platform_fee_krw'),
        seller_earning_krw: sum('seller_earning_krw'),
        note,
        paid_by: auth.user.id,
      })
      .select('id')
      .single();
    if (error) {
      console.error('marketplace payout insert:', error);
      return jsonError('server_error', 500);
    }

    // Lock exactly these orders; a refund or another payout can't touch them.
    const { data: locked } = await db
      .from('marketplace_orders')
      .update({ payout_id: payout.id })
      .in('id', orders.map((o) => o.id))
      .is('payout_id', null)
      .eq('status', 'paid')
      .select('id');
    if ((locked || []).length !== orders.length) {
      // Another click or a refund got there first: undo so no payout row ever
      // records money that isn't backed by exactly these locked orders.
      console.error('marketplace payout: order set changed, expected', orders.length, 'got', (locked || []).length);
      await db.from('marketplace_orders').update({ payout_id: null }).eq('payout_id', payout.id);
      await db.from('marketplace_payouts').delete().eq('id', payout.id);
      return jsonError('orders_changed', 409);
    }
    return NextResponse.json({ ok: true, orders: locked.length });
  } catch (err) {
    console.error('marketplace admin payouts POST:', err);
    return jsonError('server_error', 500);
  }
}
