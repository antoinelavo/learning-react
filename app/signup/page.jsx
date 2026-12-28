// app/signup/page.jsx
'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '../../lib/supabase';
import { Input, Select, Button, Notice } from '@/components/ui';

export default function SignupPage() {
  const router = useRouter();
  const [form, setForm] = useState({
    username: '',
    email: '',
    password: '',
    role: 'student',
  });
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  const handleChange = (e) => {
    setForm({ ...form, [e.target.id]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setMessage('');

    const { email, username, password, role } = form;

    // Check email / username (users is not publicly readable)
    const { data: availability, error: availErr } = await supabase
      .rpc('check_signup_available', { p_email: email, p_username: username })
      .single();

    if (availErr) {
      console.error(availErr);
      setMessage('오류가 발생했습니다. 다시 시도해주세요.');
      setLoading(false);
      return;
    }
    if (availability?.email_taken) {
      setMessage('이미 사용 중인 이메일입니다.');
      setLoading(false);
      return;
    }
    if (availability?.username_taken) {
      setMessage('이미 사용 중인 아이디입니다.');
      setLoading(false);
      return;
    }

    // Sign up
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { username, role },
        emailRedirectTo: 'https://www.ibmaster.net/',
      },
    });

    if (error) {
      console.error(error);
      setMessage(error.message);
      setLoading(false);
    } else {
      // Redirect on success
        alert('계정 생성에 성공했습니다. 이메일 인증을 진행해주세요!');
    }
  };

  return (
    <div className="flex flex-col items-center justify-start pt-20 h-screen text-center px-4 min-h-screen mb-[10em]">
      <h1 className="text-2xl font-semibold mb-6">회원가입</h1>
      <form
        onSubmit={handleSubmit}
        className="flex flex-col items-center gap-4 w-full max-w-sm"
      >
        <Input
          id="username"
          type="text"
          placeholder="아이디를 입력하세요"
          required
          value={form.username}
          onChange={handleChange}
        />
        <Input
          id="email"
          type="email"
          placeholder="이메일을 입력하세요"
          required
          value={form.email}
          onChange={handleChange}
        />
        <Input
          id="password"
          type="password"
          placeholder="비밀번호를 입력하세요"
          required
          value={form.password}
          onChange={handleChange}
        />

        <label htmlFor="role" className="mt-4">
          회원 유형 선택:
        </label>
        <Select
          id="role"
          value={form.role}
          onChange={handleChange}
        >
          <option value="student">학생</option>
          <option value="teacher">선생님</option>
        </Select>

        {message && (
          <Notice color="red" compact role="alert" className="w-full">
            {message}
          </Notice>
        )}

        <Button
          type="submit"
          loading={loading}
          fullWidth className="mt-6"
        >
          {loading ? '처리 중…' : '계정 인증 이메일 보내기'}
        </Button>
      </form>

      <p className="mt-4">
        이미 계정이 있으신가요?{' '}
        <a href="/login" className="text-blue-600 hover:underline">
          로그인하기
        </a>
      </p>

    </div>
  );
}