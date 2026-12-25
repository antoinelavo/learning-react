// Every 플러스 and premium purchase starts here. The server decides who is
// buying, what it costs and which payment methods are open; the browser only
// says what it wants.
//
// GET  ?teacherId=  -> { methods, buyerPhone }
// POST { teacherId, product, method, subjects?, months? } -> order details
import { randomUUID } from 'crypto';
import { NextResponse, after } from 'next/server';
import { getSupabaseAdmin, getUserFromRequest } from '@/lib/supabaseAdmin';
import { enabledMethods, fixedBuyerPhone, PG_METHODS } from '@/lib/paymentSettings';
import { sendDepositRequestEmail } from '@/lib/email/depositRequestEmail';
import {
  PLUS_PRICE,
  PREMIUM_MAX_MONTHS,
  PREMIUM_SPOTS_PER_SUBJECT,
  MAX_SINGLE_PAYMENT,
  premiumPrice,
} from '@/lib/prices';

const fail = (error, status = 400, extra) => NextResponse.json({ error, ...extra }, { status });

// The teacher row the signed-in user owns, or an error response.
async function findOwnTeacher(request, teacherId) {
  const user = await getUserFromRequest(request);
  if (!user) return { response: fail('unauthorized', 401) };
  if (!Number.isInteger(teacherId)) return { response: fail('invalid_request') };

  const { data: teacher, error } = await getSupabaseAdmin()
    .from('teachers')
    .select('id, name, user_id, status, tier, subjects, is_test')
    .eq('id', teacherId)
    .eq('user_id', user.id)
    .maybeSingle();
  if (error) {
    console.error('orders: teacher lookup failed', error);
    return { response: fail('server_error', 500) };
  }
  if (!teacher) return { response: fail('not_your_profile', 403) };
  return { user, teacher };
}

// Subjects that already have 5 other teachers on premium.
async function fullSubjects(db, teacherId, subjects) {
  const { data, error } = await db
    .from('teacher_premium')
    .select('teacher_id, subject')
    .gt('end_date', new Date().toISOString().slice(0, 10))
    .neq('teacher_id', teacherId);
  if (error) throw error;

  const holders = [...new Set(data.map((row) => row.teacher_id))];
  const { data: testers, error: testError } = holders.length
    ? await db.from('teachers').select('id').in('id', holders).eq('is_test', true)
    : { data: [] };
  if (testError) throw testError;
  const testIds = new Set(testers.map((t) => t.id));

  return subjects.filter((subject) => {
    const taken = new Set(
      data.filter((row) => !testIds.has(row.teacher_id) && row.subject?.includes(subject)).map((row) => row.teacher_id)
    );
    return taken.size >= PREMIUM_SPOTS_PER_SUBJECT;
  });
}

export async function GET(request) {
  try {
    const teacherId = Number(new URL(request.url).searchParams.get('teacherId'));
    const own = await findOwnTeacher(request, teacherId);
    if (own.response) return own.response;
    return NextResponse.json({
      methods: enabledMethods({ isTestTeacher: own.teacher.is_test }),
      buyerPhone: fixedBuyerPhone(),
    });
  } catch (err) {
    console.error('orders GET:', err);
    return fail('server_error', 500);
  }
}

export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const own = await findOwnTeacher(request, body.teacherId);
    if (own.response) return own.response;
    const { user, teacher } = own;
    const { product, method } = body;

    if (!enabledMethods({ isTestTeacher: teacher.is_test }).includes(method)) return fail('method_unavailable');
    if (teacher.status !== 'approved') return fail('not_approved', 403);

    const db = getSupabaseAdmin();
    let amount;
    let subjects = null;
    let months = null;
    let orderName;

    if (product === 'plus') {
      if (teacher.tier === 'premium') return fail('already_plus', 409);
      amount = PLUS_PRICE;
      orderName = 'IB Master 플러스 회원 전환';
    } else if (product === 'premium') {
      months = body.months;
      subjects = Array.isArray(body.subjects) ? [...new Set(body.subjects)].sort() : [];
      const ownSubjects = teacher.subjects || [];
      if (!subjects.length || !subjects.every((s) => ownSubjects.includes(s))) return fail('invalid_subjects');
      if (!Number.isInteger(months) || months < 1 || months > PREMIUM_MAX_MONTHS) return fail('invalid_months');
      amount = premiumPrice(subjects.length, months);
      if (amount > MAX_SINGLE_PAYMENT) return fail('amount_too_large');
      const full = await fullSubjects(db, teacher.id, subjects);
      if (full.length) return fail('spots_unavailable', 409, { subjects: full });
      orderName = `프리미엄 프로필 ${subjects.join(', ')} (${months}개월)`;
    } else {
      return fail('invalid_request');
    }

    const respond = (orderId) =>
      NextResponse.json({
        orderId,
        orderName,
        amount,
        method,
        customerName: teacher.name,
        ...(PG_METHODS.includes(method)
          ? { storeId: process.env.PORTONE_STORE_ID, channelKey: process.env.PORTONE_CHANNEL_KEY }
          : {}),
      });

    // One open deposit request per identical purchase: clicking again only
    // shows the account number again.
    if (method === 'manual_bank') {
      let query = db
        .from('orders')
        .select('order_id, subjects')
        .eq('teacher_id', teacher.id)
        .eq('product', product)
        .eq('method', method)
        .eq('status', 'pending')
        .eq('amount', amount)
        .eq('source', 'site');
      if (months) query = query.eq('months', months);
      const { data: open, error: openError } = await query;
      if (openError) throw openError;
      const same = open.find((o) => JSON.stringify(o.subjects) === JSON.stringify(subjects));
      if (same) return respond(same.order_id);
    }

    // KG Inicis order ids are at most 40 characters.
    const orderId = `ib${randomUUID().replace(/-/g, '')}`;
    const { error } = await db.from('orders').insert({
      order_id: orderId,
      product,
      method,
      amount,
      user_id: user.id,
      teacher_id: teacher.id,
      buyer_name: teacher.name,
      subjects,
      months,
      is_test: Boolean(teacher.is_test),
    });
    if (error) {
      console.error('orders: insert failed', error);
      return fail('server_error', 500);
    }
    // Only for a new request (a repeated click returned above), and after the
    // response so the buyer doesn't wait for the mail.
    if (method === 'manual_bank') {
      after(() =>
        sendDepositRequestEmail({
          buyerName: teacher.name,
          product,
          subjects,
          months,
          amount,
          isTest: teacher.is_test,
        })
      );
    }
    return respond(orderId);
  } catch (err) {
    console.error('orders POST:', err);
    return fail('server_error', 500);
  }
}
