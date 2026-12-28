import SpecsList from './SpecsList.client';
import { supabase } from '@/lib/supabase';
import { jsonLdString } from '@/lib/hagwonNeis';
import { resultKey } from '@/lib/specs';

const SITE_URL = 'https://www.ibmaster.net';

export const revalidate = 3600;

// Public view: no teacher id, name, photo or any other teacher column.
async function getRecords() {
  const { data, error } = await supabase
    .from('spec_records_public')
    .select('id, university, major, admission_year, result, ib_total, ib_subjects, sat_total, sat_math, sat_rv, detail');
  if (error) {
    console.error('specs: failed to fetch records', error);
    return [];
  }
  // Stable order: highest scores first, so the page does not reshuffle per build.
  const records = (data || []).map(r => ({ ...r, result: resultKey(r.result) }));
  return records.sort(
    (a, b) => (b.ib_total ?? 0) - (a.ib_total ?? 0) || (b.sat_total ?? 0) - (a.sat_total ?? 0) || a.id.localeCompare(b.id)
  );
}

export const metadata = {
  title: '합격자 스펙 | IB Master',
  description: '대학별 IB·SAT 점수와 합격 정보를 한눈에 모아 보세요. 선생님 프로필에 공개된 정보를 정리했습니다.',
  alternates: { canonical: '/specs' },
  robots: { index: true, follow: true },
  openGraph: {
    title: '합격자 스펙',
    description: '대학별 IB·SAT 점수와 합격 정보를 한눈에 모아 보세요.',
    url: `${SITE_URL}/specs`,
    siteName: 'IB Master',
    locale: 'ko-KR',
    type: 'website',
  },
};

export default async function SpecsPage() {
  const records = await getRecords();
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: '합격자 스펙',
    url: `${SITE_URL}/specs`,
    numberOfItems: records.length,
    itemListElement: records.map((r, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: [r.university, r.major].filter(Boolean).join(' '),
    })),
  };
  return (
    <main className="max-w-3xl mx-auto px-4 py-4">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <h1 className="text-2xl font-bold text-gray-900 mt-2 mb-1">합격자 스펙</h1>
      <p className="text-sm text-gray-500 mb-4">
        선생님 프로필에 공개된 정보를 대학별로 정리한 페이지입니다. 이름과 사진 등 개인을 알 수 있는 정보는 표시하지 않습니다.
      </p>
      <SpecsList records={records} />
    </main>
  );
}
