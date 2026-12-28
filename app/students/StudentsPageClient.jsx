'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import RequestBoardHeader from '@/components/RequestBoardHeader';
import RequestListSkeleton from '@/components/RequestListSkeleton';
import NewsletterPopup from '@/components/NewsletterPopup';
import { revealStudentJob, getRevealedStudentJobIds, revealsRemaining, getStudentJobContact } from '@/lib/reveal';
import { STUDENT_JOB_PUBLIC_COLUMNS, hashPassword } from '@/lib/requestColumns';
import { Input, Button, buttonClasses, choiceClasses, cardClasses, Badge, Notice } from '@/components/ui';

export default function StudentsPageClient() {
  const router = useRouter();
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [expandedStudentId, setExpandedStudentId] = useState(null);
  const { user, role, teacherStatus } = useAuth();
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [editingStudentId, setEditingStudentId] = useState(null);
  const [passwordInput, setPasswordInput] = useState('');
  const [passwordVerified, setPasswordVerified] = useState(false);
  // Hash of the verified edit password, sent with each edit RPC.
  const [verifiedHash, setVerifiedHash] = useState(null);
  const [newStatus, setNewStatus] = useState('OPEN');
  const [modalError, setModalError] = useState('');
  const [saving, setSaving] = useState(false);
  const [showFeedbackQuestion, setShowFeedbackQuestion] = useState(false);
  const [foundTeacher, setFoundTeacher] = useState(null);
  const [viewedListings, setViewedListings] = useState(new Set());

  // Reveal-gating state (student_jobs contact info) — see lib/reveal.js.
  const [teacherProfile, setTeacherProfile] = useState(null);
  const [revealedIds, setRevealedIds] = useState(new Set());
  const [revealingId, setRevealingId] = useState(null);
  // Contact info per revealed request id, loaded on demand.
  const [contacts, setContacts] = useState({});

  // Load contact info for the expanded request once it's revealed.
  useEffect(() => {
    const id = expandedStudentId;
    if (!id || !revealedIds.has(id) || contacts[id]) return;
    getStudentJobContact(id)
      .then((contact) => {
        if (contact) setContacts((prev) => ({ ...prev, [id]: contact }));
      })
      .catch((err) => console.error('Error loading contact:', err));
  }, [expandedStudentId, revealedIds, contacts]);

  useEffect(() => {
    async function loadTeacherRevealState() {
      if (!(role === 'teacher' && teacherStatus === 'approved' && user)) return;

      const { data: profile } = await supabase
        .from('teachers')
        .select('id, tier, reveal_count, reveal_reset_at')
        .eq('user_id', user.id)
        .single();
      if (!profile) return;
      setTeacherProfile(profile);

      try {
        setRevealedIds(await getRevealedStudentJobIds(profile.id));
      } catch (err) {
        console.error('Error loading revealed requests:', err);
      }
    }
    loadTeacherRevealState();
  }, [role, teacherStatus, user]);

  const refreshTeacherProfile = async () => {
    if (!user) return;
    const { data: profile } = await supabase
      .from('teachers')
      .select('id, tier, reveal_count, reveal_reset_at')
      .eq('user_id', user.id)
      .single();
    if (profile) setTeacherProfile(profile);
  };

  const handleReveal = async (studentId) => {
    if (!teacherProfile || revealingId) return;
    setRevealingId(studentId);
    try {
      const result = await revealStudentJob(teacherProfile.id, studentId);
      if (result.revealed) {
        setRevealedIds((prev) => new Set(prev).add(studentId));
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
      setRevealingId(null);
    }
  };

  useEffect(() => {
    async function loadStudents() {
      setLoading(true);
      setError('');

      const { data, error: dbError } = await supabase
        .from('student_jobs')
        .select(STUDENT_JOB_PUBLIC_COLUMNS)
        .order('created_at', { ascending: false });

      // Sort OPEN listings before CLOSED, then by creation date
      const sortedData = data?.sort((a, b) => {
        if (a.status === b.status) return 0;
        return a.status === 'OPEN' ? -1 : 1;
      });

      // Hide requests older than 1 month
      const oneMonthAgo = new Date();
      oneMonthAgo.setMonth(oneMonthAgo.getMonth() - 1);
      const recentData = sortedData?.filter(
        (s) => new Date(s.created_at) >= oneMonthAgo
      );

      if (dbError) {
        console.error('Error loading students:', dbError);
        // #region agent log
        fetch('http://127.0.0.1:7242/ingest/a043678d-a737-45f3-96e4-d25e57b0c2af', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            runId: 'students_run1',
            hypothesisId: 'H1',
            location: 'app/students/StudentsPageClient.jsx:loadStudents',
            message: 'Supabase loadStudents error',
            data: {
              hasError: true,
              errorMessage: dbError?.message ?? null,
              errorCode: dbError?.code ?? null,
            },
            timestamp: Date.now(),
          }),
        }).catch(() => {});
        // #endregion
        setError('학생 요청을 불러오는 중 오류가 발생했습니다. 잠시 후 다시 시도해주세요.');
        setLoading(false);
        return;
      }

      // #region agent log
      fetch('http://127.0.0.1:7242/ingest/a043678d-a737-45f3-96e4-d25e57b0c2af', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          runId: 'students_run1',
          hypothesisId: 'H2',
          location: 'app/students/StudentsPageClient.jsx:loadStudents',
          message: 'Supabase loadStudents success',
          data: {
            count: Array.isArray(data) ? data.length : null,
          },
          timestamp: Date.now(),
        }),
      }).catch(() => {});
      // #endregion

      setStudents(recentData || []);
      setLoading(false);
    }

    loadStudents();
  }, []);

  // role and teacherStatus now come from useAuth() context

  const toggleStudentExpansion = async (studentId) => {
    const willExpand = expandedStudentId !== studentId;
    setExpandedStudentId(willExpand ? studentId : null);

    // Track view if expanding and user is approved teacher and hasn't viewed this listing yet
    if (willExpand && role === 'teacher' && teacherStatus === 'approved' && !viewedListings.has(studentId)) {
      try {
        if (!user) return;

        // Try to insert view record (will fail silently if already exists due to UNIQUE constraint)
        const { error: viewError } = await supabase
          .from('student_job_views')
          .insert({
            student_job_id: studentId,
            teacher_user_id: user.id,
          });

        // If insert succeeded (no error or duplicate error), increment the count
        if (!viewError || viewError.code === '23505') { // 23505 = unique violation
          // Only increment if this is a new view (no error)
          if (!viewError) {
            await supabase.rpc('increment_views_count', { job_id: studentId });
          }
          // Mark as viewed in local state
          setViewedListings(prev => new Set(prev).add(studentId));
        }
      } catch (err) {
        console.error('Error tracking view:', err);
        // Fail silently - don't disrupt user experience
      }
    }

    // Plus (premium) teachers see contact info immediately, no click
    // required — still log the reveal in the background (unawaited) so
    // teacher_revealed_requests stays accurate for audit purposes.
    if (
      willExpand &&
      teacherProfile?.tier === 'premium' &&
      !revealedIds.has(studentId)
    ) {
      revealStudentJob(teacherProfile.id, studentId)
        .then((result) => {
          if (result.revealed) {
            setRevealedIds((prev) => new Set(prev).add(studentId));
          }
        })
        .catch((err) => console.error('Error auto-revealing for plus tier:', err));
    }
  };

  async function handleVerifyPassword() {
    if (!passwordInput.trim()) {
      setModalError('비밀번호를 입력해 주세요.');
      return;
    }

    const student = students.find(s => s.id === editingStudentId);
    if (!student) {
      setModalError('비밀번호를 확인할 수 없습니다.');
      return;
    }

    const enteredHash = await hashPassword(passwordInput.trim());

    // Checked server-side; returns no row on a wrong password.
    const { data: match, error: verifyError } = await supabase
      .rpc('get_student_job_for_edit', { p_id: editingStudentId, p_password_hash: enteredHash })
      .maybeSingle();

    if (verifyError) {
      console.error('Error verifying password:', verifyError);
      setModalError('오류가 발생했습니다. 잠시 후 다시 시도해주세요.');
      return;
    }
    if (!match) {
      setModalError('비밀번호가 올바르지 않습니다.');
      return;
    }

    // Password verified - transform modal
    setVerifiedHash(enteredHash);
    setPasswordVerified(true);
    setNewStatus(student.status);
    setModalError('');
  }

  async function handleSaveStatus() {
    setSaving(true);
    setModalError('');

    const student = students.find(s => s.id === editingStudentId);
    const isChangingToClosed = student?.status === 'OPEN' && newStatus === 'CLOSED';

    try {
      const { data: updated, error: updateError } = await supabase.rpc('update_student_job_with_password', {
        p_id: editingStudentId,
        p_password_hash: verifiedHash,
        p_changes: { status: newStatus },
      });

      if (updateError || !updated) {
        console.error('Error updating status:', updateError);
        setModalError('오류가 발생했습니다. 잠시 후 다시 시도해주세요.');
        setSaving(false);
        return;
      }

      // Update local state
      setStudents(prev =>
        prev.map(s => s.id === editingStudentId ? { ...s, status: newStatus } : s)
      );

      setSaving(false);

      // If changing to CLOSED, show feedback question
      if (isChangingToClosed) {
        setPasswordVerified(false);
        setShowFeedbackQuestion(true);
      } else {
        closeModal();
      }
    } catch (err) {
      console.error('Error updating status:', err);
      setModalError('오류가 발생했습니다. 잠시 후 다시 시도해주세요.');
      setSaving(false);
    }
  }

  async function handleFeedbackSubmit(answer) {
    try {
      const { error: updateError } = await supabase.rpc('update_student_job_with_password', {
        p_id: editingStudentId,
        p_password_hash: verifiedHash,
        p_changes: { found_teacher_through_platform: answer },
      });

      if (updateError) {
        console.error('Error saving feedback:', updateError);
        // Fail silently - don't disrupt user flow
      }

      // Update local state
      setStudents(prev =>
        prev.map(s => s.id === editingStudentId ? { ...s, found_teacher_through_platform: answer } : s)
      );
    } catch (err) {
      console.error('Error saving feedback:', err);
      // Fail silently
    }

    closeModal();
  }

  function closeModal() {
    setShowPasswordModal(false);
    setPasswordInput('');
    setEditingStudentId(null);
    setPasswordVerified(false);
    setVerifiedHash(null);
    setNewStatus('OPEN');
    setModalError('');
    setShowFeedbackQuestion(false);
    setFoundTeacher(null);
  }

  return (
    <main className="max-w-4xl mx-auto px-4 py-8 mb-[50dvh]">
      <RequestBoardHeader
        title="학생 게시판"
        description="학생/학부모님께서 올린 수업 요청글을 확인하고 직접 연락해 보세요."
        writeHref="/students/new"
        writeLabel="수업 요청글 작성하기"
      >
        {teacherProfile && teacherProfile.tier !== 'premium' && (
          <p className="text-xs mt-2 mb-0">
            <Badge color="blue">
              이번 달 연락처 열람 {revealsRemaining(teacherProfile)}/2회 남음
            </Badge>
          </p>
        )}
      </RequestBoardHeader>

      <section>
        <div className="flex items-baseline justify-between mb-3">
          <h2 className="text-lg font-semibold">최근 학생 요청</h2>
          <span className="text-xs text-gray-500">최근 1개월 · 총 {loading ? '-' : students.length}건</span>
        </div>

        {error && (
          <Notice color="red" compact className="mb-3">
            {error}
          </Notice>
        )}

        {loading ? (
          <RequestListSkeleton />
        ) : students.length === 0 ? (
          <p className="text-sm text-gray-600">
            아직 등록된 학생 요청이 없습니다.
          </p>
        ) : (
          <div className="space-y-3">
            {students.map(student => {
              const isExpanded = expandedStudentId === student.id;
              const isApprovedTeacher = role === 'teacher' && teacherStatus === 'approved';
              const isRevealed = revealedIds.has(student.id);
              const contact = contacts[student.id];

              return (
                <div
                  key={student.id}
                  className={cardClasses({ className: 'overflow-hidden transition-shadow hover:shadow-md' })}
                >
                  <button
                    onClick={() => toggleStudentExpansion(student.id)}
                    className="w-full text-left p-4 hover:bg-gray-50 transition"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <h3 className="text-sm sm:text-base font-semibold line-clamp-1">
                        {Array.isArray(student.title) ? student.title.join(' · ') : student.title}
                      </h3>
                      <div className="flex items-center gap-2 shrink-0">
                        {student.status === 'OPEN' ? (
                          <Badge color="green" className="animate-pulse shadow-sm shadow-green-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-green-500" />
                            모집중
                          </Badge>
                        ) : (
                          <Badge color="gray">
                            마감
                          </Badge>
                        )}
                        <svg
                          className={`w-5 h-5 text-gray-400 transition-transform ${
                            isExpanded ? 'rotate-180' : ''
                          }`}
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M19 9l-7 7-7-7"
                          />
                        </svg>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2 mt-2">
                      {/* Subject pills */}
                      {student.subject && student.subject.split(', ').map((subj, idx) => (
                        <Badge color="blue" key={idx}>
                          {subj}
                        </Badge>
                      ))}

                      {/* Level pill */}
                      {student.level && (
                        <Badge color="gray">
                          {student.level}
                        </Badge>
                      )}

                      {/* Hourly rate pill */}
                      {student.hourly_rate_min && student.hourly_rate_max && (
                        <Badge color="blue">
                          {student.hourly_rate_min}-{student.hourly_rate_max}만원/시간
                        </Badge>
                      )}

                      {/* Format pill */}
                      <Badge color="gray">
                        {student.format === 'online'
                          ? '온라인'
                          : student.format === 'offline'
                          ? `대면${student.region ? ` · ${student.region}` : ''}`
                          : `대면/온라인${student.region ? ` · ${student.region}` : ''}`}
                      </Badge>
                    </div>
                    {student.created_at && (
                      <p className="text-xs text-gray-400 mt-2">
                        등록일: {new Date(student.created_at).toLocaleDateString('ko-KR', {
                          year: 'numeric',
                          month: 'long',
                          day: 'numeric',
                        })}
                      </p>
                    )}
                  </button>

                  {isExpanded && (
                    <div className="border-t border-gray-200 bg-gray-50 p-4 space-y-4">
                      <div>
                        <h4 className="text-sm font-semibold mb-1">요청 내용</h4>
                        <p className="whitespace-pre-wrap text-sm text-gray-500">
                          {student.description}
                        </p>
                      </div>

                      <div>
                        <h4 className="text-sm font-semibold mb-1">수업 방식</h4>
                        <p className="text-sm text-gray-500">
                          {student.format === 'online'
                            ? '온라인'
                            : student.format === 'offline'
                            ? '대면'
                            : '대면/온라인 모두 가능'}
                          {student.region && (student.format === 'offline' || student.format === 'either') && (
                            <span className="text-gray-500"> · {student.region}</span>
                          )}
                        </p>
                      </div>

                      {student.hourly_rate_min && student.hourly_rate_max && (
                        <div>
                          <h4 className="text-sm font-semibold mb-1">희망 시급</h4>
                          <p className="text-sm text-gray-500">
                            {student.hourly_rate_min}만원 ~ {student.hourly_rate_max}만원/시간
                          </p>
                        </div>
                      )}

                      <div className="border-t border-gray-200 pt-4">
                        <h4 className="text-sm font-semibold mb-2">학생 연락처</h4>
                        {student.status === 'CLOSED' ? (
                          <div className="bg-white border border-dashed border-gray-300 rounded-md px-4 py-3">
                            <p className="text-sm text-gray-600 text-center mb-0">
                              이 요청은 <span className="font-bold text-gray-700">마감되었습니다</span>. 마감된 요청의 연락처는 확인할 수 없습니다.
                            </p>
                          </div>
                        ) : !isApprovedTeacher ? (
                          <div className="bg-white border border-dashed border-gray-300 rounded-md px-4 py-3">
                            <p className="text-sm text-gray-600 text-center mb-0">
                              학생의 연락처는{' '}
                              <span className="font-bold text-blue-700">프로필이 검증된 선생님만</span> 확인할 수 있습니다.
                            </p>
                            <a
                              href="/apply"
                              className={buttonClasses({ fullWidth: true, className: 'mt-3' })}
                            >
                              선생님으로 등록하기
                            </a>
                          </div>
                        ) : !isRevealed && teacherProfile?.tier !== 'premium' ? (
                          <div className="bg-white border border-dashed border-gray-300 rounded-md px-4 py-3 text-center">
                            <p className="text-sm text-gray-600 mb-3">
                              연락처를 확인하면 무료 회원은 이번 달 열람 횟수 1회가 차감됩니다.
                            </p>
                            <Button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleReveal(student.id);
                              }}
                              loading={revealingId === student.id}
                              fullWidth
                            >
                              {revealingId === student.id ? '확인 중...' : '연락처 확인하기'}
                            </Button>
                          </div>
                        ) : (
                          <div className="space-y-1 text-sm text-gray-800 rounded-md p-3">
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
                              위 연락처는 학생이 직접 입력한 정보이며, 연락 시 예의를 지켜주시고 스팸/광고성 메시지는 자제해 주세요. 학생분께서 신고시, 계정 이용에 제한이 있을 수 있습니다. 
                            </p>
                          </div>
                        )}
                      </div>

                      {/* Edit button */}
                      <div className="border-t border-gray-200 pt-4 mt-4">
                        <Button
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingStudentId(student.id);
                            setShowPasswordModal(true);
                          }}
                          variant="secondary" fullWidth
                        >
                          이 글 편집하기
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Password Modal */}
      {showPasswordModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-black bg-opacity-50"
            onClick={closeModal}
          />

          {/* Modal */}
          <div className="relative bg-white rounded-2xl shadow-xl p-6 w-full max-w-md mx-4">
            {/* Close button */}
            <button
              onClick={closeModal}
              className="absolute top-4 right-4 text-gray-400 hover:text-gray-600"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>

            {showFeedbackQuestion ? (
              /* Feedback Question Step */
              <>
                <h3 className="text-lg font-semibold mb-4">과외 선생님을 찾으셨나요?</h3>
                <p className="text-sm text-gray-600 mb-4">
                  저희 플랫폼을 통해 과외 선생님을 찾으셨다면 알려주세요!
                </p>

                <div className="space-y-2 mb-4">
                  <button
                    type="button"
                    onClick={() => handleFeedbackSubmit(true)}
                    className={choiceClasses({ className: 'w-full px-4 py-3 hover:border-blue-500 hover:bg-blue-50' })}
                  >
                    <span className="font-medium">네, 찾았어요!</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleFeedbackSubmit(false)}
                    className={choiceClasses({ className: 'w-full px-4 py-3' })}
                  >
                    <span className="font-medium">아니요</span>
                  </button>
                </div>

                <Button
                  onClick={closeModal}
                  variant="ghost" fullWidth
                >
                  건너뛰기
                </Button>
              </>
            ) : !passwordVerified ? (
              /* Password Entry Step */
              <>
                <h3 className="text-lg font-semibold mb-4">비밀번호 입력</h3>
                <p className="text-sm text-gray-600 mb-4">
                  이 글을 수정하려면 작성 시 설정한 비밀번호를 입력해주세요.
                </p>

                {modalError && (
                  <Notice color="red" compact className="mb-3">
                    {modalError}
                  </Notice>
                )}

                <Input
                  type="password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="비밀번호"
                  className="mb-4"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      handleVerifyPassword();
                    }
                  }}
                />

                <div className="flex gap-2">
                  <Button
                    onClick={closeModal}
                    variant="secondary" className="flex-1"
                  >
                    취소
                  </Button>
                  <Button
                    onClick={handleVerifyPassword}
                    className="flex-1"
                  >
                    확인
                  </Button>
                </div>
              </>
            ) : (
              /* Status Edit Step */
              <>
                <h3 className="text-lg font-semibold mb-4">상태 변경</h3>

                {modalError && (
                  <Notice color="red" compact className="mb-3">
                    {modalError}
                  </Notice>
                )}

                <div className="mb-4">
                  <p className="text-sm text-gray-600 mb-3">모집 상태를 변경하세요:</p>
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => setNewStatus('OPEN')}
                      className={`w-full text-left px-4 py-3 rounded-xl border-2 transition ${
                        newStatus === 'OPEN'
                          ? 'border-green-500 bg-green-50'
                          : 'border-gray-200 bg-white hover:border-gray-300'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                          newStatus === 'OPEN' ? 'border-green-500' : 'border-gray-300'
                        }`}>
                          {newStatus === 'OPEN' && (
                            <div className="w-2 h-2 rounded-full bg-green-500" />
                          )}
                        </div>
                        <span className="font-medium">모집중</span>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewStatus('CLOSED')}
                      className={`w-full text-left px-4 py-3 rounded-xl border-2 transition ${
                        newStatus === 'CLOSED'
                          ? 'border-gray-500 bg-gray-50'
                          : 'border-gray-200 bg-white hover:border-gray-300'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                          newStatus === 'CLOSED' ? 'border-gray-500' : 'border-gray-300'
                        }`}>
                          {newStatus === 'CLOSED' && (
                            <div className="w-2 h-2 rounded-full bg-gray-500" />
                          )}
                        </div>
                        <span className="font-medium">마감</span>
                      </div>
                    </button>
                  </div>
                </div>

                <div className="flex gap-2">
                  <Button
                    onClick={closeModal}
                    disabled={saving}
                    variant="secondary" className="flex-1"
                  >
                    취소
                  </Button>
                  <Button
                    onClick={handleSaveStatus}
                    loading={saving}
                    className="flex-1"
                  >
                    {saving ? '저장 중...' : '저장하기'}
                  </Button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Newsletter Popup */}
      <NewsletterPopup />
    </main>
  );
}

