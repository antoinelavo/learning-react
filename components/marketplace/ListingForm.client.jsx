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
  isStory, STORY_CURRICULA, STORY_TEASER_MAX, STORY_BODY_MIN, STORY_BODY_MAX, STORY_FIELD_MAX,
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
  invalid_story_fields: '대학, 전공, 과정, 점수, 입학년도를 모두 입력해주세요.',
  invalid_story_body: `스토리 본문은 ${STORY_BODY_MIN.toLocaleString()}자 이상 ${STORY_BODY_MAX.toLocaleString()}자 이하로 작성해주세요.`,
  invalid_type: '자료 종류는 수정할 수 없습니다.',
  story_has_sales: '판매된 스토리는 수정할 수 없습니다. 판매를 중지하고 새로 등록해주세요.',
};

const STORY_DECLARATION =
  '본인의 실제 경험을 직접 작성했으며, 사실과 다르지 않음을 확인합니다. 실명·학교명 등 타인을 특정할 수 있는 정보는 포함하지 않았습니다.';
const FILE_DECLARATION =
  '본인이 작성한 자료이며 IB 공식 자료(기출문제 등)가 아닙니다. 학생이 작성한 예시 자료는 작성자의 공유 동의를 받았습니다.';

// `listing` is set when editing (PDF and previews are kept unless replaced).
export default function ListingForm({ listing, initialDocType, onDone, onCancel }) {
  const editing = Boolean(listing);
  const [form, setForm] = useState({
    title: listing?.title ?? '',
    description: listing?.description ?? '',
    docType: listing?.doc_type ?? initialDocType ?? DOC_TYPES[0].value,
    subject: listing?.subject ?? SUBJECTS[0],
    level: listing?.level ?? '',
    priceKrw: listing?.price_krw ?? '',
    pageCount: listing?.page_count ?? '',
    storyUniversity: listing?.story_university ?? '',
    storyMajor: listing?.story_major ?? '',
    storyCurriculum: listing?.story_curriculum ?? STORY_CURRICULA[0],
    storyScore: listing?.story_score ?? '',
    storyYear: listing?.story_year ?? '',
    storyBody: listing?.story_body ?? '',
    declaration: false,
  });
  const story = isStory(form.docType);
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

    if (story) {
      setBusy(true);
      try {
        const body = { ...form, priceKrw: Number(form.priceKrw), storyYear: Number(form.storyYear) };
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
      return;
    }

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
      <h3 className="text-lg font-bold m-0">{editing ? (story ? '스토리 수정' : '자료 수정') : (story ? '새 합격 스토리 등록' : '새 자료 등록')}</h3>
      {editing && <Notice color="yellow" compact>수정하면 다시 심사를 거쳐야 판매가 재개됩니다.</Notice>}

      <Input label="제목" id="ml-title" required maxLength={100} value={form.title} onChange={set('title')} />
      <Textarea
        label={story ? '소개 (구매 전에 공개됩니다)' : '소개'} id="ml-desc" required
        rows={story ? 3 : 5} maxLength={story ? STORY_TEASER_MAX : 3000}
        hint={story ? `${STORY_TEASER_MAX}자 이내. 본문은 구매한 사람에게만 보입니다.` : undefined}
        value={form.description} onChange={set('description')}
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Select label="종류" id="ml-type" value={form.docType} onChange={set('docType')} disabled={editing}>
          {DOC_TYPES
            .filter((t) => !editing || isStory(t.value) === story)
            .map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </Select>
        {!story && (
          <>
            <Select label="과목" id="ml-subject" value={form.subject} onChange={set('subject')}>
              {SUBJECTS.map((s) => <option key={s} value={s}>{s}</option>)}
            </Select>
            <Select label="레벨" id="ml-level" value={form.level} onChange={set('level')}>
              <option value="">구분 없음</option>
              {LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
            </Select>
          </>
        )}
      </div>

      {story && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="대학" id="ml-univ" required maxLength={STORY_FIELD_MAX} value={form.storyUniversity} onChange={set('storyUniversity')} />
            <Input label="전공" id="ml-major" required maxLength={STORY_FIELD_MAX} value={form.storyMajor} onChange={set('storyMajor')} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Select label="과정" id="ml-curr" value={form.storyCurriculum} onChange={set('storyCurriculum')}>
              {STORY_CURRICULA.map((c) => <option key={c} value={c}>{c}</option>)}
            </Select>
            <Input label="점수" id="ml-score" required maxLength={STORY_FIELD_MAX} placeholder="예: IB 43, SAT 1560" value={form.storyScore} onChange={set('storyScore')} />
            <Input label="입학년도" id="ml-year" type="number" inputMode="numeric" required min={1990} max={new Date().getFullYear() + 1} value={form.storyYear} onChange={set('storyYear')} />
          </div>
          <Textarea
            label="스토리 본문" id="ml-body" required rows={14} maxLength={STORY_BODY_MAX}
            hint={`${STORY_BODY_MIN.toLocaleString()}자 이상 ${STORY_BODY_MAX.toLocaleString()}자 이하 (현재 ${form.storyBody.trim().length.toLocaleString()}자). 구매한 사람에게만 보입니다.`}
            value={form.storyBody} onChange={set('storyBody')}
          />
        </>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Input
          label="가격 (원)" id="ml-price" type="number" inputMode="numeric" required
          min={MIN_PRICE_KRW} max={MAX_PRICE_KRW} step={100}
          hint={`${MIN_PRICE_KRW.toLocaleString()}원 ~ ${MAX_PRICE_KRW.toLocaleString()}원, 수수료 30% 제외 후 정산`}
          value={form.priceKrw} onChange={set('priceKrw')}
        />
        {!story && (
          <Input label="쪽수" id="ml-pages" type="number" inputMode="numeric" required min={1} max={2000} value={form.pageCount} onChange={set('pageCount')} />
        )}
      </div>

      {!story && (
      <div>
        <label htmlFor="ml-pdf" className="block font-medium mb-2">
          PDF 파일{!editing && ' *'} <span className="text-xs text-gray-500 font-normal">(50MB 이하{editing && ', 바꿀 때만 선택'})</span>
        </label>
        <input id="ml-pdf" type="file" accept="application/pdf" onChange={(e) => setPdf(e.target.files?.[0] ?? null)} />
      </div>
      )}

      {!story && (
      <div>
        <label htmlFor="ml-prev" className="block font-medium mb-2">
          미리보기 이미지{!editing && ' *'} <span className="text-xs text-gray-500 font-normal">(첫 2쪽, 최대 {MAX_PREVIEWS}장{editing && ', 바꿀 때만 선택'})</span>
        </label>
        <input
          id="ml-prev" type="file" accept="image/jpeg,image/png,image/webp" multiple
          onChange={(e) => setPreviewFiles(Array.from(e.target.files || []).slice(0, MAX_PREVIEWS))}
        />
      </div>
      )}

      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox" className="mt-1" checked={form.declaration}
          onChange={(e) => setForm((f) => ({ ...f, declaration: e.target.checked }))}
        />
        <span>{story ? STORY_DECLARATION : FILE_DECLARATION}</span>
      </label>

      {error && <Notice color="red" compact>{error}</Notice>}
      <div className="flex gap-2">
        <Button type="submit" disabled={busy || !form.declaration}>{busy ? '올리는 중…' : editing ? '수정 제출' : '심사 요청'}</Button>
        <Button type="button" variant="secondary" onClick={onCancel} disabled={busy}>취소</Button>
      </div>
    </form>
  );
}
