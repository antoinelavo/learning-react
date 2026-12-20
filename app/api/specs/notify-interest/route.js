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

const NUDGE_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000;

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

    // Throttle: one nudge per teacher per 7 days, across all their records.
    const { data: teacherRecords } = await db
      .from('spec_records')
      .select('id, nudged_at')
      .eq('teacher_id', record.teacher_id);
    const ids = (teacherRecords || []).map(r => r.id);
    const recent = (teacherRecords || []).some(
      r => r.nudged_at && Date.now() - new Date(r.nudged_at).getTime() < NUDGE_INTERVAL_MS
    );
    if (recent) {
      return NextResponse.json({ ok: true, sent: false, reason: 'throttled' });
    }

    const recipient = await getTeacherRecipient(record.teacher_id, 'id, name, user_id');
    if (recipient.error) {
      return NextResponse.json({ ok: false, error: recipient.error });
    }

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

    if (result.ok) {
      await db.from('spec_records').update({ nudged_at: new Date().toISOString() }).eq('id', record.id);
    }
    return NextResponse.json({ ...result, sent: result.ok });
  } catch (err) {
    console.error('specs notify-interest: unhandled error', err);
    return NextResponse.json({ ok: false, error: 'unhandled_error' });
  }
}
