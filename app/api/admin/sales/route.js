// Everything /admin/sales shows. Admins only.
//   GET ?days=30|90|0&test=1
import { NextResponse } from 'next/server';
import { getAdminFromRequest, getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { fetchAll, revealTimes, revealsSince } from '@/lib/adminSales';
import { salesStats, dropOffStats } from '@/lib/salesStats';
import { refundCheck } from '@/lib/refundRules';

export async function GET(request) {
  try {
    const admin = await getAdminFromRequest(request);
    if (!admin) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const days = Number(searchParams.get('days')) || 0;
    const includeTest = searchParams.get('test') === '1';
    const db = getSupabaseAdmin();

    const orders = await fetchAll(() =>
      db.from('orders').select('*').order('created_at', { ascending: false }).order('id')
    );
    const events = await fetchAll(() => {
      let query = db
        .from('payment_events')
        .select('event, order_ref, user_id, teacher_id, reason, is_test, created_at')
        .order('id');
      if (days) query = query.gte('created_at', new Date(Date.now() - days * 86_400_000).toISOString());
      return query;
    });
    const times = await revealTimes(db, orders);

    return NextResponse.json({
      sales: salesStats(orders, { includeTest }),
      dropOff: dropOffStats(orders, events, { days, includeTest }),
      orders: orders
        .filter((o) => includeTest || !o.is_test)
        .map((o) => ({
          orderId: o.order_id,
          orderRef: o.id,
          product: o.product,
          method: o.method,
          status: o.status,
          amount: o.amount,
          refundedAmount: o.refunded_amount,
          buyerName: o.buyer_name,
          teacherId: o.teacher_id,
          subjects: o.subjects,
          months: o.months,
          isTest: o.is_test,
          createdAt: o.created_at,
          paidAt: o.paid_at,
          refundedAt: o.refunded_at,
          receiptUrl: o.receipt_url,
          refund:
            o.status === 'paid'
              ? refundCheck({ product: o.product, paidAt: o.paid_at, revealsSincePaid: revealsSince(times, o) })
              : null,
        })),
    });
  } catch (err) {
    console.error('admin sales:', err);
    return NextResponse.json({ error: 'server_error' }, { status: 500 });
  }
}
