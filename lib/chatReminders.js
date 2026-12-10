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

function logReadError(error) {
  return MISSING_TABLE_CODES.has(error.code) ? new ReminderLogUnavailableError(error) : error;
}

const HISTORY_LIMIT = 20;

const PAGE_SIZE = 1000; // PostgREST returns at most 1000 rows per request
const IN_CHUNK = 100; // keeps .in() filters well under URL length limits

function chunk(list, size) {
  const chunks = [];
  for (let i = 0; i < list.length; i += size) chunks.push(list.slice(i, i + size));
  return chunks;
}

// Latest-first 'sent' / 'claimed' log rows for these teachers, all pages: the
// log grows with every reminder, so a single request could hit the row cap and
// drop the newest rows.
async function fetchReminderLog(db, userIds) {
  const rows = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await db
      .from('chat_reminder_log')
      .select('user_id, status, created_at')
      .in('user_id', userIds)
      .in('status', ['sent', 'claimed'])
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw logReadError(error);
    rows.push(...data);
    if (data.length < PAGE_SIZE) return rows;
  }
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
    const [teacherResult, userResult, reminderRows] = await Promise.all([
      db.from('teachers').select('id, name, user_id, status, is_test').in('user_id', ids),
      db.from('users').select('id, email, chat_email_notifications').in('id', ids),
      fetchReminderLog(db, ids),
    ]);
    if (teacherResult.error) throw teacherResult.error;
    if (userResult.error) throw userResult.error;
    teachers.push(...teacherResult.data);
    users.push(...userResult.data);
    reminders.push(...reminderRows);
  }

  return pickReminderRecipients({ messages, teachers, users, reminders, now });
}

// The most recent log rows (any status, any teacher), newest first, with the
// teacher's name. Returns [{ id, userId, name, status, unreadCount, createdAt }].
export async function getReminderHistory(limit = HISTORY_LIMIT) {
  const db = getSupabaseAdmin();
  const { data: rows, error } = await db
    .from('chat_reminder_log')
    .select('id, user_id, status, unread_count, created_at')
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(limit);
  if (error) throw logReadError(error);
  if (rows.length === 0) return [];

  const userIds = [...new Set(rows.map((row) => String(row.user_id)))];
  const { data: teachers, error: teacherError } = await db
    .from('teachers')
    .select('name, user_id, status')
    .in('user_id', userIds);
  if (teacherError) throw teacherError;

  const nameByUser = new Map();
  for (const teacher of teachers) {
    const key = String(teacher.user_id);
    // Prefer the approved profile if an account has several teacher rows.
    if (!nameByUser.has(key) || teacher.status === 'approved') nameByUser.set(key, teacher.name);
  }

  return rows.map((row) => ({
    id: row.id,
    userId: String(row.user_id),
    name: nameByUser.get(String(row.user_id)) || '선생님',
    status: row.status,
    unreadCount: row.unread_count,
    createdAt: row.created_at,
  }));
}
