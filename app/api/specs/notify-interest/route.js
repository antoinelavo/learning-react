// app/api/specs/notify-interest/route.js
//
// Called by /specs right after a logged-in user marks interest in a record.
// Emails the record's teacher a nudge to complete their profile, at most once
// per teacher per 7 days, and never reveals who clicked. Never blocks the
// click: every failure returns {ok:false}.
import { NextResponse } from 'next/server';
import { getSupabaseAdmin, getUserFromRequest } from '@/lib/supabaseAdmin';
import { getTeacherRecipient, sendTeacherEmail, SITE_URL } from '@/lib/email/teacherEmail';
import { buildSpecNudgeEmailHtml, SPEC_NUDGE_SUBJECT } from '@/lib/email/specNudgeTemplate';

export async function POST(request) {
  try {
    const user = await getUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 });
    }

    const { recordId } = await request.json();
    if (!recordId) {
      return NextResponse.json({ ok: false, error: 'missing_record_id' }, { status: 400 });
    }

    const db = getSupabaseAdmin();

    // The caller must really have marked interest in this record.
    const { data: interest } = await db
      .from('spec_record_interest')
      .select('record_id')
      .eq('user_id', user.id)
      .eq('record_id', recordId)
      .maybeSingle();
    if (!interest) {
      return NextResponse.json({ ok: false, error: 'no_interest' });
    }

    const { data: record } = await db
      .from('spec_records')
      .select('id, teacher_id, university, is_hidden')
      .eq('id', recordId)
      .maybeSingle();
    if (!record || record.is_hidden) {
      return NextResponse.json({ ok: false, error: 'record_not_found' });
    }

    const recipient = await getTeacherRecipient(record.teacher_id, 'id, name, user_id, status, is_test');
    if (recipient.error) {
      return NextResponse.json({ ok: false, error: recipient.error });
    }
    if (recipient.teacher.status !== 'approved' || recipient.teacher.is_test) {
      return NextResponse.json({ ok: false, error: 'teacher_not_public' });
    }

    // Throttle: claim the teacher's 7-day slot atomically before sending, so
    // concurrent clicks cannot all send. The claim is undone if the send fails.
    const { data: claimed, error: claimError } = await db.rpc('claim_spec_nudge', {
      p_teacher_id: record.teacher_id,
    });
    if (claimError) {
      console.error('specs notify-interest: claim failed', claimError);
      return NextResponse.json({ ok: false, error: 'claim_failed' });
    }
    if (!claimed) {
      return NextResponse.json({ ok: true, sent: false, reason: 'throttled' });
    }

    const { data: teacherRecords } = await db
      .from('spec_records')
      .select('id')
      .eq('teacher_id', record.teacher_id);
    const ids = (teacherRecords || []).map(r => r.id);

    const { data: interestRows } = await db
      .from('spec_record_interest')
      .select('user_id')
      .in('record_id', ids);
    const interestedCount = new Set((interestRows || []).map(r => r.user_id)).size;

    const result = await sendTeacherEmail({
      to: recipient.email,
      subject: SPEC_NUDGE_SUBJECT,
      html: buildSpecNudgeEmailHtml({
        teacherName: recipient.teacher.name,
        university: record.university,
        interestedCount,
        dashboardUrl: `${SITE_URL}/dashboard`,
      }),
    });

    if (!result.ok) {
      await db.from('spec_records').update({ nudged_at: null }).eq('teacher_id', record.teacher_id);
    }
    return NextResponse.json({ ...result, sent: result.ok });
  } catch (err) {
    console.error('specs notify-interest: unhandled error', err);
    return NextResponse.json({ ok: false, error: 'unhandled_error' });
  }
}
