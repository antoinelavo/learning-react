'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Notice, Select, Textarea } from '@/components/ui';
import BuyerContactFields, { useBuyerContact } from '@/components/BuyerContactFields';
import { useAuth } from '@/contexts/AuthContext';
import { useChat } from '@/contexts/ChatContext';
import { REPORT_REASONS } from '@/lib/marketplace';
import { apiJson, errorText, goToLogin, startCheckout } from '@/lib/marketplaceClient';

export default function ListingActions({ listing }) {
  const router = useRouter();
  const { user, role, loading } = useAuth();
  const { openChatWithTeacher } = useChat();
  const buyer = useBuyerContact();
  const [busy, setBusy] = useState(null); // 'buy' | 'report' | null
  const [message, setMessage] = useState(null);
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState(REPORT_REASONS[0].value);
  const [detail, setDetail] = useState('');

  const isOwn = user?.id === listing.seller_user_id;
  // Same rule as the profile page: only students start chats; logged-out
  // visitors see the button and are sent to log in.
  const canMessage = !loading && !isOwn && (!user || role === 'student');

  const handleBuy = async () => {
    if (!user) return goToLogin();
    // Inicis needs the buyer's mobile number (and email); check before the
    // pending order is created.
    const contact = buyer.validate();
    if (!contact) return;
    setBusy('buy');
    setMessage(null);
    try {
      const result = await startCheckout(listing.id, contact);
      if (result.ok) router.push('/dashboard?tab=purchases');
      else setMessage({ color: 'red', text: result.message });
    } catch (err) {
      console.error('marketplace checkout failed:', err);
      // Show the real reason so a failure can be diagnosed from a screenshot.
      const detail = err?.message ? ` (${String(err.message).slice(0, 160)})` : '';
      setMessage({ color: 'red', text: `결제를 시작하지 못했습니다. 잠시 후 다시 시도해주세요.${detail}` });
    } finally {
      setBusy(null);
    }
  };

  const handleMessage = async () => {
    try {
      await openChatWithTeacher(listing.seller_user_id, {
        name: listing.seller_name,
        avatarUrl: listing.seller_picture,
      });
    } catch (err) {
      console.error(err);
      setMessage({ color: 'red', text: '메시지를 시작할 수 없습니다. 잠시 후 다시 시도해주세요.' });
    }
  };

  const handleReport = async () => {
    if (!user) return goToLogin();
    setBusy('report');
    const { ok, data } = await apiJson('/api/marketplace/reports', {
      method: 'POST',
      body: { listingId: listing.id, reason, detail },
    });
    setBusy(null);
    if (ok) {
      setReporting(false);
      setDetail('');
      setMessage({ color: 'green', text: '신고가 접수되었습니다.' });
    } else {
      setMessage({
        color: 'red',
        text: data.error === 'already_reported' ? '이미 신고한 자료입니다.' : errorText(data.error),
      });
    }
  };

  return (
    <div className="space-y-3">
      <Notice color="gray" compact>
        파일을 내려받은 뒤에는 환불할 수 없습니다. 결제 후 7일 이내, 내려받기 전에만 환불이 가능합니다.
      </Notice>

      {!isOwn && user && <BuyerContactFields contact={buyer} disabled={Boolean(busy)} />}

      <div className="flex flex-wrap gap-2">
        {!isOwn && (
          <Button onClick={handleBuy} disabled={Boolean(busy) || loading} loading={busy === 'buy'} size="lg">
            {busy === 'buy' ? '처리 중…' : '구매하기'}
          </Button>
        )}
        {canMessage && (
          <Button variant="secondary" size="lg" onClick={handleMessage}>문의하기</Button>
        )}
        {!isOwn && (
          <Button variant="ghost" size="lg" onClick={() => setReporting((v) => !v)}>신고하기</Button>
        )}
      </div>

      {message && <Notice color={message.color} compact>{message.text}</Notice>}

      {reporting && (
        <div className="space-y-2 border border-gray-200 rounded-xl p-4">
          <Select aria-label="신고 사유" value={reason} onChange={(e) => setReason(e.target.value)}>
            {REPORT_REASONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
          </Select>
          <Textarea
            aria-label="자세한 내용"
            placeholder="자세한 내용을 입력해주세요 (선택)"
            rows={3}
            maxLength={1000}
            value={detail}
            onChange={(e) => setDetail(e.target.value)}
          />
          <div className="flex gap-2">
            <Button onClick={handleReport} disabled={Boolean(busy)} loading={busy === 'report'} size="sm">신고 접수</Button>
            <Button variant="secondary" size="sm" onClick={() => setReporting(false)}>취소</Button>
          </div>
        </div>
      )}
    </div>
  );
}
