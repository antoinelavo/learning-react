// app/api/admin/chat-reminders/route.js
//
// Admin-only. Reminder email to teachers who have unread chat messages
// (rules in lib/chatReminderRules.js).
//   POST { mode: 'preview' } -> { ok, recipients, skipped }
//   POST { mode: 'send' }    -> { ok, results, recipients, skipped }
// `send` recomputes the recipient list on the server; the browser never
// supplies one. Every send is recorded in chat_reminder_log
// (supabase/migrations/20261210_chat_reminder_log.sql): a teacher is reserved
// with claim_chat_reminder() just before the email goes out, so a teacher
// reminded in the last REMINDER_BLOCK_DAYS is never emailed again, even if
// two sends run at once. Without the log table nothing is previewed or sent.
import { NextResponse } from 'next/server';
import { getAdminFromRequest, getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { getChatReminderRecipients, ReminderLogUnavailableError } from '@/lib/chatReminders';
import { REMINDER_BLOCK_DAYS } from '@/lib/chatReminderRules';
import { sendTeacherEmail, SITE_URL } from '@/lib/email/teacherEmail';
import { buildChatReminderEmailHtml, chatReminderSubject } from '@/lib/email/chatReminderTemplate';

export const maxDuration = 60;

// Resend allows 2 requests per second.
const SEND_GAP_MS = 600;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Returns { status: 'sent' | 'failed' | 'already_reminded' | 'log_error' }.
async function remindOne(db, recipient) {
  const { data: claimId, error: claimError } = await db.rpc('claim_chat_reminder', {
    p_user_id: recipient.userId,
    p_unread_count: recipient.unreadCount,
    p_window_days: REMINDER_BLOCK_DAYS,
  });
  if (claimError) {
    // Without a claim nothing is sent: better to miss one teacher than to risk a duplicate.
    console.error('chat-reminders: claim failed', recipient.userId, claimError);
    return { status: 'log_error' };
  }
  if (claimId === null || claimId === undefined) return { status: 'already_reminded' };

  let ok = false;
  try {
    const result = await sendTeacherEmail({
      to: recipient.email,
      subject: chatReminderSubject(recipient.unreadCount),
      html: buildChatReminderEmailHtml({
        teacherName: recipient.name,
        unreadCount: recipient.unreadCount,
        chatUrl: `${SITE_URL}/?chat=${encodeURIComponent(recipient.conversationId)}`,
      }),
    });
    ok = result.ok;
  } catch (err) {
    // One teacher's failure must not stop the rest.
    console.error('chat-reminders: send threw', recipient.userId, err);
  }

  const { error: updateError } = await db
    .from('chat_reminder_log')
    .update({ status: ok ? 'sent' : 'failed' })
    .eq('id', claimId);
  // If this update fails the row stays 'claimed', which still blocks a repeat.
  if (updateError) console.error('chat-reminders: log update failed', claimId, updateError);

  return { status: ok ? 'sent' : 'failed' };
}

export async function POST(request) {
  try {
    const admin = await getAdminFromRequest(request);
    if (!admin) {
      return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 });
    }

    const { mode } = await request.json().catch(() => ({}));
    if (mode !== 'preview' && mode !== 'send') {
      return NextResponse.json({ ok: false, error: 'invalid_mode' }, { status: 400 });
    }

    const { recipients, skipped } = await getChatReminderRecipients();
    if (mode === 'preview') {
      return NextResponse.json({ ok: true, recipients, skipped });
    }

    const db = getSupabaseAdmin();
    const results = [];
    let sentAny = false;
    for (const recipient of recipients) {
      if (sentAny) await sleep(SEND_GAP_MS);
      const { status } = await remindOne(db, recipient);
      if (status === 'sent' || status === 'failed') sentAny = true;
      // Logged per send so a timed-out run can still be reconciled.
      console.log(`chat-reminders: ${status} ${recipient.userId}`);
      results.push({ userId: recipient.userId, name: recipient.name, status });
    }

    // `recipients` is returned too: it is the list actually used, which can
    // differ from an earlier preview.
    return NextResponse.json({ ok: true, results, recipients, skipped });
  } catch (err) {
    if (err instanceof ReminderLogUnavailableError) {
      console.error('chat-reminders: reminder log unavailable', err.cause);
      return NextResponse.json({ ok: false, error: 'reminder_log_unavailable' }, { status: 503 });
    }
    console.error('chat-reminders: unhandled error', err);
    return NextResponse.json({ ok: false, error: 'unhandled_error' }, { status: 500 });
  }
}
