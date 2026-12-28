// Admin confirms a manual deposit: the order is marked paid and the product
// turned on in one step. The page then sends the usual upgrade email.
//   POST { orderId }
import { NextResponse } from 'next/server';
import { getAdminFromRequest, getSupabaseAdmin } from '@/lib/supabaseAdmin';

export async function POST(request) {
  try {
    const admin = await getAdminFromRequest(request);
    if (!admin) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

    const { orderId } = await request.json().catch(() => ({}));
    const db = getSupabaseAdmin();
    const { data: order, error } = await db
      .from('orders')
      .select('id, product, method, teacher_id')
      .eq('order_id', String(orderId || ''))
      .maybeSingle();
    if (error) throw error;
    if (!order) return NextResponse.json({ error: 'order_not_found' }, { status: 404 });
    if (order.method !== 'manual_bank') return NextResponse.json({ error: 'not_a_deposit' }, { status: 400 });

    const { data: result, error: rpcError } = await db.rpc('fulfil_order', { p_order_id: orderId, p_actor: admin.id });
    if (rpcError) throw rpcError;
    if (result !== 'fulfilled' && result !== 'already') {
      return NextResponse.json({ error: result }, { status: 409 });
    }
    return NextResponse.json({
      ok: true,
      alreadyDone: result === 'already',
      product: order.product,
      orderRef: order.id,
      teacherId: order.teacher_id,
    });
  } catch (err) {
    console.error('admin sales confirm:', err);
    return NextResponse.json({ error: 'server_error' }, { status: 500 });
  }
}
