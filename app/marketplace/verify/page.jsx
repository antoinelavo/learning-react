'use client';

// 판매자 인증: an approved teacher uploads a proof document (student card,
// 입학증, 재학증명서, ...). The file goes to a private bucket and only admins
// can open it.
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Notice } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import { apiJson } from '@/lib/marketplaceClient';
import { MAX_PROOF_BYTES, PROOF_TYPES } from '@/lib/marketplace';

export default function VerifyPage() {
  const router = useRouter();
  const { user, role, teacherStatus, loading } = useAuth();
  const [file, setFile] = useState(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!loading && !user) router.replace('/login');
  }, [loading, user, router]);

  if (loading || !user) return <p className="text-center text-gray-500 py-10">불러오는 중…</p>;
  if (role !== 'teacher' || teacherStatus !== 'approved') {
    return (
      <main className="max-w-3xl mx-auto px-4 py-6">
        <Notice color="yellow">프로필이 승인된 선생님만 판매자 인증을 신청할 수 있습니다.</Notice>
      </main>
    );
  }

  const submit = async (e) => {
    e.preventDefault();
    setError(null);
    if (!file) return setError('증빙 파일을 선택해주세요.');
    if (!PROOF_TYPES.includes(file.type)) return setError('PDF 또는 이미지(JPG, PNG, WEBP) 파일만 올릴 수 있습니다.');
    if (file.size > MAX_PROOF_BYTES) return setError('파일은 10MB 이하여야 합니다.');

    setBusy(true);
    try {
      const signed = await apiJson('/api/marketplace/upload-url', {
        method: 'POST',
        body: { kind: 'proof', contentType: file.type, size: file.size },
      });
      if (!signed.ok) {
        const text = {
          not_available: '자료 판매는 아직 오픈 전입니다.',
          not_approved_teacher: '프로필이 승인된 선생님만 신청할 수 있습니다.',
        }[signed.data.error];
        throw new Error(text || `업로드를 시작하지 못했습니다. (${signed.data.error || '오류'})`);
      }
      const put = await fetch(signed.data.url, { method: 'PUT', headers: { 'Content-Type': file.type }, body: file });
      if (!put.ok) throw new Error('파일 업로드에 실패했습니다.');

      const res = await apiJson('/api/marketplace/verification', {
        method: 'POST',
        body: { proofKey: signed.data.key, consent: true },
      });
      if (!res.ok) {
        const text = { already_pending: '이미 검토 중입니다.', already_verified: '이미 인증되었습니다.' }[res.data.error];
        throw new Error(text || '제출하지 못했습니다. 잠시 후 다시 시도해주세요.');
      }
      setDone(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <main className="max-w-3xl mx-auto px-4 py-6 space-y-3">
        <Notice color="green">제출되었습니다. 검토 결과는 이메일로 알려드립니다.</Notice>
        <Button href="/dashboard?tab=sell" variant="secondary">판매 자료로 돌아가기</Button>
      </main>
    );
  }

  return (
    <main className="max-w-3xl mx-auto px-4 py-4">
      <h1 className="text-2xl font-bold mb-1">판매자 인증</h1>
      <p className="text-gray-600 mb-4">
        재학 중이거나 입학한 대학을 확인할 수 있는 서류를 올려주세요. 학생증, 입학증, 재학증명서 등이 가능합니다.
        승인되면 자료와 프로필에 인증 배지가 표시됩니다.
      </p>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor="proof" className="block font-medium mb-2">증빙 파일 *</label>
          <input id="proof" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          <p className="text-xs text-gray-500 mt-1 mb-0">PDF, JPG, PNG, WEBP · 10MB 이하. 주민등록번호 등 불필요한 정보는 가려서 올려주세요.</p>
        </div>

        <Notice color="gray">
          <label className="flex items-start gap-2">
            <input type="checkbox" className="mt-1" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <span>
              <strong>개인정보 수집·이용 동의 (필수)</strong><br />
              수집 항목: 제출한 증빙 서류 · 이용 목적: 판매자의 신원 및 학력 확인 · 보관: 비공개 저장소에 보관하며 운영자만 열람할 수 있고 다른 이용자에게 공개하지 않습니다.
              다른 목적으로 이용할 경우 별도로 동의를 받습니다.
            </span>
          </label>
        </Notice>

        {error && <Notice color="red" compact>{error}</Notice>}
        <Button type="submit" disabled={!consent} loading={busy}>{busy ? '제출 중…' : '제출하기'}</Button>
      </form>
    </main>
  );
}
