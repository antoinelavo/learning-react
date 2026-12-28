'use client';

import { useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { authFetch } from '@/lib/authFetch';
import { resizeImage } from '@/lib/resizeImage';
import { useAuth } from '@/contexts/AuthContext';
import PremiumListingOffer from '@/components/PremiumListingOffer';
import TierUpgradeOffer from '@/components/TierUpgradeOffer';
import TeacherCard from '@/components/TeacherCard';
import EmailNotificationToggle from '@/components/chat/EmailNotificationToggle.client';
import StudentHub from '@/components/dashboard/StudentHub.client';
// Marketplace tabs are hidden for now (re-enable the spots marked MARKETPLACE).
// import MyPurchases from '@/components/marketplace/MyPurchases.client';
// import SellerPanel from '@/components/marketplace/SellerPanel.client';
import { revealsRemaining } from '@/lib/reveal';
import { Input, Select, Textarea, Button, Badge, Card, Tabs, Notice, SkeletonGroup, Skeleton, cardClasses } from '@/components/ui';
import { logPaymentEvent } from '@/lib/paymentEvents';


const DEFAULT_PICTURE = 'https://ibmaster.antoinelavo.com/teachers/default.jpg';
// Same limits as /api/upload-profile-picture.
const PICTURE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const PICTURE_MAX_BYTES = 10 * 1024 * 1024;

export default function DashboardPage() {

  const router = useRouter();
  const { user, role, teacherStatus, loading: authLoading, signOut } = useAuth();
  const [teacher, setTeacher] = useState(null);
  const [subjectsList, setSubjectsList] = useState([]);
  const [statusInfo, setStatusInfo] = useState(null);
  const [quillReady, setQuillReady] = useState(false);
  // 'info' | 'pricing' — ?tab=pricing lets other pages (e.g. the student
  // board, when a free-tier teacher hits their reveal limit) deep-link
  // straight to the pricing tab.
  const [activeTab, setActiveTab] = useState('info');
  // Set true by the "플러스 알아보기" nudge button so the pricing tab, once
  // it mounts, scrolls straight to the TierUpgradeOffer card instead of
  // just landing at the top (grid order stays PremiumListingOffer-first).
  const [scrollToUpgrade, setScrollToUpgrade] = useState(false);
  const tierUpgradeRef = useRef(null);
  const hasResetScrollRef = useRef(false);

  // Step one of the payment funnel (/admin/sales): the pricing tab was opened.
  const approved = teacher?.status === 'approved';
  useEffect(() => {
    if (activeTab === 'pricing' && approved) logPaymentEvent('pricing_viewed');
  }, [activeTab, approved]);

  const formRef = useRef();

  const quillLongContainerRef = useRef(null);
  const quillExpContainerRef  = useRef(null);
  const quillLongInstanceRef  = useRef(null);
  const quillExpInstanceRef   = useRef(null);

  const [showDetails, setShowDetails] = useState(false);

  // New profile picture chosen in 내 정보; uploaded only on 저장하기.
  const [pictureFile, setPictureFile] = useState(null);
  const [picturePreview, setPicturePreview] = useState(null);
  const pictureInputRef = useRef(null);
  const [saving, setSaving] = useState(false);
  const [profileFailed, setProfileFailed] = useState(false);

  useEffect(() => {
    if (!picturePreview) return;
    return () => URL.revokeObjectURL(picturePreview);
  }, [picturePreview]);

  useEffect(() => {
    if (authLoading) return;

    if (!user) {
      router.push('/login');
      return;
    }

    // Admins don't have a teacher/student dashboard — send them to admin.
    if (role === 'admin') {
      router.replace('/admin');
      return;
    }

    // Teachers who haven't submitted a profile yet go to the apply page
    if (role === 'teacher' && !teacherStatus) {
      router.replace('/apply');
      return;
    }

    const loadTeacherProfile = async () => {
      if (role === 'teacher') {
        const { data: profile, error: teacherError } = await supabase
          .rpc('get_my_teacher_profile')
          .single();

        if (teacherError || !profile) {
          setProfileFailed(true);
          alert('선생님 정보를 불러오지 못했습니다.');
          return;
        }

        setTeacher(profile);
        updateStatus(profile.status);

        const { data: teachers, error: subjectsError } = await supabase
          .from('teachers')
          .select('subjects');

        if (subjectsError) {
          setSubjectsList([]);
        } else {
          const allSubjects = teachers?.flatMap((t) => t.subjects) || [];
          const uniqueSubjects = Array.from(new Set(allSubjects));
          setSubjectsList(uniqueSubjects.sort());
        }
      }
    };

    loadTeacherProfile();
  }, [authLoading, user, role, teacherStatus]);

  // Support deep-linking straight to the pricing tab (e.g. from the
  // student board when a free-tier teacher hits their reveal limit), and
  // keep it selected across the PortOne tier-upgrade redirect
  // (?tab=pricing&tier=success|failed).
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tab = params.get('tab');
    // MARKETPLACE: add 'sell' and 'purchases' back to this list to re-enable their deep links.
    if (['pricing'].includes(tab)) setActiveTab(tab);
  }, []);

  // The browser sometimes restores a scroll position left over from a
  // previous visit to this same URL (observed on mobile Safari after
  // navigating in via the menu's "내 정보" link) — this lands the page
  // already scrolled past the tab bar, hidden behind the sticky header.
  // Force back to the top exactly once, right when the real content first
  // mounts, without fighting the separate scroll-to-upgrade behavior below.
  useEffect(() => {
    if (teacher && !hasResetScrollRef.current) {
      hasResetScrollRef.current = true;
      window.scrollTo(0, 0);
    }
  }, [teacher]);

  useEffect(() => {
    if (activeTab === 'pricing' && scrollToUpgrade && tierUpgradeRef.current) {
      tierUpgradeRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setScrollToUpgrade(false);
    }
  }, [activeTab, scrollToUpgrade]);

  const refreshTeacherProfile = async () => {
    if (!user) return;
    const { data: profile } = await supabase.rpc('get_my_teacher_profile').single();
    if (profile) {
      setTeacher(profile);
      updateStatus(profile.status);
    }
  };

  const handlePictureChange = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!PICTURE_TYPES.includes(file.type) || file.size > PICTURE_MAX_BYTES) {
      alert('JPG, PNG, WEBP, GIF 파일만 올릴 수 있으며 최대 10MB까지 가능합니다.');
      return;
    }
    setPictureFile(file);
    setPicturePreview(URL.createObjectURL(file));
  };

  // Warm the Quill module cache as soon as the page mounts, in parallel
  // with the teacher-profile fetch below, so the actual init effect
  // usually finds it already loaded instead of visibly waiting on it.
  useEffect(() => {
    import('quill');
    import('quill/dist/quill.snow.css');
  }, []);

  // Two race conditions used to live here: (1) this only re-ran on
  // [teacher], so a teacher who deep-links straight to ?tab=pricing (the
  // 내 정보 tab's containers never mounted) would silently never get an
  // editor, with nothing retrying even after switching back to 내 정보;
  // (2) any later teacher refetch (e.g. refreshTeacherProfile after a
  // 플러스 purchase) re-ran this effect and called `new Quill(...)` again
  // on the same already-initialized container, corrupting it. Fixed by
  // keying off the container's own DOM state (Quill marks its root with
  // the `ql-container` class) rather than a ref that can go stale across
  // an info/pricing tab remount, and by re-checking after the async
  // import resolves in case the tab changed while it was in flight.
  useEffect(() => {
    if (!teacher || activeTab !== 'info') return;
    if (quillLongContainerRef.current?.classList.contains('ql-container')) return;

    let cancelled = false;

    const initQuill = async () => {
      const [{ default: Quill }] = await Promise.all([
        import('quill'),
        import('quill/dist/quill.snow.css'),
      ]);

      if (cancelled) return;
      if (!quillLongContainerRef.current || !quillExpContainerRef.current) return;
      if (quillLongContainerRef.current.classList.contains('ql-container')) return;

      const toolbar = [
        ['bold', 'italic', 'underline'],
        [{ list: 'ordered' }, { list: 'bullet' }],
        ['link'],
      ];

      quillLongInstanceRef.current = new Quill(quillLongContainerRef.current, {
        theme: 'snow',
        modules: { toolbar },
      });
      quillExpInstanceRef.current = new Quill(quillExpContainerRef.current, {
        theme: 'snow',
        modules: { toolbar },
      });

      // Preload saved HTML
      if (teacher.longintroduction) {
        const delta = quillLongInstanceRef.current.clipboard.convert({
          html: teacher.longintroduction,
        });
        quillLongInstanceRef.current.setContents(delta, 'silent');
      }
      if (teacher.experience) {
        const delta = quillExpInstanceRef.current.clipboard.convert({
          html: teacher.experience,
        });
        quillExpInstanceRef.current.setContents(delta, 'silent');
      }

      setQuillReady(true);
    };

    initQuill();

    return () => {
      cancelled = true;
    };
  }, [teacher, activeTab]);

  const updateStatus = (status) => {
    const statusMap = {
      pending: ['계정 상태: 검토 중 - 예상 소요 시간: 영업일 기준 3일', 'bg-yellow-100 text-yellow-700'],
      approved: ['계정 상태: 승인됨', 'bg-green-100 text-green-700'],
      rejected: ['계정 상태: 반려됨', 'bg-red-100 text-red-700'],
    };
    const [text, classes] = statusMap[status] || ['계정 상태: 알 수 없음', 'bg-gray-100 text-gray-600'];
    setStatusInfo({ text, classes });
  };

  const handleLogout = async () => {
    await signOut();
    alert('로그아웃되었습니다.');
    router.push('/find');
  };

  const handleDelete = async () => {
    const confirm = window.confirm('정말로 탈퇴하시겠습니까? 계정을 삭제하면 되돌릴 수 없습니다.');
    if (!confirm || !user) return;

    await supabase
      .from('users')
      .update({ status: 'deleted', deleted_at: new Date().toISOString() })
      .eq('id', user.id);

    await supabase.auth.signOut();
    alert('회원 탈퇴가 완료되었습니다.');
    router.push('/login');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!user || !teacher || !quillReady || saving) return;

    const form = formRef.current;
    setSaving(true);
    try {
      let profilePictureUrl = null;
      if (pictureFile) {
        const uploadForm = new FormData();
        // Shrink first: Vercel rejects request bodies over 4.5MB (413).
        const toUpload = await resizeImage(pictureFile).catch(() => pictureFile);
        uploadForm.append('file', toUpload);
        let uploadRes;
        try {
          uploadRes = await authFetch('/api/upload-profile-picture', {
            method: 'POST',
            body: uploadForm,
          });
        } catch (err) {
          console.error('Profile picture upload request failed', err);
          alert(`프로필 사진 업로드가 실패하였습니다.\n\n[디버그] 요청 실패: ${err?.message || err}`);
          return;
        }
        // TEMP debug: show why an upload failed (status + server error).
        // Non-JSON bodies (e.g. Vercel's 413 for bodies over 4.5MB) are shown as text.
        const raw = await uploadRes.text().catch(() => '');
        let uploaded = null;
        try { uploaded = JSON.parse(raw); } catch {}
        if (!uploadRes.ok || !uploaded?.url) {
          const reason = uploaded
            ? [uploaded.error, uploaded.detail].filter(Boolean).join(' - ')
            : raw.slice(0, 200);
          console.error('Profile picture upload failed', uploadRes.status, raw);
          alert(
            '프로필 사진 업로드가 실패하였습니다. 파일 크기가 10MB 이하인지 확인해주세요.\n\n' +
            `[디버그] ${uploadRes.status} ${reason || '(응답 없음)'}`
          );
          return;
        }
        profilePictureUrl = uploaded.url;
      }

      const updated = {
        name: form.name.value,
        extra_subject: form['extra-subject'].value,
        preferred_lesson_time: form.preferred_lesson_time.value,
        school: form.school.value,
        student_id_number: form.student_id_number.value.trim(),
        age: Number(form.age.value) || null,
        gender: form.gender.value,
        shortintroduction: form.shortintroduction.value,
        contact_information: form.contact_information.value,
        lesson_type: [...form.querySelectorAll('input[name="lesson_type"]:checked')].map((cb) => cb.value),
        subjects: [...form.querySelectorAll('input[name="subjects"]:checked')].map((cb) => cb.value),
        IB: form.querySelector('input[name="ib_status"]:checked')?.value === 'O',
        longintroduction: quillLongInstanceRef.current.root.innerHTML,
        experience:       quillExpInstanceRef.current.root.innerHTML,
        rate: Number(form.rate.value) || null, 
        rate_description: form.rate_description.value,
        last_updated: new Date().toISOString(),
        status: 'pending',
      };
      if (profilePictureUrl) updated.profile_picture = profilePictureUrl;

      const { error } = await supabase
        .from('teachers')
        .update(updated)
        .eq('user_id', user.id);

      if (error) {
        alert('저장에 실패했습니다.');
      } else {
        setPictureFile(null);
        setPicturePreview(null);
        await refreshTeacherProfile();
        alert('저장되었습니다!');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-[1025px] mx-auto pt-4 pb-12 px-4 min-h-screen">

      {(authLoading || (role === 'teacher' && !teacher && !profileFailed)) && (
        <SkeletonGroup className="max-w-3xl mx-auto space-y-4">
          <Skeleton className="h-12 rounded-xl" />
          <div className={cardClasses({ padding: 'lg' })}>
            <Skeleton className="h-7 w-40 mb-4" />
            <Skeleton className="h-4 w-56 max-w-full mb-4" />
            <Skeleton className="h-11 w-32 rounded-xl" />
          </div>
          <div className={cardClasses({ padding: 'lg' })}>
            <Skeleton className="h-5 w-32 mb-4" />
            <Skeleton className="h-11 w-full rounded-xl mb-3 bg-gray-100" />
            <Skeleton className="h-11 w-full rounded-xl bg-gray-100" />
          </div>
        </SkeletonGroup>
      )}

      {/* Student Section */}
      {role === 'student' && user && (
        <StudentHub user={user} onLogout={handleLogout} onDelete={handleDelete} />
      )}

      {/* MARKETPLACE: to re-enable the student 내 구매 tab, replace the StudentHub block above with:
      {role === 'student' && user && (
        <>
          <Tabs
            className="mb-6"
            value={activeTab === 'purchases' ? 'purchases' : 'info'}
            onChange={setActiveTab}
            tabs={[
              { value: 'info', label: '내 정보' },
              { value: 'purchases', label: '내 구매' },
            ]}
          />
          {activeTab === 'purchases' ? (
            <MyPurchases />
          ) : (
            <StudentHub user={user} onLogout={handleLogout} onDelete={handleDelete} />
          )}
        </>
      )}
      */}



      {/* Teacher Section */}
          
      {role === 'teacher' && teacher && (
        <>
        {/* Tabs — mobile-friendly: full-width, evenly split buttons rather
            than a horizontal scroller, since there are only two. Not
            sticky: the site's own header is already sticky at top:0, and
            stacking another sticky bar there would hide it behind that
            header on scroll. */}
        <Tabs
          className="mb-6"
          value={activeTab}
          onChange={setActiveTab}
          tabs={[
            { value: 'info', label: '내 정보' },
            { value: 'pricing', label: '더 많은 학생 만나기' },
            // MARKETPLACE: re-enable these two tabs.
            // { value: 'sell', label: '자료 판매' },
            // { value: 'purchases', label: '내 구매' },
          ]}
        />

      {activeTab === 'info' && (
        <>
        {/* Basic Header */}
        <Card padding="lg" className="flex flex-col">
          <div className="flex items-center gap-2 mb-3">
            <h1 className="text-2xl font-bold m-0">계정 정보</h1>
            <Badge color={teacher.tier === 'premium' ? 'blue' : 'gray'}>
              {teacher.tier === 'premium' ? '플러스 회원' : '무료 회원'}
            </Badge>
          </div>
          {user && <p className="font-medium mb-3">계정 아이디: {user.email}</p>}

          {role === 'teacher' && teacher && statusInfo && (
            <div>
              <div
                className={`inline-flex items-center gap-2 px-4 py-3 rounded-xl text-sm font-semibold w-fit ${statusInfo.classes}`}
              >
                <span className="w-2 h-2 rounded-full bg-current inline-block"></span>
                {statusInfo.text}
              </div>
              {teacher.status === 'pending' && (
                <p className="text-xs text-gray-400 mt-2">
                  (한 번 승인된 적이 있는 회원은 3일 이내로 빠르게 재검토됩니다)
                </p>
              )}
            </div>
          )}

          {teacher.status === 'approved' && teacher.tier !== 'premium' && (
            <Notice color="blue" className="mt-3">
              <p className="text-sm font-semibold text-gray-900 m-0">
                {revealsRemaining(teacher) > 0
                  ? `이번 달 연락처 열람이 ${revealsRemaining(teacher)}번 남았어요`
                  : '이번 달 무료 열람을 모두 사용했어요'}
              </p>
              <p className="text-xs text-gray-500 mt-1 mb-3">플러스 회원은 무제한으로 열람할 수 있어요</p>
              <Button
                onClick={() => {
                  setActiveTab('pricing');
                  setScrollToUpgrade(true);
                }}
                className="w-full sm:w-auto"
              >
                플러스 알아보기
              </Button>
            </Notice>
          )}

          <div className="mt-3">
            <EmailNotificationToggle userId={user.id} />
          </div>

          {teacher.status === 'pending' && (
            <Card className="mt-6 text-center">
            <h2 className="text-2xl font-bold mb-4">프로필 검토 중입니다</h2>
            <p className="text-gray-600 mb-4">영업일 기준 3일 이내로 프로필 검토가 완료됩니다.</p>
            </Card>
          )}

        </Card>
        
        {/* Edit Profile */}
              <Card as="form" padding="lg" ref={formRef} onSubmit={handleSubmit} className="space-y-4 mt-6">
                <h2 className="text-center">프로필 편집하기</h2>
                <br></br>
                  <p className="text-sm mt-4">※ 정보 수정을 원하시면 아래 정보를 수정 후 <strong>저장하기</strong>를 눌러주세요.</p>
                  <p className="text-sm">※※ 수정 후에는 검토가 진행되어야 다시 사이트에 노출됩니다.</p>
                
                <div>
                  <label className="block font-medium">프로필 사진</label>
                  <div className="flex items-center gap-4 mt-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={picturePreview || teacher.profile_picture || DEFAULT_PICTURE}
                      alt="프로필 사진"
                      className="w-20 h-20 md:w-32 md:h-32 rounded-xl object-cover bg-gray-100 shrink-0"
                    />
                    <div>
                      <Button type="button" variant="secondary" onClick={() => pictureInputRef.current?.click()}>
                        사진 변경
                      </Button>
                      <p className="text-xs text-gray-500 mt-2">JPG, PNG, WEBP, GIF · 최대 10MB</p>
                      {pictureFile && (
                        <p className="text-xs text-gray-500 mt-1">저장하기를 눌러야 사진이 변경됩니다.</p>
                      )}
                    </div>
                    <input
                      ref={pictureInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      onChange={handlePictureChange}
                      className="hidden"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-medium">사이트 기재용 이름 *</label>
                  <Input name="name" type="text" defaultValue={teacher.name} required className="mt-2" />
                </div>

                <div>
                  <label className="block font-medium">수업 과목 *</label>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                    {subjectsList.map((subject) => (
                      <label key={subject} className="flex items-center gap-1">
                        <input type="checkbox" name="subjects" value={subject} defaultChecked={teacher.subjects?.includes(subject)} />
                        {subject}
                      </label>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block font-medium">기타 과목</label>
                  <Input name="extra-subject" type="text" defaultValue={teacher.extra_subject} className="mt-2" />
                </div>

                <div>
                  <label className="block font-medium">수업 방식 *</label>
                  <div className="flex gap-4">
                    <label><input type="checkbox" name="lesson_type" value="비대면" defaultChecked={teacher.lesson_type?.includes('비대면')} /> 비대면</label>
                    <label><input type="checkbox" name="lesson_type" value="대면" defaultChecked={teacher.lesson_type?.includes('대면')} /> 대면</label>
                  </div>
                </div>

                <div>
                  <label className="block font-medium">IB 이수 여부 *</label>
                  <div className="flex gap-4">
                    <label><input type="radio" name="ib_status" value="O" defaultChecked={teacher.IB === true} /> O</label>
                    <label><input type="radio" name="ib_status" value="X" defaultChecked={teacher.IB === false} /> X</label>
                  </div>
                </div>

                <div>
                  <label className="block font-medium">선호 수업 시간 *</label>
                  <Input name="preferred_lesson_time" type="text" defaultValue={teacher.preferred_lesson_time} required className="mt-2" />
                </div>

                <div>
                  <label className="block font-medium">학력 / 학과 *</label>
                  <Input name="school" type="text" defaultValue={teacher.school} required className="mt-2" />
                </div>

                <div>
                  <label className="block font-medium">학번 (입학년도) *</label>
                  <Input name="student_id_number" type="text" defaultValue={teacher.student_id_number} placeholder="예: 21, 23" required pattern=".*\S.*" title="학번을 입력해주세요." className="mt-2" />
                </div>

                <div>
                  <label className="block font-medium">나이 (선택)</label>
                  <Input name="age" type="number" defaultValue={teacher.age} className="mt-2" />
                </div>

                <div>
                  <label className="block font-medium">성별 *</label>
                  <Select name="gender" defaultValue={teacher.gender || ''} required className="mt-2">
                    <option value="">성별 고르기</option>
                    <option value="남">남</option>
                    <option value="여">여</option>
                  </Select>
                </div>

                <div>
                  <label className="block font-medium">한줄소개 *</label>
                  <Textarea name="shortintroduction" maxLength={50} defaultValue={teacher.shortintroduction} required className="mt-2"></Textarea>
                </div>

                <div>
                  <label className="block font-medium">소개 *</label>
                  <div
                    ref={quillLongContainerRef}
                    className="bg-white min-h-[150px]"
                  />
                </div>

                <div>
                  <label className="block font-medium">경력 *</label>
                  <div
                    ref={quillExpContainerRef}
                    className="bg-white min-h-[150px]"
                  />
                </div>

                <div>
                  <label className="block font-medium">수업료 (시급, 단위는 만 원) *</label>
                  <Input name="rate" type="number" defaultValue={teacher.rate} className="mt-2" />
                </div>

                <div>
                  <label className="block font-medium">수업료 관련 설명 (선택)</label>
                  <Input name="rate_description" type="text" defaultValue={teacher.rate_description} className="mt-2" />
                </div>

                <div>
                  <label className="block font-medium">이메일 주소 / 연락처 *</label>
                  <Input name="contact_information" type="text" defaultValue={teacher.contact_information} required className="mt-2" />
                </div>

                <Button type="submit" className="mx-auto" loading={saving}>{saving ? '저장 중...' : '저장하기'}</Button>
              </Card>
                        <div className="mt-8 flex gap-4 w-full">
            <Button onClick={handleLogout} variant="secondary" className="w-1/2">로그아웃</Button>
            <Button onClick={handleDelete} variant="danger" className="w-1/2">탈퇴하기</Button>
          </div>
        </>
      )}

      {activeTab === 'pricing' && (
        teacher.status !== 'approved' ? (
          <Card className="text-center text-gray-600">
            프로필 승인 완료 후 이용할 수 있습니다.
          </Card>
        ) : (
          <div>
            <div className="flex items-center gap-2 mb-4">
              <h2 className="text-lg font-bold m-0">더 많은 학생 만나기</h2>
              <Badge color={teacher.tier === 'premium' ? 'blue' : 'gray'}>
                {teacher.tier === 'premium' ? '플러스 회원' : '무료 회원'}
              </Badge>
            </div>

            {/* Both products shown fully expanded, stacked top-down — no
                accordion/tab gating a teacher's awareness of what's on
                offer, only the checkout steps themselves require a click. */}
            <div className="grid grid-cols-1 gap-6 items-start">
              <PremiumListingOffer teacher={teacher} />
              <div ref={tierUpgradeRef} className="scroll-mt-24">
                <TierUpgradeOffer teacher={teacher} onUpgraded={refreshTeacherProfile} />
              </div>
            </div>
          </div>
        )
      )}

      {/* MARKETPLACE: re-enable the two panels.
      {activeTab === 'sell' && <SellerPanel />}
      {activeTab === 'purchases' && <MyPurchases />}
      */}
        </>
      )}


    </div>
  );
}