'use client';

import React, { useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '../../lib/supabase';
import { authFetch } from '@/lib/authFetch';
import { resizeImage } from '@/lib/resizeImage';
import { useForm } from 'react-hook-form';
import { Input, Select, Textarea, Button, cardClasses, SkeletonGroup, Skeleton } from '@/components/ui';

export default function ApplyPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [subjectsList, setSubjectsList] = useState([]);
  const [isTeacher, setIsTeacher] = useState(null);
  const longRef = useRef(null);
  const expRef  = useRef(null);
  const [quillReady, setQuillReady] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm({
    defaultValues: {
      subjects: [],
      lesson_type: [],
      referral_source: [],
      longintroduction: '',
      experience: '',
    },
  });

  useEffect(() => {
    const init = async () => {
           const { data: { session }, error: sessionError } = await supabase.auth.getSession();

      if (!session?.user) {
        alert('로그인이 필요합니다.');
        router.push('/login');
        return;
      }

      const userId = session.user.id;

        const { data: userData, error: roleError } = await supabase
        .from('users')
        .select('role')
        .eq('id', userId)
        .maybeSingle();

        if (roleError || !userData || String(userData.role).toLowerCase().trim() !== 'teacher') {
        setIsTeacher(false);
        setLoading(false);
        return;
        }

        else {
            setIsTeacher(true);
        }

      const { data: existingProfile, error: profileError } = await supabase
        .from('teachers')
        .select('id')
        .eq('user_id', userId)
        .maybeSingle();

      if (profileError) { /* profile check failed */ }

      if (existingProfile) {
        router.push('/dashboard');
        return;
      }

      const { data: teachers, error: subjectsError } = await supabase
        .from('teachers')
        .select('subjects');
      if (subjectsError) {
        setSubjectsList([]);
      } else {
        const allSubjects = teachers?.flatMap((t) => t.subjects) || [];
        const uniqueSubjects = Array.from(new Set(allSubjects)).sort();
        setSubjectsList(uniqueSubjects);
      }

      setLoading(false);
    };
    init();
  }, [router, setValue]);

  useEffect(() => {
   if (!loading && isTeacher === true && longRef.current && expRef.current) {
     const initQuill = async () => {
       const [{ default: Quill }] = await Promise.all([
         import('quill'),
         import('quill/dist/quill.snow.css'),
       ]);
       const toolbar = [
         ['bold', 'italic', 'underline'],
         [{ list: 'ordered' }, { list: 'bullet' }],
         ['link'],
       ];
       const longQ = new Quill(longRef.current, {
         theme: 'snow',
         modules: { toolbar },
       });
       longQ.on('text-change', () =>
         setValue('longintroduction', longQ.root.innerHTML, {
           shouldValidate: true,
         })
       );
       const expQ = new Quill(expRef.current, {
         theme: 'snow',
         modules: { toolbar },
       });
       expQ.on('text-change', () =>
         setValue('experience', expQ.root.innerHTML, {
           shouldValidate: true,
         })
       );
       setQuillReady(true);
     };
     initQuill();
   }
 }, [loading, isTeacher, setValue]);

  const onSubmit = async (formData) => {
    // Re-check session and user ID
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const userId = session.user.id;

    // Handle profile picture upload
    let profilePictureUrl = null;
    const file = formData.profile_picture?.[0];
    if (file) {
      const uploadForm = new FormData();
      // Shrink first: Vercel rejects request bodies over 4.5MB (413).
      const toUpload = await resizeImage(file).catch(() => file);
      uploadForm.append('file', toUpload);

      const uploadRes = await authFetch('/api/upload-profile-picture', {
        method: 'POST',
        body: uploadForm,
      });

      if (!uploadRes.ok) {
        alert('프로필 사진 업로드가 실패하였습니다. 파일 크기가 10MB 이하인지 확인해주세요.');
        return;
      }

      const { url } = await uploadRes.json();
      profilePictureUrl = url;
    }

    // Build payload
    const teacherData = {
      user_id: userId,
      name: formData.name.trim() || null,
      subjects: formData.subjects,
      extra_subject: formData.extra_subject?.trim() || null,
      lesson_type: formData.lesson_type,
      IB: formData.ib_status === 'O',
      preferred_lesson_time: formData.preferred_lesson_time || null,
      school: formData.school || null,
      student_id_number: formData.student_id_number.trim(),
      age: formData.age ? Number(formData.age) : null,
      gender: formData.gender || null,
      shortintroduction: formData.shortintroduction || null,
      longintroduction: formData.longintroduction || null,
      experience: formData.experience || null,
      email: formData.email.trim() || null,
      contact_information: formData.contact_information?.trim() || null,
      profile_picture:
        profilePictureUrl ||
        `${process.env.NEXT_PUBLIC_R2_PUBLIC_URL}/teachers/default.jpg`,
      referral_source: formData.referral_source,
      rate: formData.rate ? Number(formData.rate) : null, // ADDED
      rate_description: formData.rate_description?.trim() || null, // ADDED
      status: 'pending',
    };

    // Prevent duplicate names
    const { data: existingTeacher, error: fetchError } = await supabase
      .from('teachers')
      .select('id')
      .eq('name', teacherData.name)
      .single();
    if (fetchError && fetchError.code !== 'PGRST116') {
      alert('서버 오류가 발생했습니다. 다시 시도해주세요.');
      return;
    }
    if (existingTeacher) {
      alert(`"${teacherData.name}" 이름은 이미 등록되어 있습니다. 다른 이름을 사용해주세요.`);
      return;
    }

    // Insert record
    const { error: dbError } = await supabase.from('teachers').insert([teacherData]);
    if (dbError) {
      alert('제출 실패했습니다.');
    } else {
      // Approves the profile on the spot when it passes every rule (no
      // duplicate, complete, long intro, login email). Otherwise it stays
      // pending for review. A failure here never affects the submission.
      let autoApproved = false;
      try {
        const res = await authFetch('/api/teachers/auto-approve', { method: 'POST' });
        autoApproved = res.ok && (await res.json()).approved === true;
      } catch (autoApproveError) {
        console.error('auto-approve failed:', autoApproveError);
      }
      alert(
        autoApproved
          ? '성공적으로 제출되었습니다! 프로필이 승인되어 바로 게시되었습니다. 승인 안내 이메일을 확인해주세요. 계정 상태 조회 및 프로필 수정은 "내 정보" 페이지에서 확인하실 수 있습니다.'
          : '성공적으로 제출되었습니다! 검토 과정을 거친 후 프로필이 게시될 예정입니다. 프로필이 게시되기까지 영업일 기준 3일 정도 소요될 수 있습니다. 계정 상태 조회 및 프로필 수정은 "내 정보" 페이지에서 확인하실 수 있습니다.'
      );
      reset();
    }
  };

    if (loading) {
    return (
      <SkeletonGroup className={cardClasses({ className: 'mt-6 p-[1em] max-w-4xl mx-auto mb-[3em] min-h-[80dvh]' })}>
        <Skeleton className="h-8 w-3/4 max-w-sm mx-auto mb-3" />
        <Skeleton className="h-4 w-40 mx-auto mb-10 bg-gray-100" />
        <div className="space-y-10">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i}>
              <Skeleton className="h-4 w-32 mb-3" />
              <Skeleton className="h-10 w-full bg-gray-100" />
            </div>
          ))}
        </div>
      </SkeletonGroup>
    );
    }

    if (isTeacher === false) {
    return (
        <div className="text-center mt-20 text-black mb-[80dvh]">
        선생님 계정만 열람 가능합니다. 선생님 계정으로 로그인 해주세요. 
        <br></br>
        <br></br>
        <Button href="/logout" variant="secondary">
          로그아웃하기
        </Button>
        </div>

    );
    }

// (only when isTeacher === true do we fall through to render the form)

  return (
  <div className={cardClasses({ className: 'flex flex-col mt-6 p-[1em] max-w-4xl mx-auto mb-[3em]' })}>

    <div className="max-w-4xl mx-auto p-0 mb-[3em]">
      <h1 className="text-3xl font-bold mb-2 text-center">IB Master 선생님 지원하기</h1>
      <p className="text-sm text-gray-500 mb-6 text-center">* 표시는 필수 항목입니다.</p>
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-10">
        {/* 이름 */}
        <div>
          <label htmlFor="name" className="block font-medium">
            사이트 기재용 이름 *
          </label>
          <Input
            type="text"
            id="name"
            {...register('name', { required: true, maxLength: 10 })}
            placeholder="이름 혹은 아이디"
            className="mt-2"
          />
          {errors.name && (
            <p className="text-red-500 text-sm mt-1">이름을 입력해주세요 (최대 10자).</p>
          )}
        </div>

        {/* subjects */}
        <div>
          <span className="block font-medium mb-3">수업 과목 *</span>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
            {subjectsList.map((subject) => (
              <label key={subject} className="flex items-center gap-1">
                <input
                  type="checkbox"
                  value={subject}
                  {...register('subjects', { required: true })}
                  className="h-4 w-4"
                />
                <span className="text-sm">{subject}</span>
              </label>
            ))}
          </div>
          {errors.subjects && (
            <p className="text-red-500 text-sm mt-1">과목을 하나 이상 선택해주세요.</p>
          )}
        </div>

        {/* extra subject */}
        <div>
          <label htmlFor="extra_subject" className="block font-medium">
            위에 수업 과목명이 없는 경우, 여기에 수업 과목명을 적어주세요.
          </label>
          <Input
            type="text"
            id="extra_subject"
            {...register('extra_subject')}
            placeholder="기타 과목명을 입력하세요"
            className="mt-2"
          />
        </div>

        {/* lesson type */}
        <div>
          <span className="block mb-1 font-medium">수업 방식 *</span>
          <div className="flex items-center space-x-4">
            <label className="flex items-center space-x-1">
              <input
                type="checkbox"
                value="비대면"
                {...register('lesson_type', { required: true })}
                className="h-4 w-4"
              />
              <span>비대면</span>
            </label>
            <label className="flex items-center space-x-1">
              <input
                type="checkbox"
                value="대면"
                {...register('lesson_type', { required: true })}
                className="h-4 w-4"
              />
              <span>대면</span>
            </label>
          </div>
          {errors.lesson_type && (
            <p className="text-red-500 text-sm mt-1">수업 방식을 하나 이상 선택해주세요.</p>
          )}
        </div>

        {/* IB status */}
        <div>
          <span className="block mb-1 font-medium">IB 이수 여부 *</span>
          <div className="flex items-center space-x-4">
            <label className="flex items-center space-x-1">
              <input
                type="radio"
                value="O"
                {...register('ib_status', { required: true })}
                className="h-4 w-4"
              />
              <span>O</span>
            </label>
            <label className="flex items-center space-x-1">
              <input
                type="radio"
                value="X"
                {...register('ib_status', { required: true })}
                className="h-4 w-4"
              />
              <span>X</span>
            </label>
          </div>
          {errors.ib_status && (
            <p className="text-red-500 text-sm mt-1">이수 여부를 선택해주세요.</p>
          )}
        </div>

        {/* preferred time */}
        <div>
          <label htmlFor="preferred_lesson_time" className="block mb-1 font-medium">
            선호 수업 시간 *
          </label>
          <Input
            type="text"
            id="preferred_lesson_time"
            {...register('preferred_lesson_time', { required: true })}
            placeholder="예: 평일 오전/오후, 수요일 저녁 7-8시"
          />
          {errors.preferred_lesson_time && (
            <p className="text-red-500 text-sm mt-1">선호 수업 시간을 입력해주세요.</p>
          )}
        </div>

        {/* school */}
        <div>
          <label htmlFor="school" className="block mb-1 font-medium">
            학력 / 학과 *
          </label>
          <Input
            type="text"
            id="school"
            {...register('school', { required: true })}
            placeholder="한국대학교 국문학과 / SKY 컴퓨터공학과 등 구체적, 혹은 포괄적인 학교 정보"
          />
          {errors.school && (
            <p className="text-red-500 text-sm mt-1">학력/학과를 입력해주세요.</p>
          )}
        </div>

        {/* student id */}
        <div>
          <label htmlFor="student_id_number" className="block mb-1 font-medium">
            학번 (입학년도) *
          </label>
          <Input
            type="text"
            id="student_id_number"
            {...register('student_id_number', { validate: (value) => value.trim() !== '' })}
            placeholder="예: 21, 23"
          />
          {errors.student_id_number && (
            <p className="text-red-500 text-sm mt-1">학번을 입력해주세요.</p>
          )}
        </div>

        {/* age */}
        <div>
          <label htmlFor="age" className="block mb-1 font-medium">
            나이 (선택)
          </label>
          <Input
            type="number"
            id="age"
            {...register('age')}
          />
        </div>

        {/* gender */}
        <div>
          <label htmlFor="gender" className="block mb-1 font-medium">
            성별 *
          </label>
          <Select
            id="gender"
            {...register('gender', { required: true })}
          >
            <option value="">성별 고르기</option>
            <option value="남">남</option>
            <option value="여">여</option>
          </Select>
          {errors.gender && (
            <p className="text-red-500 text-sm mt-1">성별을 선택해주세요.</p>
          )}
        </div>

        {/* short intro */}
        <div>
          <label htmlFor="shortintroduction" className="block mb-1 font-medium">
            한줄소개 *
          </label>
          <Textarea
            id="shortintroduction"
            {...register('shortintroduction', { required: true, maxLength: 50 })}
            placeholder="선생님의 간결하고 임팩트 있는 소개!"
            rows={2}
          />
          {errors.shortintroduction && (
            <p className="text-red-500 text-sm mt-1">한줄소개를 입력해주세요 (최대 50자)</p>
          )}
        </div>

        {/* long introduction */}
        <div>
        <label className="block mb-1 font-medium">소개 *</label>
        <div ref={longRef} className="h-40 bg-white border border-gray-300 mb-2 min-h-[20em]"></div>
        {errors.longintroduction && (
            <p className="text-red-500 text-sm mt-1">소개를 입력해주세요. (연락처를 이곳에 기재하면 반려됩니다. 연락처는 아래 연락처란에 적어주세요.)</p>
        )}
        </div>

        {/* experience */}
        <div>
        <label className="block mb-1 font-medium">경력 *</label>
        <div ref={expRef} className="h-40 bg-white border border-gray-300 mb-2 min-h-[20em]"></div>
        {errors.experience && (
            <p className="text-red-500 text-sm mt-1">경력을 입력해주세요. (연락처를 이곳에 기재하면 반려됩니다. 연락처는 아래 연락처란에 적어주세요.)</p>
        )}
        </div>

        {/* rate */}
        <div>
          <label htmlFor="rate" className="block mb-1 font-medium">
            수업료 (시급, 단위는 만 원) *
          </label>
          <Input
            type="number"
            id="rate"
            {...register('rate', { required: true })}
            placeholder="예: 5"
          />
          {errors.rate && (
            <p className="text-red-500 text-sm mt-1">수업료를 입력해주세요.</p>
          )}
        </div>

        {/* rate_description */}
        <div>
          <label htmlFor="rate_description" className="block mb-1 font-medium">
            수업료 관련 설명 (선택)
          </label>
          <Input
            type="text"
            id="rate_description"
            {...register('rate_description')}
            placeholder="예: EE는 시급 6만원 / 대면은 시급 +1만원"
          />
        </div>

        {/* email (required) */}
        <div>
          <label htmlFor="email" className="block mb-1 font-medium">
            이메일 주소 *
          </label>
          <Input
            type="email"
            id="email"
            {...register('email', { required: true })}
            placeholder="example@email.com"
          />
          {errors.email && (
            <p className="text-red-500 text-sm mt-1">이메일 주소를 입력해주세요.</p>
          )}
        </div>

        {/* contact info (optional) */}
        <div>
          <label htmlFor="contact_information" className="block mb-1 font-medium">
            추가 연락처 (선택)
          </label>
          <Input
            type="text"
            id="contact_information"
            {...register('contact_information')}
            placeholder="카톡 링크, 전화번호 등"
          />
          <p className="text-xs text-gray-500 mt-1">
            예: 오픈카톡 링크, 전화번호 등
          </p>
        </div>

        {/* profile picture */}
        <div>
          <label htmlFor="profile_picture" className="block mb-1 font-medium">
            프로필 사진 (선택)
          </label>
          <input
            type="file"
            id="profile_picture"
            {...register('profile_picture')}
            accept="image/*"
            className="w-full"
          />
        </div>

        {/* referral source */}
        <div>
          <span className="block mb-1 font-medium">이 사이트에 대해 어떻게 알게 되셨나요?</span>
          <div className="flex flex-wrap gap-3">
            {['구글 검색','블로그 글','SNS','지인 소개','운영자가 직접 연락','기타'].map((src) => (
              <label key={src} className="flex items-center space-x-1">
                <input
                  type="checkbox"
                  value={src}
                  {...register('referral_source')}
                  className="h-4 w-4"
                />
                <span>{src}</span>
              </label>
            ))}
          </div>
        </div>

     <input type="hidden" {...register('longintroduction')} />
     <input type="hidden" {...register('experience')} />

        {/* submit */}
        <Button
          type="submit"
          loading={isSubmitting}
          fullWidth
        >
          {isSubmitting ? '제출 중...' : '제출하기'}
        </Button>
      </form>
    </div>

  </div>
  );
}