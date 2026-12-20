// app/api/admin/chat-reminders/route.js
//
// Admin-only. One-time reminder email to teachers who have unread chat
// messages (rules in lib/chatReminderRules.js).
//   POST { mode: 'preview' } -> { ok, recipients, skipped }
//   POST { mode: 'send' }    -> { ok, results, skipped }
// `send` recomputes the recipient list on the server; the browser never
// supplies one. No send log is stored, so running `send` twice emails the
// same teachers twice.
import { NextResponse } from 'next/server';
import { getAdminFromRequest } from '@/lib/supabaseAdmin';
import { getChatReminderRecipients } from '@/lib/chatReminders';
import { sendTeacherEmail, SITE_URL } from '@/lib/email/teacherEmail';
import { buildChatReminderEmailHtml, chatReminderSubject } from '@/lib/email/chatReminderTemplate';

export const maxDuration = 60;

// Resend allows 2 requests per second.
const SEND_GAP_MS = 600;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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

    const results = [];
    for (let i = 0; i < recipients.length; i += 1) {
      if (i > 0) await sleep(SEND_GAP_MS);
      const recipient = recipients[i];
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
      // Logged per send so a timed-out run can still be reconciled.
      console.log(`chat-reminders: ${ok ? 'sent' : 'failed'} ${recipient.userId}`);
      results.push({ userId: recipient.userId, name: recipient.name, ok });
    }

    // `recipients` is returned too: it is the list actually used, which can
    // differ from an earlier preview.
    return NextResponse.json({ ok: true, results, recipients, skipped });
  } catch (err) {
    console.error('chat-reminders: unhandled error', err);
    return NextResponse.json({ ok: false, error: 'unhandled_error' }, { status: 500 });
  }
}
