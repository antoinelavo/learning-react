import SpecsList from './SpecsList.client';
import { supabase } from '@/lib/supabase';
import { jsonLdString } from '@/lib/hagwonNeis';
import { teacherProfilePath } from '@/lib/teacherProfile';
import { buildSpecCards } from '@/lib/specs';
import { SPECS_EXCLUDED_TEACHER_IDS } from '@/data/specs-excluded';

const SITE_URL = 'https://www.ibmaster.net';

export const revalidate = 3600;

async function getSpecCards() {
  const { data, error } = await supabase
    .from('teachers')
    .select('id, name, school, shortintroduction, longintroduction, experience, profile_picture')
    .eq('status', 'approved')
    .eq('is_test', false)
    .order('name');
  if (error) {
    console.error('specs: failed to fetch teachers', error);
    return [];
  }
  return buildSpecCards(data, SPECS_EXCLUDED_TEACHER_IDS);
}

export const metadata = {
  title: '합격자 스펙 | IB Master',
  description: 'IB·SAT 점수와 합격 대학 등 선생님 프로필에 공개된 스펙을 한눈에 모아 보세요.',
  alternates: { canonical: '/specs' },
  robots: { index: true, follow: true },
  openGraph: {
    title: '합격자 스펙',
    description: 'IB·SAT 점수와 합격 대학 등 선생님 프로필에 공개된 스펙을 한눈에 모아 보세요.',
    url: `${SITE_URL}/specs`,
    siteName: 'IB Master',
    locale: 'ko-KR',
    type: 'website',
  },
};

export default async function SpecsPage() {
  const cards = await getSpecCards();
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: '합격자 스펙',
    url: `${SITE_URL}/specs`,
    numberOfItems: cards.length,
    itemListElement: cards.map((c, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: c.name,
      url: `${SITE_URL}${teacherProfilePath(c)}`,
    })),
  };
  return (
    <main className="max-w-3xl mx-auto px-4 py-4">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <h1 className="text-2xl font-bold text-gray-900 mt-2 mb-1">합격자 스펙</h1>
      <p className="text-sm text-gray-500 mb-4">
        이 페이지는 선생님 프로필에 이미 공개된 정보를 요약하여 보여주는 페이지입니다. 프로필에 없는 정보를 새로 수집하거나 공개하지 않습니다.
      </p>
      <SpecsList cards={cards} />
    </main>
  );
}
