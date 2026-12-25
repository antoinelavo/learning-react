'use client';
import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import TeacherCard from '@/components/TeacherCard';
import ScrollFadeIn from '@/components/ScrollFadeIn';
import { Select, cardClasses, Notice } from '@/components/ui';
import CheckoutButtons from '@/components/CheckoutButtons';
import { MAX_SINGLE_PAYMENT, PREMIUM_MAX_MONTHS, premiumPrice } from '@/lib/prices';

const tiers = [
  {
    name: '기본 프로필',
    id: 'tier-basic',
    priceMonthly: '\₩ 0',
    description: '수수료 0원인 기본 프로필입니다.',
    features: [
      '프로필 순서 무작위',
      '기본 색상',
      '추천 뱃지 없음'
    ],
    featured: false,
  },
  {
    name: '프리미엄 과목 1개',
    id: 'tier-medium',
    priceMonthly: '\₩ 5,000',
    description: '선택한 1과목으로 상단 노출됩니다.',
    features: [
      '프로필 상단 고정',
      '강조 색상 · 추천 뱃지',
      '과목당 \₩ 5,000'
    ],
    featured: false,
  },
  {
    name: '프리미엄 과목 3개',
    id: 'tier-top',
    priceMonthly: '\₩ 12,000',
    description: '선택한 3개 과목으로 상단 노출됩니다.',
    features: [
      '프로필 상단 고정',
      '강조 색상 · 추천 뱃지',
      '과목당 \₩ 4,000'
    ],
    featured: true,
  }
];

function classNames(...classes) {
  return classes.filter(Boolean).join(' ');
}

// Fades a tier card up into place a beat after the card mounts, with a
// per-item delay — same staggered technique used in TierUpgradeOffer.js's
// feature list, applied here to the tier-pricing grid instead.
function FadeInItem({ delay = 0, children }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setVisible(true), delay);
    return () => clearTimeout(timer);
  }, [delay]);

  return (
    <div
      className={`transition-all duration-500 ease-out transform ${
        visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'
      }`}
    >
      {children}
    </div>
  );
}

// Small inline counter used for the "n=7,315" stat in the card subtitle —
// same technique as the rest of this codebase's scroll/mount-triggered
// animations (plain state + requestAnimationFrame, no animation library).
function CountUp({ target, duration = 1200 }) {
  const [count, setCount] = useState(0);

  useEffect(() => {
    const startTime = performance.now();
    const animate = (currentTime) => {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / duration, 1);
      setCount(Math.floor(progress * target));
      if (progress < 1) requestAnimationFrame(animate);
    };
    requestAnimationFrame(animate);
  }, [target, duration]);

  return <span>{count.toLocaleString()}</span>;
}

// Check premium spot availability
async function checkPremiumSpotAvailability(subjects, supabase) {
  const SPOTS_PER_SUBJECT = 5;

  try {
    // Get all currently active premium subscriptions
    const { data: activePremium, error } = await supabase
      .from('teacher_premium')
      .select('subject')
      .gt('end_date', new Date().toISOString()); // Only active subscriptions

    if (error) {
      throw error;
    }

    // Count how many teachers have premium for each subject
    const subjectCounts = {};

    // Initialize counts for requested subjects
    subjects.forEach(subject => {
      subjectCounts[subject] = 0;
    });

    // Count active subscriptions per subject
    activePremium.forEach(record => {
      record.subject.forEach(subject => {
        if (subjects.includes(subject)) {
          subjectCounts[subject] = (subjectCounts[subject] || 0) + 1;
        }
      });
    });

    // Calculate availability for each subject
    const availability = {};
    subjects.forEach(subject => {
      const used = subjectCounts[subject] || 0;
      availability[subject] = {
        used: used,
        remaining: Math.max(0, SPOTS_PER_SUBJECT - used),
        isFull: used >= SPOTS_PER_SUBJECT,
        total: SPOTS_PER_SUBJECT
      };
    });

    return {
      success: true,
      availability,
      allAvailable: subjects.every(subject => !availability[subject].isFull)
    };

  } catch (error) {
    return {
      success: false,
      error: error.message,
      availability: {},
      allAvailable: false
    };
  }
}

async function countTeachersPerSubject(subjects, supabase) {
  try {
    const { data: allTeachers, error } = await supabase
      .from('teachers')
      .select('subjects');

    if (error) {
      throw error;
    }

    const subjectCounts = {};

    // Initialize counts for requested subjects
    subjects.forEach(subject => {
      subjectCounts[subject] = 0;
    });

    // Count teachers per subject
    allTeachers.forEach(teacher => {
      teacher.subjects?.forEach(subject => {
        if (subjects.includes(subject)) {
          subjectCounts[subject] = (subjectCounts[subject] || 0) + 1;
        }
      });
    });

    return {
      success: true,
      counts: subjectCounts
    };

  } catch (error) {
    return {
      success: false,
      error: error.message,
      counts: {}
    };
  }
}

export default function PremiumListingOffer({teacher}) {
  const router = useRouter();
  const [teacherCounts, setTeacherCounts] = useState({});
  const [selectedSubjects, setSelectedSubjects] = useState([]);
  const [subjectAvailability, setSubjectAvailability] = useState({});
  const [availabilityLoading, setAvailabilityLoading] = useState(false);


  const subjects = teacher?.subjects || [];

  // Check premium spot availability
const checkAvailability = async (subjectsToCheck) => {
  if (subjectsToCheck.length === 0) return;

  setAvailabilityLoading(true);
  try {
    const [availabilityResult, teacherCountResult] = await Promise.all([
      checkPremiumSpotAvailability(subjectsToCheck, supabase),
      countTeachersPerSubject(subjectsToCheck, supabase)
    ]);

    if (availabilityResult.success) {
      setSubjectAvailability(availabilityResult.availability);
    }

    if (teacherCountResult.success) {
      setTeacherCounts(teacherCountResult.counts);
    }
  } catch (error) {
    // availability check failed
  } finally {
    setAvailabilityLoading(false);
  }
};

  // Check availability when component loads
  useEffect(() => {
    if (subjects.length > 0) {
      checkAvailability(subjects);
    }
  }, [subjects]);

  // /api/portone/complete confirms payment server-side and redirects back to this page
  // (?payment=success|failed), not a JS callback — surface the result here.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const payment = params.get('payment');
    if (!payment) return;

    if (payment === 'success') {
      alert('결제가 완료되었습니다! 프리미엄 기능이 활성화되었습니다.');
    } else if (payment === 'failed') {
      const reason = params.get('reason');
      alert(
        reason === 'spots_unavailable'
          ? '프리미엄 자리가 마감되어 결제가 자동 취소되었습니다.'
          : '결제가 완료되지 않았습니다. 금액이 빠져나갔다면 문의해주세요.'
      );
    }

    // Strip the result but keep ?tab=pricing so a refresh stays on this tab.
    const url = new URL(window.location.href);
    url.searchParams.delete('payment');
    url.searchParams.delete('reason');
    router.replace(url.pathname + url.search);
  }, []);

  const handleToggleSubject = (subject) => {
    // Don't allow selecting full subjects
    if (subjectAvailability[subject]?.isFull) {
      alert(`${subject}의 프리미엄 자리가 모두 찼습니다.`);
      return;
    }

    setSelectedSubjects((prev) =>
      prev.includes(subject)
        ? prev.filter((s) => s !== subject)
        : [...prev, subject]
    );
  };

  const [duration, setDuration] = useState(1); // in months

  const calculateTotal = () => premiumPrice(selectedSubjects.length, duration);

  return (
    <ScrollFadeIn className={cardClasses({ className: 'p-6 sm:p-8' })}>
      <h2 className="text-lg font-bold mb-1">프리미엄 프로필</h2>
      <p className="text-sm text-gray-500 mb-6">
        과목별 검색 결과에서 <span className="font-semibold text-blue-600">상단 노출</span> · 평균 클릭 수{' '}
        <span className="font-semibold text-blue-600">9배</span> 증가 (n=<CountUp target={7315} /> 실험 기준). 각 과목별{' '}
        <span className="font-semibold text-blue-600">5명 한정</span>, 선착순 마감.
      </p>

      {teacher && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
          <div>
            <p className="text-xs text-gray-500 mb-1">일반 프로필</p>
            <div className="pointer-events-none bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden">
              <TeacherCard
                id={teacher.id}
                name={teacher.name}
                school={teacher.school}
                shortintroduction={teacher.shortintroduction}
                profile_picture={teacher.profile_picture || 'https://ibmaster.antoinelavo.com/teachers/default.jpg'}
              />
            </div>
          </div>
          <div>
            <p className="text-xs text-gray-500 mb-1">프리미엄 프로필</p>
            <div className="pointer-events-none border-2 border-yellow-400 rounded-xl overflow-hidden shadow-sm">
              <TeacherCard
                id={teacher.id}
                name={teacher.name}
                school={teacher.school}
                shortintroduction={teacher.shortintroduction}
                profile_picture={teacher.profile_picture || 'https://ibmaster.antoinelavo.com/teachers/default.jpg'}
                badge="추천"
              />
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
        {tiers.map((tier, index) => (
          <FadeInItem key={tier.id} delay={80 + index * 100}>
            <div
              className={classNames(
                tier.featured ? 'bg-gray-900 text-white' : 'bg-gray-50 text-gray-900',
                'rounded-xl p-4'
              )}
            >
              <div className="flex items-center gap-2 mb-1">
                <span className={classNames(tier.featured ? 'text-blue-300' : 'text-blue-600', 'text-xs font-semibold')}>
                  {tier.name}
                </span>
                {tier.featured && (
                  <span className="text-[10px] px-1.5 py-0.5 border border-white rounded-full">추천</span>
                )}
              </div>
              <p className={classNames(tier.featured ? 'text-white' : 'text-gray-900', 'text-2xl font-bold leading-tight')}>
                {tier.priceMonthly}
                <span className={classNames(tier.featured ? 'text-gray-400' : 'text-gray-500', 'text-xs font-normal ml-1')}>
                  /월
                </span>
              </p>
              <ul className={classNames(tier.featured ? 'text-gray-300' : 'text-gray-600', 'text-xs mt-2 space-y-1')}>
                {tier.features.map((feature) => (
                  <li key={feature}>{feature}</li>
                ))}
              </ul>
            </div>
          </FadeInItem>
        ))}
      </div>

      {/* Subject Selector */}
      <div className="border-t border-gray-100 pt-6">
        <h3 className="text-sm font-semibold text-gray-800 mb-3">프리미엄 과목 선택</h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {subjects.map((subject) => {
            const availability = subjectAvailability[subject];
            const isFull = availability?.isFull || false;
            const remaining = availability?.remaining || 0;
            const isSelected = selectedSubjects.includes(subject);
            const teacherCount = teacherCounts[subject] || 0;

            return (
              <div key={subject} className="relative">
                <button
                  onClick={() => handleToggleSubject(subject)}
                  disabled={isFull}
                  className={classNames(
                    'px-4 py-3 rounded-xl border transition w-full text-left',
                    isSelected && !isFull
                      ? 'bg-blue-600 text-white border-blue-600'
                      : isFull
                      ? 'bg-gray-300 text-gray-400 border-gray-300 cursor-not-allowed'
                      : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
                  )}
                >
                  <div className={classNames('font-medium', isSelected && !isFull ? 'text-white' : 'text-gray-800')}>
                    {subject}
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2 sm:gap-0 justify-between items-left mt-1 text-xs">
                    <span className={classNames(isSelected && !isFull ? 'text-blue-100' : 'text-gray-500')}>
                      {availabilityLoading ? '로딩중...' : `총 선생님 수: ${teacherCount}`}
                    </span>
                    <span>
                      {availabilityLoading ? (
                        <span className={classNames(isSelected && !isFull ? 'text-blue-100' : 'text-gray-400')}>
                          확인중...
                        </span>
                      ) : isFull ? (
                        <span className="text-red-500 font-medium">마감</span>
                      ) : availability ? (
                        <span
                          className={classNames(
                            'font-medium',
                            isSelected && !isFull ? 'text-white' : remaining === 5 ? 'text-green-600' : 'text-yellow-600'
                          )}
                        >
                          남은 자리: {remaining}
                        </span>
                      ) : null}
                    </span>
                  </div>
                </button>
              </div>
            );
          })}
        </div>

        <div className="mt-6 text-center">
          <label className="block mb-2 text-sm font-medium text-gray-700">원하는 기간 선택 (개월)</label>
          <Select
            value={duration}
            onChange={(e) => setDuration(Number(e.target.value))}
            className="font-medium w-auto"
          >
            {Array.from({ length: PREMIUM_MAX_MONTHS }, (_, i) => i + 1).map((month) => (
              <option key={month} value={month}>
                {month}개월
              </option>
            ))}
          </Select>
        </div>

        <div className="mt-6 text-center text-lg font-semibold text-gray-800">
          총 결제 금액: <span className="text-blue-600">₩ {calculateTotal().toLocaleString()}</span>
        </div>

        {calculateTotal() > MAX_SINGLE_PAYMENT ? (
          <Notice color="red" className="mt-6 text-center font-semibold">
            1회 결제 금액은 ₩{MAX_SINGLE_PAYMENT.toLocaleString()}을 초과할 수 없습니다. 과목이나 기간을 나누어 여러 번 결제해주세요.
          </Notice>
        ) : (
          <CheckoutButtons
            teacherId={teacher?.id}
            product="premium"
            subjects={selectedSubjects}
            months={duration}
            disabled={selectedSubjects.length === 0}
            pendingNote="입금 확인 후 1일 내 프리미엄 프로필이 적용됩니다."
          />
        )}
      </div>
    </ScrollFadeIn>
  );
}
