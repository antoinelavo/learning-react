'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { revealStudentJob, getRevealedStudentJobIds, revealsRemaining, getStudentJobContact } from '@/lib/reveal';
import { STUDENT_JOB_PUBLIC_COLUMNS } from '@/lib/requestColumns';
import { Button, cardClasses, Notice, Badge, SkeletonGroup, Skeleton } from '@/components/ui';

export default function StudentDetailClient({ studentId }) {
  const router = useRouter();

  const [student, setStudent] = useState(null);
  const [loading, setLoading] = useState(true);
  const { user, role, teacherStatus } = useAuth();
  const [error, setError] = useState('');

  // Reveal-gating state (student_jobs contact info) — see lib/reveal.js.
  const [teacherProfile, setTeacherProfile] = useState(null);
  const [isRevealed, setIsRevealed] = useState(false);
  const [revealing, setRevealing] = useState(false);
  const [contact, setContact] = useState(null);

  // Contact info is only returned by the server once this teacher has
  // revealed the request.
  useEffect(() => {
    if (!isRevealed || contact || !studentId) return;
    getStudentJobContact(studentId)
      .then((data) => { if (data) setContact(data); })
      .catch((err) => console.error('Error loading contact:', err));
  }, [isRevealed, contact, studentId]);

  useEffect(() => {
    async function init() {
      setLoading(true);
      setError('');

      const { data: studentData, error: studentError } = await supabase
        .from('student_jobs')
        .select(STUDENT_JOB_PUBLIC_COLUMNS)
        .eq('id', studentId)
        .single();

      if (studentError) {
        console.error('Error loading student:', studentError);
        setError('학생 요청을 불러오는 중 오류가 발생했습니다.');
        setLoading(false);
        return;
      }

      if (!studentData) {
        setError('해당 학생 요청을 찾을 수 없습니다.');
        setLoading(false);
        return;
      }

      setStudent(studentData);
      setLoading(false);
    }

    if (studentId) {
      init();
    }
  }, [studentId]);

  useEffect(() => {
    async function loadTeacherRevealState() {
      if (!(role === 'teacher' && teacherStatus === 'approved' && user && studentId)) return;

      const { data: profile } = await supabase
        .from('teachers')
        .select('id, tier, reveal_count, reveal_reset_at')
        .eq('user_id', user.id)
        .single();
      if (!profile) return;
      setTeacherProfile(profile);

      try {
        const revealedIds = await getRevealedStudentJobIds(profile.id);
        const alreadyRevealed = revealedIds.has(studentId);
        setIsRevealed(alreadyRevealed);

        // Plus (premium) teachers see contact info immediately, no click
        // required — still log the reveal in the background so
        // teacher_revealed_requests stays accurate for audit purposes.
        if (profile.tier === 'premium' && !alreadyRevealed) {
          revealStudentJob(profile.id, studentId)
            .then((result) => {
              if (result.revealed) setIsRevealed(true);
            })
            .catch((err) => console.error('Error auto-revealing for plus tier:', err));
        }
      } catch (err) {
        console.error('Error loading revealed requests:', err);
      }
    }
    loadTeacherRevealState();
  }, [role, teacherStatus, user, studentId]);

  const refreshTeacherProfile = async () => {
    if (!user) return;
    const { data: profile } = await supabase
      .from('teachers')
      .select('id, tier, reveal_count, reveal_reset_at')
      .eq('user_id', user.id)
      .single();
    if (profile) setTeacherProfile(profile);
  };

  const handleReveal = async () => {
    if (!teacherProfile || revealing) return;
    setRevealing(true);
    try {
      const result = await revealStudentJob(teacherProfile.id, studentId);
      if (result.revealed) {
        setIsRevealed(true);
        if (result.reason === 'free_reveal') {
          await refreshTeacherProfile();
        }
      } else if (result.reason === 'limit_reached') {
        router.push('/dashboard?tab=pricing');
      } else {
        alert('연락처를 확인하지 못했습니다. 잠시 후 다시 시도해주세요.');
      }
    } catch (err) {
      console.error('Error revealing contact:', err);
      alert('연락처를 확인하지 못했습니다. 잠시 후 다시 시도해주세요.');
    } finally {
      setRevealing(false);
    }
  };

  if (loading) {
    return (
      <main className="max-w-3xl mx-auto px-4 py-10">
        <SkeletonGroup>
          <Skeleton className="h-4 w-40 mb-4" />
          <div className={cardClasses({ className: 'p-4 sm:p-6' })}>
            <div className="flex items-start justify-between gap-3">
              <Skeleton className="h-6 w-2/3" />
              <Skeleton className="h-5 w-14 rounded-full" />
            </div>
            <Skeleton className="h-3 w-32 mt-3" />
            <Skeleton className="h-3 w-24 mt-6 bg-gray-100" />
            <Skeleton className="h-4 w-full mt-6 bg-gray-100" />
            <Skeleton className="h-4 w-full mt-2 bg-gray-100" />
            <Skeleton className="h-4 w-1/2 mt-2 bg-gray-100" />
          </div>
        </SkeletonGroup>
      </main>
    );
  }

  if (error) {
    return (
      <main className="max-w-3xl mx-auto px-4 py-10">
        <Notice color="red" className="mb-4">
          {error}
        </Notice>
        <Button href="/students" variant="secondary" size="sm">
          학생 게시판으로 돌아가기
        </Button>
      </main>
    );
  }

  if (!student) {
    return (
      <main className="max-w-3xl mx-auto px-4 py-10">
        <p className="text-center text-sm text-gray-600">해당 학생 요청을 찾을 수 없습니다.</p>
        <div className="mt-4 text-center">
          <Button href="/students" variant="secondary" size="sm">
            학생 게시판으로 돌아가기
          </Button>
        </div>
      </main>
    );
  }

  const isApprovedTeacher = role === 'teacher' && teacherStatus === 'approved';

  return (
    <main className="max-w-3xl mx-auto px-4 py-8 mb-[15dvh]">
      <div className="mb-4 flex items-center justify-between gap-3">
        <Link href="/students" className="text-xs text-blue-600 hover:underline">
          ← 학생 게시판으로 돌아가기
        </Link>
        {teacherProfile && teacherProfile.tier !== 'premium' && (
          <Badge color="blue">
            이번 달 연락처 열람 {revealsRemaining(teacherProfile)}/2회 남음
          </Badge>
        )}
      </div>

      <section className={cardClasses({ className: 'p-4 sm:p-6 mb-6' })}>
        <div className="flex items-start justify-between gap-3 mb-3">
          <div>
            <h1 className="text-lg sm:text-xl font-semibold break-words mb-1">
              {Array.isArray(student.title) ? student.title.join(' · ') : student.title}
            </h1>
            <p className="text-xs text-gray-600">
              {student.subject || '과목 미기재'}
              {student.level ? ` · ${student.level}` : ''}
            </p>
          </div>
          <span
            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium ${
              student.status === 'OPEN'
                ? 'bg-green-50 text-green-700 border border-green-100'
                : 'bg-gray-100 text-gray-500 border border-gray-200'
            }`}
          >
            {student.status === 'OPEN' ? '모집중' : '마감'}
          </span>
        </div>

        <p className="text-xs text-gray-400 mb-4">
          {student.created_at
            ? new Date(student.created_at).toLocaleString('ko-KR', {
                year: 'numeric',
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })
            : null}
        </p>

        <div className="mb-4">
          <h2 className="text-sm font-semibold mb-1">요청 내용</h2>
          <p className="whitespace-pre-wrap text-sm text-gray-800">
            {student.description}
          </p>
        </div>

        <div className="mb-4">
          <h2 className="text-sm font-semibold mb-1">수업 방식</h2>
          <p className="text-sm text-gray-700">
            {student.format === 'online'
              ? '비대면(온라인)'
              : student.format === 'offline'
              ? '대면'
              : '대면/비대면 모두 가능'}
            {student.region && (student.format === 'offline' || student.format === 'either') && (
              <span className="text-gray-500"> · {student.region}</span>
            )}
          </p>
        </div>

        {student.hourly_rate_min && student.hourly_rate_max && (
          <div className="mb-4">
            <h2 className="text-sm font-semibold mb-1">희망 시급</h2>
            <p className="text-sm text-gray-700">
              {student.hourly_rate_min}만원 ~ {student.hourly_rate_max}만원/시간
            </p>
          </div>
        )}

        <div className="border-t border-gray-100 pt-4 mt-2">
          <h2 className="text-sm font-semibold mb-2">학생 연락처</h2>
          {student.status === 'CLOSED' ? (
            <div className="text-xs text-gray-600 bg-gray-50 border border-dashed border-gray-200 rounded-md px-3 py-2">
              <p>
                이 요청은 <span className="font-semibold">마감되었습니다</span>. 마감된 요청의 연락처는 확인할 수 없습니다.
              </p>
            </div>
          ) : !isApprovedTeacher ? (
            <div className="text-xs text-gray-600 bg-gray-50 border border-dashed border-gray-200 rounded-md px-3 py-2">
              <p className="mb-1">
                학생의 이메일 및 카카오톡 정보는{' '}
                <span className="font-semibold">프로필이 검증된 선생님만</span> 확인할 수 있습니다.
              </p>
              <p>
                선생님이시라면 상단 메뉴의 로그인 버튼을 통해 로그인 후 다시 시도해 주세요.
              </p>
            </div>
          ) : !isRevealed && teacherProfile?.tier !== 'premium' ? (
            <div className="text-center bg-gray-50 border border-dashed border-gray-200 rounded-md px-3 py-3">
              <p className="text-xs text-gray-600 mb-3">
                연락처를 확인하면 무료 회원은 이번 달 열람 횟수 1회가 차감됩니다.
              </p>
              <Button
                onClick={handleReveal}
                loading={revealing}
                fullWidth
              >
                {revealing ? '확인 중...' : '연락처 확인하기'}
              </Button>
            </div>
          ) : (
            <div className="space-y-1 text-sm text-gray-800">
              {!contact ? (
                <p className="text-gray-500">연락처를 불러오는 중입니다…</p>
              ) : (
                <>
                  <p>
                    <span className="font-medium">이메일:</span>{' '}
                    <a href={`mailto:${contact.email}`} className="text-blue-600 hover:underline">
                      {contact.email}
                    </a>
                  </p>
                  {contact.kakao_contact && (
                    <p>
                      <span className="font-medium">카카오톡:</span>{' '}
                      <a
                        href={contact.kakao_contact.startsWith('http') ? contact.kakao_contact : undefined}
                        className="text-blue-600 hover:underline break-all"
                      >
                        {contact.kakao_contact}
                      </a>
                    </p>
                  )}
                </>
              )}
              <p className="text-xs text-gray-500 pt-1">
                위 연락처는 학생이 직접 입력한 정보이며, 연락 시 예의를 지켜주시고 스팸/광고성 메시지는 자제해 주세요.
              </p>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
