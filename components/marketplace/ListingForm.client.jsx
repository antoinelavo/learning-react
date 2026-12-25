'use client';

// Create or edit a listing. Files never pass through our server body: the PDF
// goes straight to R2 with a signed link; previews are shrunk in the browser
// first (lib/resizeImage.js) so they stay under Vercel's 4.5MB body limit.
import { useState } from 'react';
import { Button, Input, Notice, Select, Textarea } from '@/components/ui';
import { authFetch } from '@/lib/authFetch';
import { resizeImage } from '@/lib/resizeImage';
import { apiJson } from '@/lib/marketplaceClient';
import {
  DOC_TYPES, LEVELS, SUBJECTS, MIN_PRICE_KRW, MAX_PRICE_KRW, MAX_PDF_BYTES, MAX_PREVIEWS,
} from '@/lib/marketplace';

const ERRORS = {
  invalid_title: '제목을 입력해주세요 (100자 이내).',
  invalid_description: '소개를 입력해주세요 (3000자 이내).',
  invalid_price: `가격은 ${MIN_PRICE_KRW.toLocaleString()}원 이상 ${MAX_PRICE_KRW.toLocaleString()}원 이하여야 합니다.`,
  invalid_page_count: '쪽수를 확인해주세요.',
  invalid_previews: '미리보기 이미지를 1~2장 올려주세요.',
  declaration_required: '본인 작성 자료임을 확인해주세요.',
  file_too_large: 'PDF는 50MB 이하여야 합니다.',
  file_missing: 'PDF 업로드가 완료되지 않았습니다.',
  invalid_file: 'PDF 파일을 확인해주세요.',
  not_verified: '판매자 인증이 승인되어야 등록할 수 있습니다.',
  not_available: '자료 판매는 아직 오픈 전입니다.',
};

// `listing` is set when editing (PDF and previews are kept unless replaced).
export default function ListingForm({ listing, onDone, onCancel }) {
  const editing = Boolean(listing);
  const [form, setForm] = useState({
    title: listing?.title ?? '',
    description: listing?.description ?? '',
    docType: listing?.doc_type ?? DOC_TYPES[0].value,
    subject: listing?.subject ?? SUBJECTS[0],
    level: listing?.level ?? '',
    priceKrw: listing?.price_krw ?? '',
    pageCount: listing?.page_count ?? '',
    declaration: false,
  });
  const [pdf, setPdf] = useState(null);
  const [previewFiles, setPreviewFiles] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const uploadPdf = async () => {
    const { ok, data } = await apiJson('/api/marketplace/upload-url', {
      method: 'POST',
      body: { kind: 'pdf', contentType: 'application/pdf', size: pdf.size },
    });
    if (!ok) throw new Error(ERRORS[data.error] || 'PDF 업로드를 시작하지 못했습니다.');
    const put = await fetch(data.url, { method: 'PUT', headers: { 'Content-Type': 'application/pdf' }, body: pdf });
    if (!put.ok) throw new Error('PDF 업로드에 실패했습니다.');
    return data.key;
  };

  const uploadPreview = async (file) => {
    const small = await resizeImage(file);
    const fd = new FormData();
    fd.append('file', small);
    const res = await authFetch('/api/marketplace/listings/preview', { method: 'POST', body: fd });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error('미리보기 업로드에 실패했습니다.');
    return data.url;
  };

  const submit = async (e) => {
    e.preventDefault();
    setError(null);

    if (!editing && !pdf) return setError('PDF 파일을 선택해주세요.');
    if (pdf && (pdf.type !== 'application/pdf' || pdf.size > MAX_PDF_BYTES)) {
      return setError('PDF 파일(50MB 이하)만 올릴 수 있습니다.');
    }
    if (!editing && previewFiles.length === 0) return setError('미리보기 이미지를 1~2장 올려주세요.');

    setBusy(true);
    try {
      const fileKey = pdf ? await uploadPdf() : undefined;
      const previewUrls = previewFiles.length
        ? await Promise.all(previewFiles.map(uploadPreview))
        : listing.preview_urls;

      const body = {
        ...form,
        level: form.level || null,
        priceKrw: Number(form.priceKrw),
        pageCount: Number(form.pageCount),
        fileKey,
        previewUrls,
      };
      const { ok, data } = editing
        ? await apiJson(`/api/marketplace/listings/${listing.id}`, { method: 'PATCH', body })
        : await apiJson('/api/marketplace/listings', { method: 'POST', body });
      if (!ok) throw new Error(ERRORS[data.error] || '저장하지 못했습니다. 입력 내용을 확인해주세요.');
      onDone();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4 border border-gray-200 rounded-2xl p-4 sm:p-6 bg-white">
      <h3 className="text-lg font-bold m-0">{editing ? '자료 수정' : '새 자료 등록'}</h3>
      {editing && <Notice color="yellow" compact>수정하면 다시 심사를 거쳐야 판매가 재개됩니다.</Notice>}

      <Input label="제목" id="ml-title" required maxLength={100} value={form.title} onChange={set('title')} />
      <Textarea label="소개" id="ml-desc" required rows={5} maxLength={3000} value={form.description} onChange={set('description')} />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Select label="종류" id="ml-type" value={form.docType} onChange={set('docType')}>
          {DOC_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </Select>
        <Select label="과목" id="ml-subject" value={form.subject} onChange={set('subject')}>
          {SUBJECTS.map((s) => <option key={s} value={s}>{s}</option>)}
        </Select>
        <Select label="레벨" id="ml-level" value={form.level} onChange={set('level')}>
          <option value="">구분 없음</option>
          {LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
        </Select>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Input
          label="가격 (원)" id="ml-price" type="number" inputMode="numeric" required
          min={MIN_PRICE_KRW} max={MAX_PRICE_KRW} step={100}
          hint={`${MIN_PRICE_KRW.toLocaleString()}원 ~ ${MAX_PRICE_KRW.toLocaleString()}원, 수수료 30% 제외 후 정산`}
          value={form.priceKrw} onChange={set('priceKrw')}
        />
        <Input label="쪽수" id="ml-pages" type="number" inputMode="numeric" required min={1} max={2000} value={form.pageCount} onChange={set('pageCount')} />
      </div>

      <div>
        <label htmlFor="ml-pdf" className="block font-medium mb-2">
          PDF 파일{!editing && ' *'} <span className="text-xs text-gray-500 font-normal">(50MB 이하{editing && ', 바꿀 때만 선택'})</span>
        </label>
        <input id="ml-pdf" type="file" accept="application/pdf" onChange={(e) => setPdf(e.target.files?.[0] ?? null)} />
      </div>

      <div>
        <label htmlFor="ml-prev" className="block font-medium mb-2">
          미리보기 이미지{!editing && ' *'} <span className="text-xs text-gray-500 font-normal">(첫 2쪽, 최대 {MAX_PREVIEWS}장{editing && ', 바꿀 때만 선택'})</span>
        </label>
        <input
          id="ml-prev" type="file" accept="image/jpeg,image/png,image/webp" multiple
          onChange={(e) => setPreviewFiles(Array.from(e.target.files || []).slice(0, MAX_PREVIEWS))}
        />
      </div>

      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox" className="mt-1" checked={form.declaration}
          onChange={(e) => setForm((f) => ({ ...f, declaration: e.target.checked }))}
        />
        <span>본인이 작성한 자료이며 IB 공식 자료(기출문제 등)가 아닙니다. 학생이 작성한 예시 자료는 작성자의 공유 동의를 받았습니다.</span>
      </label>

      {error && <Notice color="red" compact>{error}</Notice>}
      <div className="flex gap-2">
        <Button type="submit" disabled={!form.declaration} loading={busy}>{busy ? '올리는 중…' : editing ? '수정 제출' : '심사 요청'}</Button>
        <Button type="button" variant="secondary" onClick={onCancel} disabled={busy}>취소</Button>
      </div>
    </form>
  );
}
