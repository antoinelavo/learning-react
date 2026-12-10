'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { authFetch } from '@/lib/authFetch';
import { Badge, Button, Notice } from '@/components/ui';

const SKIP_REASONS = {
  already_reminded: '이미 발송됨 (새 메시지 없음)',
  reminder_cooldown: '발송 후 24시간 이내',
  recent_message: '최근 24시간 내 메시지',
  opted_out: '알림 끔',
  no_email: '이메일 없음',
  test: '테스트 계정',
  not_approved: '승인 안 됨',
};

const RESULT_BADGES = {
  sent: { color: 'green', label: '발송됨' },
  failed: { color: 'red', label: '실패' },
  already_reminded: { color: 'gray', label: '이미 발송됨' },
  log_error: { color: 'red', label: '기록 오류 (발송 안 함)' },
};

const HISTORY_BADGES = {
  sent: { color: 'green', label: '발송됨' },
  failed: { color: 'red', label: '실패' },
  claimed: { color: 'yellow', label: '기록 미완료' },
};

function formatTime(iso) {
  return new Date(iso).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' });
}

function describeError(err, fallback) {
  if (err.message === 'reminder_log_unavailable') {
    return '발송 기록을 확인할 수 없어 중단했습니다. supabase/migrations/20261210_chat_reminder_log.sql 을 먼저 실행했는지 확인하세요.';
  }
  return `${fallback} (${err.message})`;
}

async function callApi(mode) {
  const res = await authFetch('/api/admin/chat-reminders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mode }),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.ok) throw new Error(json?.error || `http_${res.status}`);
  return json;
}

export default function AdminChatRemindersPage() {
  const { role, loading } = useAuth();
  const router = useRouter();
  const [preview, setPreview] = useState(null);
  const [history, setHistory] = useState([]); // null = could not be loaded
  const [results, setResults] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!loading && role !== 'admin') {
      alert('Access denied: Admins only.');
      router.push('/');
    }
  }, [loading, role, router]);

  const loadPreview = useCallback(async () => {
    setBusy(true);
    setError('');
    try {
      const json = await callApi('preview');
      setPreview({ recipients: json.recipients, skipped: json.skipped });
      setHistory(json.history);
    } catch (err) {
      setError(describeError(err, '미리보기를 불러오지 못했습니다.'));
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (role === 'admin') loadPreview();
  }, [role, loadPreview]);

  async function handleSend() {
    const count = preview?.recipients.length ?? 0;
    if (!count || results) return;
    if (!window.confirm(`${count}명에게 이메일을 보낼까요?`)) return;
    setBusy(true);
    setError('');
    try {
      const json = await callApi('send');
      // Show the list the server actually used, which can differ from the preview.
      setPreview({ recipients: json.recipients, skipped: json.skipped });
      setHistory(json.history);
      setResults(json.results);
    } catch (err) {
      // The server may have sent some emails before failing, so do not
      // offer a retry from this page session.
      setResults([]);
      setError(describeError(err, '발송 중 오류가 발생했습니다. 일부 메일은 이미 발송되었을 수 있습니다.'));
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <div className="text-center mt-20">Loading...</div>;
  if (role !== 'admin') return null;

  const recipients = preview?.recipients ?? [];
  const skipped = preview?.skipped ?? [];
  const sentCount = results ? results.filter((r) => r.status === 'sent').length : 0;
  const alreadyCount = results ? results.filter((r) => r.status === 'already_reminded').length : 0;

  return (
    <div className="max-w-screen-lg mx-auto pt-12 px-4 mb-20">
      <div className="mb-6 flex items-center justify-between gap-3">
        <h1 className="text-xl font-bold">채팅 알림 발송</h1>
        <Button href="/admin" variant="tinted" size="sm">어드민 홈</Button>
      </div>

      <Notice color="yellow" className="mb-4">
        최근 14일 안에 읽지 않은 채팅 메시지가 있고, 최근 24시간 안에 새 메시지를 받지 않은 승인된
        선생님에게 이메일을 보냅니다. 이미 알림을 받은 선생님은 그 이후 새 메시지가 도착하고 24시간이 지난
        경우에만 다시 발송됩니다. 보낼 때마다 아래 발송 기록에 저장됩니다.
      </Notice>

      {error && <Notice color="red" compact className="mb-4">{error}</Notice>}

      {!preview && busy && <p className="text-sm text-gray-500">불러오는 중...</p>}
      {!preview && !busy && error && (
        <Button variant="secondary" size="sm" onClick={loadPreview}>다시 시도</Button>
      )}

      {preview && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <h2 className="font-semibold">발송 대상 {recipients.length}명</h2>
            <Button
              onClick={handleSend}
              disabled={busy || recipients.length === 0 || results !== null}
            >
              {results ? '발송 완료' : busy ? '처리 중...' : `보내기 (${recipients.length}명)`}
            </Button>
          </div>

          {recipients.length === 0 ? (
            <p className="text-sm text-gray-500 mb-6">발송 대상이 없습니다.</p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-gray-200 mb-6">
              <table className="min-w-full text-sm">
                <thead className="bg-gray-50 text-left text-gray-600">
                  <tr>
                    <th className="px-3 py-2 font-medium">선생님</th>
                    <th className="px-3 py-2 font-medium">이메일</th>
                    <th className="px-3 py-2 font-medium">읽지 않음</th>
                    <th className="px-3 py-2 font-medium">마지막 메시지</th>
                    <th className="px-3 py-2 font-medium">이전 발송</th>
                    {results && <th className="px-3 py-2 font-medium">결과</th>}
                  </tr>
                </thead>
                <tbody>
                  {recipients.map((recipient) => {
                    const result = results?.find((r) => r.userId === recipient.userId);
                    return (
                      <tr key={recipient.userId} className="border-t border-gray-100">
                        <td className="px-3 py-2">
                          {recipient.name}
                          {recipient.lastReminderAt && <Badge color="purple" className="ml-2">재알림</Badge>}
                        </td>
                        <td className="px-3 py-2 text-gray-600">{recipient.email}</td>
                        <td className="px-3 py-2">{recipient.unreadCount}개</td>
                        <td className="px-3 py-2 text-gray-600">{formatTime(recipient.latestUnreadAt)}</td>
                        <td className="px-3 py-2 text-gray-600">
                          {recipient.lastReminderAt ? formatTime(recipient.lastReminderAt) : '없음'}
                          {recipient.lastReminderStatus === 'claimed' && (
                            <span className="text-yellow-700"> (기록 미완료)</span>
                          )}
                        </td>
                        {results && (
                          <td className="px-3 py-2">
                            {result ? (
                              <Badge color={RESULT_BADGES[result.status]?.color || 'gray'}>
                                {RESULT_BADGES[result.status]?.label || result.status}
                              </Badge>
                            ) : (
                              <Badge color="gray">알 수 없음</Badge>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {results && results.length > 0 && (
            <Notice color={sentCount === results.length ? 'green' : 'yellow'} compact className="mb-6">
              {results.length}명 중 {sentCount}명에게 발송했습니다.
              {alreadyCount > 0 && ` 이미 발송된 ${alreadyCount}명은 건너뛰었습니다.`}
            </Notice>
          )}

          {skipped.length > 0 && (
            <>
              <h2 className="font-semibold mb-3">제외된 선생님 {skipped.length}명</h2>
              <ul className="space-y-2 text-sm">
                {skipped.map((entry) => (
                  <li
                    key={entry.userId}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gray-200 px-3 py-2"
                  >
                    <span>
                      {entry.name}
                      <span className="text-gray-500"> · 읽지 않음 {entry.unreadCount}개</span>
                      {entry.lastReminderAt && (
                        <span className="text-gray-500">
                          {' '}· 발송 {formatTime(entry.lastReminderAt)}
                          {entry.lastReminderStatus === 'claimed' && ' (기록 미완료)'}
                        </span>
                      )}
                    </span>
                    <Badge color="gray">{SKIP_REASONS[entry.reason] || entry.reason}</Badge>
                  </li>
                ))}
              </ul>
            </>
          )}

          <h2 className="font-semibold mt-8 mb-3">최근 발송 기록</h2>
          {history === null ? (
            <p className="text-sm text-gray-500">발송 기록을 불러오지 못했습니다.</p>
          ) : history.length === 0 ? (
            <p className="text-sm text-gray-500">발송 기록이 없습니다.</p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-gray-200">
              <table className="min-w-full text-sm">
                <thead className="bg-gray-50 text-left text-gray-600">
                  <tr>
                    <th className="px-3 py-2 font-medium">선생님</th>
                    <th className="px-3 py-2 font-medium">발송 시각</th>
                    <th className="px-3 py-2 font-medium">읽지 않음</th>
                    <th className="px-3 py-2 font-medium">상태</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((row) => (
                    <tr key={row.id} className="border-t border-gray-100">
                      <td className="px-3 py-2">{row.name}</td>
                      <td className="px-3 py-2 text-gray-600">{formatTime(row.createdAt)}</td>
                      <td className="px-3 py-2">{row.unreadCount}개</td>
                      <td className="px-3 py-2">
                        <Badge color={HISTORY_BADGES[row.status]?.color || 'gray'}>
                          {HISTORY_BADGES[row.status]?.label || row.status}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
