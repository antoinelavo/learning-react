// Records the payment steps only the browser sees (pricing viewed, pay
// clicked, payment window closed or failed). Signed-in users only; no IP,
// phone number or card details are stored.
import { NextResponse } from 'next/server';
import { getSupabaseAdmin, getUserFromRequest } from '@/lib/supabaseAdmin';

const BROWSER_EVENTS = ['pricing_viewed', 'pay_clicked', 'checkout_failed'];
const PRODUCTS = ['plus', 'premium'];
const METHODS = ['card', 'transfer', 'manual_bank'];
const MAX_PER_MINUTE = 30;

export async function POST(request) {
  try {
    const user = await getUserFromRequest(request);
    if (!user) return NextResponse.json({ ok: false }, { status: 401 });

    const body = await request.json().catch(() => ({}));
    if (!BROWSER_EVENTS.includes(body.event)) return NextResponse.json({ ok: false }, { status: 400 });

    const db = getSupabaseAdmin();
    const { count, error: countError } = await db
      .from('payment_events')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .gt('created_at', new Date(Date.now() - 60_000).toISOString());
    if (countError) throw countError;
    if (count >= MAX_PER_MINUTE) return NextResponse.json({ ok: false }, { status: 429 });

    const { data: teacher } = await db
      .from('teachers')
      .select('id, is_test')
      .eq('user_id', user.id)
      .limit(1)
      .maybeSingle();

    // Attach the order only when it is this user's own.
    let order = null;
    if (typeof body.orderId === 'string') {
      ({ data: order } = await db
        .from('orders')
        .select('id, product, method, amount')
        .eq('order_id', body.orderId)
        .eq('user_id', user.id)
        .maybeSingle());
    }

    const { error } = await db.from('payment_events').insert({
      event: body.event,
      user_id: user.id,
      teacher_id: teacher?.id ?? null,
      is_test: Boolean(teacher?.is_test),
      order_ref: order?.id ?? null,
      product: order?.product ?? (PRODUCTS.includes(body.product) ? body.product : null),
      method: order?.method ?? (METHODS.includes(body.method) ? body.method : null),
      amount: order?.amount ?? null,
      reason: typeof body.reason === 'string' ? body.reason.slice(0, 300) : null,
    });
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('payment-events:', err);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
