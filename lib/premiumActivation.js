// lib/premiumActivation.js
// Shared, idempotent business logic for activating a teacher's premium
// listing after a payment is confirmed. Called from both the PortOne
// return route and the webhook handler, so a payment can only ever
// activate premium once no matter which path confirms it first.
import { supabase } from '@/lib/supabase';

const SPOTS_PER_SUBJECT = 5;

export async function checkPremiumSpotAvailability(subjects, db = supabase) {
  try {
    // Get all currently active premium subscriptions
    const { data: activePremium, error } = await db
      .from('teacher_premium')
      .select('subject')
      .gt('end_date', new Date().toISOString()); // Only active subscriptions

    if (error) {
      throw error;
    }

    // Count how many teachers have premium for each subject
    const subjectCounts = {};
    subjects.forEach((subject) => {
      subjectCounts[subject] = 0;
    });

    activePremium.forEach((record) => {
      record.subject.forEach((subject) => {
        if (subjects.includes(subject)) {
          subjectCounts[subject] = (subjectCounts[subject] || 0) + 1;
        }
      });
    });

    const availability = {};
    subjects.forEach((subject) => {
      const used = subjectCounts[subject] || 0;
      availability[subject] = {
        used,
        remaining: Math.max(0, SPOTS_PER_SUBJECT - used),
        isFull: used >= SPOTS_PER_SUBJECT,
        total: SPOTS_PER_SUBJECT,
      };
    });

    return {
      success: true,
      availability,
      allAvailable: subjects.every((subject) => !availability[subject].isFull),
    };
  } catch (error) {
    return {
      success: false,
      error: error.message,
      availability: {},
      allAvailable: false,
    };
  }
}

// Verifies premium spots are still available and records the purchase.
// Idempotent: safe to call more than once for the same paymentId (the
// returnUrl handler and the webhook can both race to call this).
export async function activatePremium({
  paymentId,
  teacherId,
  teacherName,
  subjects,
  durationMonths,
  expectedAmount,
  // Optional: the originating payment_request.id. When given, that row is
  // stamped admin_confirmed=true once activation succeeds (or turns out to
  // already have succeeded) — used by the PortOne settle helper (order.id)
  // and by the admin payments page for manually-confirmed bank transfers.
  paymentRequestId,
  // Supabase client to use. Server routes pass the service-role client;
  // the admin payments page uses the default (admin session + RLS).
  db = supabase,
}) {
  async function markRequestConfirmed() {
    if (!paymentRequestId) return;
    await db
      .from('payment_request')
      .update({ admin_confirmed: true, confirmed_at: new Date().toISOString() })
      .eq('id', paymentRequestId);
  }

  // Already processed? (covers webhook firing after/alongside the return route)
  const { data: existing } = await db
    .from('successful_payments')
    .select('payment_id')
    .eq('payment_id', paymentId)
    .maybeSingle();
  if (existing) {
    await markRequestConfirmed();
    return { ok: true, alreadyProcessed: true };
  }

  const availabilityCheck = await checkPremiumSpotAvailability(subjects, db);
  if (!availabilityCheck.success) {
    return { ok: false, status: 500, error: 'availability_check_failed' };
  }

  const unavailableSubjects = subjects.filter(
    (subject) => availabilityCheck.availability[subject]?.isFull
  );
  if (unavailableSubjects.length > 0) {
    return { ok: false, status: 409, error: 'spots_unavailable', unavailableSubjects };
  }

  const { error: paymentError } = await db.from('successful_payments').insert([
    {
      payment_id: paymentId,
      teacher_id: teacherId,
      teacher_name: teacherName,
      amount: expectedAmount,
      subjects,
      duration_months: durationMonths,
      payment_date: new Date().toISOString(),
      payment_request_id: paymentRequestId ?? null,
    },
  ]);

  if (paymentError) {
    // Unique-violation: a concurrent caller (return route vs. webhook) already
    // recorded this payment first — treat it as a successful no-op.
    if (paymentError.code === '23505') {
      await markRequestConfirmed();
      return { ok: true, alreadyProcessed: true };
    }
    return { ok: false, status: 500, error: 'record_payment_failed' };
  }

  const startDate = new Date();
  const endDate = new Date(startDate);
  endDate.setMonth(startDate.getMonth() + durationMonths);

  const { error: premiumError } = await db.from('teacher_premium').insert([
    {
      teacher_id: teacherId,
      start_date: startDate.toISOString(),
      end_date: endDate.toISOString(),
      subject: subjects,
      payment_request_id: paymentRequestId ?? null,
    },
  ]);

  if (premiumError) {
    return { ok: false, status: 500, error: 'activate_premium_failed' };
  }

  await markRequestConfirmed();
  return { ok: true, alreadyProcessed: false, startDate, endDate };
}

// Reverses a single confirmation: removes exactly the successful_payments
// and teacher_premium rows that activatePremium() created for this
// payment_request (matched via payment_request_id, so a teacher's other
// premium purchases are untouched), then resets the request to pending.
// Rows confirmed before payment_request_id existed have no linked rows to
// remove — this still resets admin_confirmed, but any premium grant from
// that earlier confirmation is left in place (nothing to identify it by).
export async function deactivatePayment({ paymentRequestId, db = supabase }) {
  if (!paymentRequestId) {
    return { ok: false, error: 'missing_payment_request_id' };
  }

  const { error: premiumError } = await db
    .from('teacher_premium')
    .delete()
    .eq('payment_request_id', paymentRequestId);
  if (premiumError) {
    return { ok: false, error: 'remove_premium_failed' };
  }

  const { error: paymentError } = await db
    .from('successful_payments')
    .delete()
    .eq('payment_request_id', paymentRequestId);
  if (paymentError) {
    return { ok: false, error: 'remove_payment_record_failed' };
  }

  const { error: requestError } = await db
    .from('payment_request')
    .update({ admin_confirmed: false, confirmed_at: null })
    .eq('id', paymentRequestId);
  if (requestError) {
    return { ok: false, error: 'reset_request_failed' };
  }

  return { ok: true };
}
