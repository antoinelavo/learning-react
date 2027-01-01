// app/login/page.jsx
'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { takeReturnPath } from '@/lib/postLoginRedirect';
import { Input, Button, Notice, Spinner } from '@/components/ui';

const LOGIN_ERROR_MESSAGES = {
  invalid_credentials: '이메일 또는 비밀번호가 올바르지 않습니다.',
  email_not_confirmed: '이메일 인증이 완료되지 않았습니다. 받은 편지함의 인증 메일을 확인해 주세요.',
  over_request_rate_limit: '로그인 시도가 너무 많습니다. 잠시 후 다시 시도해 주세요.',
};
const LOGIN_ERROR_FALLBACK = '로그인하지 못했습니다. 잠시 후 다시 시도해 주세요.';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [oauthProvider, setOauthProvider] = useState(null);

  // Coming back from the provider's page can restore this one from the
  // back/forward cache with the spinner still on.
  useEffect(() => {
    const reset = () => setOauthProvider(null);
    window.addEventListener('pageshow', reset);
    return () => window.removeEventListener('pageshow', reset);
  }, []);

  // Listen for OAuth callbacks or session changes
  useEffect(() => {
    const redirectSignedInUser = async (userId) => {
      await supabase
        .from('users')
        .upsert({ id: userId }, { onConflict: ['id'] });

      // fetch role/status
      const { data: userData, error } = await supabase
        .from('users')
        .select('role, status')
        .eq('id', userId)
        .maybeSingle();

      if (error) {
        setSubmitting(false);
        console.error('Error retrieving user data:', error);
        alert('사용자 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.');
        return;
      }
      if (userData?.status === 'deleted') {
        setSubmitting(false);
        alert('삭제된 계정입니다. 이 계정으로 로그인하실 수 없습니다.');
        await supabase.auth.signOut();
        return;
      }

      const { role } = userData;

      const returnPath = takeReturnPath();
      if (returnPath) {
        router.replace(returnPath);
      } else if (role === 'teacher') {
        router.replace('/apply');
      } else {
        router.replace('/find');
      }
    };

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      // supabase-js can run this callback while holding its auth lock, so a
      // Supabase call awaited here never returns and every later request hangs.
      // setTimeout runs the queries after the callback has returned.
      if (session?.user) {
        setTimeout(() => redirectSignedInUser(session.user.id), 0);
      }
    });
    return () => {
      listener.subscription.unsubscribe();
    };
  }, [router]);

  // Email/password login
  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setLoginError('');
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (error) {
      setSubmitting(false);
      setLoginError(LOGIN_ERROR_MESSAGES[error.code] || LOGIN_ERROR_FALLBACK);
      return;
    }
    if (!data.user) {
      setSubmitting(false);
      setLoginError(LOGIN_ERROR_FALLBACK);
      return;
    }
    // onAuthStateChange will catch and redirect
  };

  // OAuth handlers
  const handleOAuth = async (provider) => {
    setOauthProvider(provider);
    const redirectTo = process.env.NEXT_PUBLIC_APP_URL + '/auth/callback';
        
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo },
    });
    if (error) {
      setOauthProvider(null);
      alert(`${provider} 로그인 오류: ` + error.message);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 gap-6 min-h-screen">
      <h1 className="text-3xl font-semibold">로그인</h1>

      <div className="flex flex-col w-full max-w-sm gap-4 items-center">
        <button
          onClick={() => handleOAuth('kakao')}
          disabled={Boolean(oauthProvider)}
          aria-busy={oauthProvider === 'kakao' || undefined}
          className="relative disabled:opacity-60"
        >
          <img src="/images/social/kakao.svg" alt="카카오 로그인" className="shadow-lg rounded-xl"/>
          {oauthProvider === 'kakao' && (
            <span className="absolute inset-y-0 right-4 flex items-center">
              <Spinner />
            </span>
          )}
        </button>
        <button
          onClick={() => handleOAuth('google')}
          disabled={Boolean(oauthProvider)}
          aria-busy={oauthProvider === 'google' || undefined}
          className="relative disabled:opacity-60"
        >
          <img src="/images/social/google.svg" alt="구글 로그인" className="shadow-lg rounded-xl"/>
          {oauthProvider === 'google' && (
            <span className="absolute inset-y-0 right-4 flex items-center">
              <Spinner />
            </span>
          )}
        </button>
      </div>

      <form
        onSubmit={handleSubmit}
        className="flex flex-col w-full max-w-sm gap-3"
      >
        <label className="text-sm font-medium">이메일</label>
        <Input
          type="email"
          placeholder="이메일"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />

        <label className="text-sm font-medium">비밀번호</label>
        <Input
          type="password"
          placeholder="비밀번호"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />

        {loginError && (
          <Notice color="red" compact role="alert">
            {loginError}
          </Notice>
        )}

        <Button
          type="submit"
          loading={submitting}
          fullWidth
        >
          로그인
        </Button>
      </form>

      <p className="text-sm">
        <a href="/forgot-password" className="text-blue-600 hover:underline">
          비밀번호를 잊으셨나요?
        </a>
      </p>

      <p className="text-sm">
        계정이 없으신가요?{' '}
        <a href="/signup" className="text-blue-600 hover:underline">
          계정 만들기
        </a>
      </p>
    </div>
  );
}