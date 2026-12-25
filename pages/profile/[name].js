// pages/profile/[name].js

import Head from 'next/head';
import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/router';
import ContactButton from '@/components/ContactButton';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useChat } from '@/contexts/ChatContext';
import { Button, cardClasses, Badge } from '@/components/ui';
import { TEACHER_PUBLIC_COLUMNS } from '@/lib/teacherColumns';
import { isRoutableTeacherName, teacherProfilePath, teacherProfileSegment } from '@/lib/teacherProfile';

const MOBILE_SUBJECT_LIMIT = 6;
const DESCRIPTION_MAX = 150;
const PILL = 'flex items-center w-fit gap-2 bg-gray-100 rounded-xl px-[8px] py-[2px] text-sm';

function InfoIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="text-gray-400">
      <circle cx="12" cy="12" r="10" />
      <path d="M12 16v-4" />
      <path d="M12 8h.01" />
    </svg>
  );
}

function WonIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <path d="M7 8l2.5 8L12 9l2.5 7L17 8" />
      <path d="M6.5 12h11" />
    </svg>
  );
}

function hasRate(teacher) {
  return typeof teacher.rate === 'number' && teacher.rate > 0;
}

// Cuts at the last space before the limit so the snippet doesn't end mid-word.
function truncate(text, max) {
  if (text.length <= max) return text;
  let cut = text.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(' ');
  if (lastSpace > max * 0.6) cut = cut.slice(0, lastSpace);
  return `${cut.trimEnd()}…`;
}

// "{학교} · 시간당 N만원 · {과목} — {한줄소개}", skipping empty parts.
function buildDescription(teacher, priceText) {
  const head = [teacher.school?.trim(), priceText, (teacher.subjects || []).slice(0, 3).join(', ')]
    .filter(Boolean)
    .join(' · ');
  const intro = teacher.shortintroduction?.trim();
  return truncate(intro ? `${head} — ${intro}` : head, DESCRIPTION_MAX);
}

// schema.org ProfilePage (with the teacher as a Person) for every profile,
// plus a Service with an hourly KRW price for teachers who set a rate.
function buildJsonLd(teacher, url, description) {
  const person = { '@type': 'Person', '@id': `${url}#person`, name: teacher.name, url, description };
  if (teacher.school?.trim()) {
    person.alumniOf = { '@type': 'CollegeOrUniversity', name: teacher.school.trim() };
  }
  // Skip the placeholder avatar given to teachers without a photo.
  if (teacher.profile_picture && !/\/default\.\w+$/.test(teacher.profile_picture)) {
    person.image = teacher.profile_picture;
  }
  if (teacher.subjects?.length) person.knowsAbout = teacher.subjects;

  // No dateCreated/dateModified: last_updated is sometimes older than
  // created_date, so the dates aren't reliable.
  const data = [{
    '@context': 'https://schema.org',
    '@type': 'ProfilePage',
    url,
    name: `${teacher.name} | IB 과외 선생님`,
    mainEntity: person,
  }];

  if (hasRate(teacher)) {
    const price = teacher.rate * 10000;
    data.push({
      '@context': 'https://schema.org',
      '@type': 'Service',
      name: 'IB 과외',
      serviceType: 'IB 과외',
      provider: { '@id': `${url}#person` },
      offers: {
        '@type': 'Offer',
        price,
        priceCurrency: 'KRW',
        priceSpecification: {
          '@type': 'UnitPriceSpecification',
          price,
          priceCurrency: 'KRW',
          unitText: 'HOUR',
          unitCode: 'HUR',
        },
      },
    });
  }
  // Escape "<" so teacher-written text can't close the script tag.
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

// 1) Build‐time: pre-render every approved teacher
export async function getStaticPaths() {
  // Supabase returns data: null (not undefined) on a query error, so a
  // `= []` default in the destructure never kicks in — guard explicitly,
  // or a transient query error crashes the entire production build.
  const { data, error } = await supabase
    .from('teachers')
    .select('id, name')
    .eq('status', 'approved')
    .eq('is_test', false);

  if (error) {
    console.error('getStaticPaths: failed to fetch approved teachers', error);
  }

  // A name that can't be a URL segment ("." resolves to /profile, which
  // aborts the whole build with "Requested and resolved page mismatch")
  // uses the teacher's id instead. See lib/teacherProfile.js.
  const paths = (data || [])
    .map((t) => teacherProfileSegment(t))
    .filter((segment) => segment !== null)
    .map((segment) => ({ params: { name: encodeURIComponent(segment) } }));

  return {
    paths,
    fallback: 'blocking',
  };
}

// 2) SSG + ISR: fetch profile data
export async function getStaticProps({ params }) {
  const segment = decodeURIComponent(params.name);

  // Look up by name first, so a teacher whose name is a number keeps
  // working. Fall back to the id URL (/profile/<id>), which is how teachers
  // with an unroutable name are linked.
  let { data: teacher, error } = await supabase
    .from('teachers')
    .select(TEACHER_PUBLIC_COLUMNS)
    .eq('name', segment)
    .eq('status', 'approved')
    .maybeSingle();

  if (!error && !teacher && /^\d+$/.test(segment)) {
    ({ data: teacher, error } = await supabase
      .from('teachers')
      .select(TEACHER_PUBLIC_COLUMNS)
      .eq('id', Number(segment))
      .eq('status', 'approved')
      .maybeSingle());

    // A teacher with a normal name has one URL: /profile/<name>.
    if (!error && teacher && !teacher.is_test && isRoutableTeacherName(teacher.name)) {
      return {
        redirect: { destination: teacherProfilePath(teacher), permanent: true },
        revalidate: 60,
      };
    }
  }

  if (error || !teacher) {
    return { notFound: true };
  }

  // Excluded from getStaticPaths above, but fallback:'blocking' would
  // otherwise still render this on-demand for anyone who guesses/is given
  // the URL directly — a test account must never be reachable here either.
  if (teacher.is_test) {
    return { notFound: true };
  }

  // Public 인증 badge: verified marketplace sellers (view, no private data).
  const { data: verifiedRow } = await supabase
    .from('verified_sellers_public')
    .select('teacher_id')
    .eq('teacher_id', teacher.id)
    .maybeSingle();

  return {
    props: { teacher, verified: Boolean(verifiedRow) },
    revalidate: 60,
  };
}

export default function ProfilePage({ teacher, verified = false }) {
  const router = useRouter();
  const { user, role, loading: authLoading } = useAuth();
  const { openChatWithTeacher } = useChat();
  const [showAllSubjects, setShowAllSubjects] = useState(false);
  const [showRateNote, setShowRateNote] = useState(false);

  if (router.isFallback) {
    return <p className="text-center p-6">로딩 중…</p>;
  }

  const isOwnProfile = user?.id === teacher.user_id;
  // Only students start chats (get_or_create_conversation rejects anyone
  // else). Logged-out visitors see the button and are sent to log in.
  const canMessage = !authLoading && !isOwnProfile && (!user || role === 'student');
  const subjects = teacher.subjects || [];
  const visibleMobileSubjects = showAllSubjects ? subjects : subjects.slice(0, MOBILE_SUBJECT_LIMIT);
  const hiddenSubjectCount = subjects.length - visibleMobileSubjects.length;

  const handleMessage = async () => {
    try {
      // Logged-out users are sent to login and brought back here.
      await openChatWithTeacher(teacher.user_id, { name: teacher.name, avatarUrl: teacher.profile_picture });
    } catch (err) {
      console.error(err);
      alert('메시지를 시작할 수 없습니다. 잠시 후 다시 시도해주세요.');
    }
  };

  const rateSet = hasRate(teacher);
  const priceText = rateSet ? `시간당 ${teacher.rate}만원` : '수업료 협의';
  const rateNote = teacher.rate_description?.trim();
  const description = buildDescription(teacher, priceText) || '이 선생님의 프로필을 확인하세요.';
  const profileUrl = `https://www.ibmaster.net${teacherProfilePath(teacher)}`;

  return (
    <>
      <Head>
        <title>{`${teacher.name} | IB 과외 선생님`}</title>
        <meta name="description" content={description} />
        <link rel="canonical" href={profileUrl} />
        <meta property="og:url" content={profileUrl} />
        <meta
          property="og:title"
          content={`${teacher.name} | IB 과외 선생님`}
        />
        <meta property="og:description" content={description} />
        <link rel="icon" href="/images/favicon.ico" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: buildJsonLd(teacher, profileUrl, description) }}
        />
      </Head>

      <main className="max-w-3xl mx-auto px-4 pt-6 md:pt-10 pb-24 md:pb-10 space-y-6 md:space-y-8">
        {/* Profile header — one merged card on mobile, two side-by-side cards on desktop */}
        <div className="flex flex-col md:flex-row gap-0 md:gap-6 bg-white md:bg-transparent border border-gray-200 md:border-0 rounded-2xl md:rounded-none shadow md:shadow-none">
          <div className="flex-1 p-4 md:p-6 md:bg-white md:border md:border-gray-200 md:rounded-2xl md:shadow flex flex-row md:flex-col items-center gap-4 md:gap-0">
            <div className="w-20 h-20 md:w-32 md:h-32 md:mb-4 flex-shrink-0">
              <img
                src={teacher.profile_picture || 'https://ibmaster.antoinelavo.com/teachers/default.jpg'}
                alt={`${teacher.name} 프로필 사진`}
                className="object-cover rounded-xl w-full h-full"
              />
            </div>
            <div className="flex flex-col items-start md:items-center min-w-0 flex-1">
              <h1 className="text-lg md:text-2xl font-bold m-0 mb-1 truncate max-w-full">{teacher.name}</h1>
              {verified && (
                <Badge color="green" className="mb-1" title="학력·재학 증빙 서류가 확인된 선생님입니다">인증</Badge>
              )}
              <h2 className="text-sm md:text-lg text-blue-500 md:text-center m-0 mb-1 text-balance">{teacher.school}</h2>
              <div className="flex flex-wrap gap-1.5 md:gap-2 mt-2 md:mt-3">
                {teacher.gender && (
                  <span className="m-0 bg-gray-100 rounded-xl px-[8px] py-[2px] text-xs md:text-sm">{teacher.gender}</span>
                )}
                {teacher.age && <span className="m-0 bg-gray-100 rounded-xl px-[8px] py-[2px] text-xs md:text-sm">{teacher.age}세</span>}
                {teacher.lesson_type?.map((type) => (
                  <span key={type} className="m-0 bg-gray-100 rounded-xl px-[8px] py-[2px] text-xs md:text-sm">
                    {type}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="flex-1 p-4 md:p-6 md:bg-white md:border md:border-gray-200 md:rounded-2xl md:shadow border-t border-gray-100">
            {/* Schedule + 수업료 pills; the price is shown to logged-in users only */}
            <div className="mb-2 md:mb-4 flex flex-wrap gap-2">
              <div className={PILL}>
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M8 2v4" />
                  <path d="M16 2v4" />
                  <rect x="3" y="4" width="18" height="18" rx="2" />
                  <path d="M3 10h18" />
                </svg>
                {teacher.preferred_lesson_time}
              </div>

              {!authLoading && (
                user ? (
                  rateNote ? (
                    // The note is revealed on tap so the card stays compact.
                    <button
                      type="button"
                      onClick={() => setShowRateNote(open => !open)}
                      aria-expanded={showRateNote}
                      aria-controls="rate-note"
                      className={`${PILL} hover:bg-gray-200 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-300`}
                    >
                      <WonIcon />
                      {priceText}
                      <InfoIcon />
                    </button>
                  ) : (
                    <div className={PILL}>
                      <WonIcon />
                      {priceText}
                    </div>
                  )
                ) : (
                  <Link href="/login" className={`${PILL} text-blue-600 hover:bg-gray-200 transition-colors`}>
                    <WonIcon />
                    수업료: 로그인 후 확인
                  </Link>
                )
              )}
            </div>
            {user && rateNote && (
              <p id="rate-note" hidden={!showRateNote} className="text-xs text-gray-500 -mt-1 md:-mt-2 mb-2 md:mb-4 whitespace-pre-line break-words">{rateNote}</p>
            )}

            {/* Mobile: capped list with a show-more toggle so long subject lists don't push the buttons down */}
            <div className="md:hidden flex flex-wrap gap-1.5">
              {visibleMobileSubjects.map((subj) => (
                <Badge color="gray" key={subj} className="text-sm">
                  {subj}
                </Badge>
              ))}
              {hiddenSubjectCount > 0 && (
                <button
                  onClick={() => setShowAllSubjects(true)}
                  className="text-blue-600 font-medium text-sm px-[8px] py-[2px]"
                >
                  +{hiddenSubjectCount}개 더보기
                </button>
              )}
            </div>
            {/* Desktop: full list, no collapsing */}
            <div className="hidden md:flex flex-wrap gap-2">
              {subjects.map((subj) => (
                <Badge color="gray" key={subj}>
                  {subj}
                </Badge>
              ))}
            </div>

            <div className="mt-4 md:mt-10 flex flex-col sm:flex-row gap-2">
              <ContactButton teacherName={teacher.name} contactInfo={teacher.contact_information} />
              {canMessage && (
                <Button
                  onClick={handleMessage}
                  size="sm" className="hidden md:inline-flex self-start"
                >
                  메시지 보내기
                </Button>
              )}
            </div>

          </div>
        </div>

        {/* Introduction & Experience */}
        <div className={cardClasses({ className: 'richtext-mobile-tight space-y-6 md:space-y-8 p-4 md:p-6' })}>
          <section>
            <h2 className="text-xl font-bold mb-2">소개</h2>
            <div
              className="text-gray-700 w-fit"
              dangerouslySetInnerHTML={{
                __html: teacher.longintroduction || '<p>소개글이 없습니다.</p>',
              }}
            />
          </section>
          <section>
            <h2 className="text-xl font-bold mb-2">경력</h2>
            <div
              className="text-gray-700"
              dangerouslySetInnerHTML={{
                __html: teacher.experience || '<p>경력 정보가 없습니다.</p>',
              }}
            />
          </section>
        </div>
      </main>

      {/* Mobile-only sticky message CTA — the inline button above is hidden on mobile in favor of this */}
      {canMessage && (
        <div
          className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-gray-200 p-3"
          style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom))' }}
        >
          <Button
            onClick={handleMessage}
            fullWidth
          >
            메시지 보내기
          </Button>
        </div>
      )}
    </>
  );
}