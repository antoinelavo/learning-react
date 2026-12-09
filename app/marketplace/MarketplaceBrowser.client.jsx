'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { Badge, Chip, Select, Notice, cardClasses } from '@/components/ui';
import { DOC_TYPES, LEVELS, SUBJECTS, STORY_CURRICULA, docTypeLabel, formatKrw, isStory } from '@/lib/marketplace';

const PRICE_RANGES = [
  { value: '', label: '전체 가격' },
  { value: '0-10000', label: '1만원 이하' },
  { value: '10000-30000', label: '1만원 ~ 3만원' },
  { value: '30000-100000', label: '3만원 이상' },
];

const SORTS = [
  { value: 'new', label: '최신순' },
  { value: 'low', label: '낮은 가격순' },
  { value: 'high', label: '높은 가격순' },
];

export default function MarketplaceBrowser() {
  const [listings, setListings] = useState(null);
  const [failed, setFailed] = useState(false);
  const [docType, setDocType] = useState('');
  const [subject, setSubject] = useState('');
  const [level, setLevel] = useState('');
  const [curriculum, setCurriculum] = useState('');
  const [university, setUniversity] = useState('');
  const [price, setPrice] = useState('');
  const [sort, setSort] = useState('new');

  useEffect(() => {
    supabase
      .from('marketplace_listings_public')
      .select('id, slug, title, description, doc_type, subject, level, price_krw, page_count, preview_urls, created_at, seller_name, story_university, story_major, story_curriculum, story_score, story_year')
      .order('created_at', { ascending: false })
      .limit(500)
      .then(({ data, error }) => {
        if (error) setFailed(true);
        else setListings(data || []);
      });
  }, []);

  const visible = useMemo(() => {
    if (!listings) return [];
    const [min, max] = price ? price.split('-').map(Number) : [0, Infinity];
    const filtered = listings.filter(
      (l) =>
        (!docType || l.doc_type === docType) &&
        (!subject || l.subject === subject) &&
        (!level || l.level === level) &&
        (!curriculum || l.story_curriculum === curriculum) &&
        (!university || l.story_university === university) &&
        l.price_krw >= min &&
        l.price_krw <= max
    );
    if (sort === 'low') return [...filtered].sort((a, b) => a.price_krw - b.price_krw);
    if (sort === 'high') return [...filtered].sort((a, b) => b.price_krw - a.price_krw);
    return filtered;
  }, [listings, docType, subject, level, curriculum, university, price, sort]);

  // Universities that have at least one approved story (free text, so the
  // filter lists what sellers actually typed).
  const universities = useMemo(
    () => [...new Set((listings || []).map((l) => l.story_university).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ko')),
    [listings]
  );
  const storyView = isStory(docType);

  // Switching type clears the type-specific filters, which may be hidden.
  const pickType = (value) => {
    setDocType(value);
    setSubject(''); setLevel(''); setCurriculum(''); setUniversity('');
  };

  return (
    <div>
      <div className="flex flex-wrap gap-2 mb-3">
        <Chip selected={!docType} onClick={() => pickType('')}>전체</Chip>
        {DOC_TYPES.map((t) => (
          <Chip key={t.value} selected={docType === t.value} onClick={() => pickType(t.value)}>
            {t.label}
          </Chip>
        ))}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">
        {storyView ? (
          <>
            <Select aria-label="과정" value={curriculum} onChange={(e) => setCurriculum(e.target.value)}>
              <option value="">전체 과정</option>
              {STORY_CURRICULA.map((c) => <option key={c} value={c}>{c}</option>)}
            </Select>
            <Select aria-label="대학" value={university} onChange={(e) => setUniversity(e.target.value)}>
              <option value="">전체 대학</option>
              {universities.map((u) => <option key={u} value={u}>{u}</option>)}
            </Select>
          </>
        ) : (
          <>
            <Select aria-label="과목" value={subject} onChange={(e) => setSubject(e.target.value)}>
              <option value="">전체 과목</option>
              {SUBJECTS.map((s) => <option key={s} value={s}>{s}</option>)}
            </Select>
            <Select aria-label="레벨" value={level} onChange={(e) => setLevel(e.target.value)}>
              <option value="">SL / HL</option>
              {LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
            </Select>
          </>
        )}
        <Select aria-label="가격" value={price} onChange={(e) => setPrice(e.target.value)}>
          {PRICE_RANGES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
        </Select>
        <Select aria-label="정렬" value={sort} onChange={(e) => setSort(e.target.value)}>
          {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </Select>
      </div>

      {failed && <Notice color="red">자료를 불러오지 못했습니다. 잠시 후 다시 시도해주세요.</Notice>}
      {!failed && listings === null && <p className="text-center text-gray-500 py-10">불러오는 중…</p>}
      {listings && visible.length === 0 && (
        <Notice color="gray" className="text-center">
          {listings.length === 0 ? '아직 등록된 자료가 없습니다.' : '조건에 맞는 자료가 없습니다.'}
        </Notice>
      )}

      <ul className="grid gap-3 list-none p-0 m-0">
        {visible.map((l) => (
          <li key={l.id}>
            <Link href={`/marketplace/${l.slug}`} className={`${cardClasses({ padding: 'sm' })} flex gap-4 hover:border-blue-300 transition-colors no-underline text-inherit`}>
              {isStory(l.doc_type) ? null : l.preview_urls?.[0] ? (
                <img src={l.preview_urls[0]} alt="" className="w-20 h-28 sm:w-24 sm:h-32 object-cover rounded-lg border border-gray-200 flex-shrink-0" />
              ) : (
                <div className="w-20 h-28 sm:w-24 sm:h-32 rounded-lg bg-gray-100 flex-shrink-0" />
              )}
              <div className="min-w-0 flex-1 flex flex-col">
                <div className="flex flex-wrap gap-1.5 mb-1">
                  <Badge>{docTypeLabel(l.doc_type)}</Badge>
                  {isStory(l.doc_type) ? (
                    <>
                      <Badge color="gray">{l.story_curriculum}</Badge>
                      <Badge color="gray">{l.story_year}년 입학</Badge>
                    </>
                  ) : (
                    <>
                      <Badge color="gray">{l.subject}</Badge>
                      {l.level && <Badge color="gray">{l.level}</Badge>}
                    </>
                  )}
                </div>
                <h2 className="text-base font-bold m-0 mb-1 line-clamp-2">{l.title}</h2>
                {isStory(l.doc_type) ? (
                  <>
                    <p className="text-sm text-gray-700 m-0">{l.story_university} · {l.story_major} · {l.story_score}</p>
                    <p className="text-sm text-gray-500 m-0 line-clamp-2">{l.description}</p>
                  </>
                ) : (
                  <p className="text-sm text-gray-500 m-0">{l.seller_name} 선생님 · {l.page_count}쪽</p>
                )}
                <p className="text-lg font-bold text-blue-600 m-0 mt-auto">{formatKrw(l.price_krw)}</p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
