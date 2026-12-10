// lib/chatReminderRules.js
// Pure rules for the one-time "unread chat messages" reminder (no Supabase,
// no env), so they can be checked on their own. Data loading is in
// lib/chatReminders.js.

export const LOOKBACK_DAYS = 14;
export const QUIET_HOURS = 24;
// A reminded teacher is not reminded again for at least this long, and only
// once a newer unread message has arrived since the last reminder.
export const REMINDER_COOLDOWN_HOURS = 24;

const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
// Reserved placeholder domains: mail to these can never arrive.
const PLACEHOLDER_DOMAINS = new Set(['example.com', 'example.org', 'example.net']);

export function isUsableEmail(email) {
  const value = String(email || '').trim().toLowerCase();
  if (!EMAIL_PATTERN.test(value)) return false;
  return !PLACEHOLDER_DOMAINS.has(value.split('@')[1]);
}

// messages: { conversation_id, recipient_id, created_at, read_at } received in
//   the lookback window (read or unread).
// teachers: { id, name, user_id, status, is_test }
// users:    { id, email, chat_email_notifications }
// reminders: { user_id, status, created_at } rows from chat_reminder_log
//
// Returns { recipients, skipped }. A user is considered only if they have at
// least one unread message. Recipients are approved, non-test teachers who
// have not opted out, have a usable login email, received no message at all
// in the last QUIET_HOURS, and are due a reminder: never reminded, or last
// reminded at least REMINDER_COOLDOWN_HOURS ago AND holding an unread message
// that arrived after that reminder. `skipped` lists the rest with a reason:
// 'test' | 'not_approved' | 'reminder_cooldown' | 'already_reminded' |
// 'recent_message' | 'opted_out' | 'no_email'.
// Every entry carries `lastReminderAt` (latest 'sent' or 'claimed' log row,
// any age, or null) and `lastReminderStatus` ('sent' | 'claimed' | null). A
// 'claimed' row is a send that never recorded its result; it counts as a
// reminder (better to miss a teacher than to email twice) and is shown as
// unfinished. 'failed' rows are ignored.
// Unread messages sent to students (no teacher row) are ignored.
export function pickReminderRecipients({ messages, teachers, users, reminders = [], now = new Date() }) {
  const quietCutoff = now.getTime() - QUIET_HOURS * 3600 * 1000;
  const cooldownCutoff = now.getTime() - REMINDER_COOLDOWN_HOURS * 3600 * 1000;

  // Per user: the latest 'sent' or 'claimed' log row. 'failed' is ignored.
  const reminderByUser = new Map();
  for (const reminder of reminders) {
    if (reminder.status !== 'sent' && reminder.status !== 'claimed') continue;
    const userId = String(reminder.user_id);
    const at = Date.parse(reminder.created_at);
    const info = reminderByUser.get(userId);
    if (!info || at > info.at) reminderByUser.set(userId, { at, status: reminder.status });
  }

  const byRecipient = new Map();
  for (const message of messages) {
    const userId = String(message.recipient_id);
    let group = byRecipient.get(userId);
    if (!group) {
      group = { unread: 0, lastReceivedAt: 0, latestUnreadAt: 0, latestUnreadConversationId: null };
      byRecipient.set(userId, group);
    }
    const createdAt = Date.parse(message.created_at);
    if (createdAt > group.lastReceivedAt) group.lastReceivedAt = createdAt;
    if (!message.read_at) {
      group.unread += 1;
      if (createdAt > group.latestUnreadAt) {
        group.latestUnreadAt = createdAt;
        group.latestUnreadConversationId = message.conversation_id;
      }
    }
  }

  const teachersByUser = new Map();
  for (const teacher of teachers) {
    const key = String(teacher.user_id);
    if (!teachersByUser.has(key)) teachersByUser.set(key, []);
    teachersByUser.get(key).push(teacher);
  }
  const usersById = new Map(users.map((user) => [String(user.id), user]));

  const recipients = [];
  const skipped = [];

  for (const [userId, group] of byRecipient) {
    if (group.unread === 0) continue;
    const rows = teachersByUser.get(userId);
    if (!rows || rows.length === 0) continue;

    const teacher = rows.find((row) => row.status === 'approved' && !row.is_test) || rows[0];
    const user = usersById.get(userId);
    const reminderInfo = reminderByUser.get(userId);
    const entry = {
      userId,
      teacherId: teacher.id,
      name: teacher.name || '선생님',
      email: user?.email ? String(user.email).trim() : '',
      unreadCount: group.unread,
      latestUnreadAt: new Date(group.latestUnreadAt).toISOString(),
      conversationId: group.latestUnreadConversationId,
      lastReminderAt: reminderInfo ? new Date(reminderInfo.at).toISOString() : null,
      lastReminderStatus: reminderInfo ? reminderInfo.status : null,
    };

    let reason = null;
    if (teacher.is_test) reason = 'test';
    else if (teacher.status !== 'approved') reason = 'not_approved';
    else if (reminderInfo && reminderInfo.at > cooldownCutoff) reason = 'reminder_cooldown';
    else if (reminderInfo && group.latestUnreadAt <= reminderInfo.at) reason = 'already_reminded';
    else if (group.lastReceivedAt > quietCutoff) reason = 'recent_message';
    else if (user?.chat_email_notifications === false) reason = 'opted_out';
    else if (!isUsableEmail(entry.email)) reason = 'no_email';

    if (reason) skipped.push({ ...entry, reason });
    else recipients.push(entry);
  }

  recipients.sort((a, b) => a.latestUnreadAt.localeCompare(b.latestUnreadAt));
  return { recipients, skipped };
}
