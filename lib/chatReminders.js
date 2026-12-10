// lib/chatReminders.js
// Server-only. Loads what the reminder rules need (lib/chatReminderRules.js)
// with the service-role client. Used by app/api/admin/chat-reminders.
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { LOOKBACK_DAYS, pickReminderRecipients } from '@/lib/chatReminderRules';

// Thrown when chat_reminder_log does not exist (the migration has not been
// run). Other read errors are rethrown as they are. Either way nothing may be
// sent without the log.
export class ReminderLogUnavailableError extends Error {
  constructor(cause) {
    super('reminder_log_unavailable');
    this.cause = cause;
  }
}

// Postgres "undefined_table" and PostgREST "table not in schema cache".
const MISSING_TABLE_CODES = new Set(['42P01', 'PGRST205']);

const PAGE_SIZE = 1000; // PostgREST returns at most 1000 rows per request
const IN_CHUNK = 100; // keeps .in() filters well under URL length limits

function chunk(list, size) {
  const chunks = [];
  for (let i = 0; i < list.length; i += size) chunks.push(list.slice(i, i + size));
  return chunks;
}

async function fetchRecentMessages(db, sinceIso) {
  const rows = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await db
      .from('messages')
      .select('id, conversation_id, recipient_id, created_at, read_at')
      .gte('created_at', sinceIso)
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < PAGE_SIZE) return rows;
  }
}

// Returns { recipients, skipped } (see pickReminderRecipients).
export async function getChatReminderRecipients(now = new Date()) {
  const db = getSupabaseAdmin();
  const since = new Date(now.getTime() - LOOKBACK_DAYS * 24 * 3600 * 1000).toISOString();
  const messages = await fetchRecentMessages(db, since);

  const unreadRecipientIds = [
    ...new Set(messages.filter((message) => !message.read_at).map((message) => String(message.recipient_id))),
  ];

  const teachers = [];
  const users = [];
  const reminders = [];
  for (const ids of chunk(unreadRecipientIds, IN_CHUNK)) {
    const [teacherResult, userResult, reminderResult] = await Promise.all([
      db.from('teachers').select('id, name, user_id, status, is_test').in('user_id', ids),
      db.from('users').select('id, email, chat_email_notifications').in('id', ids),
      db.from('chat_reminder_log').select('user_id, status, created_at').in('user_id', ids),
    ]);
    if (teacherResult.error) throw teacherResult.error;
    if (userResult.error) throw userResult.error;
    if (reminderResult.error) {
      throw MISSING_TABLE_CODES.has(reminderResult.error.code)
        ? new ReminderLogUnavailableError(reminderResult.error)
        : reminderResult.error;
    }
    teachers.push(...teacherResult.data);
    users.push(...userResult.data);
    reminders.push(...reminderResult.data);
  }

  return pickReminderRecipients({ messages, teachers, users, reminders, now });
}
