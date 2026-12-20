'use client';

import { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { Button, Chip, Notice, cardClasses } from '@/components/ui';
import { SPEC_GROUPS } from '@/lib/specs';
import { teacherProfilePath } from '@/lib/teacherProfile';
import { rememberReturnPath } from '@/lib/postLoginRedirect';

const DEFAULT_PICTURE = 'https://ibmaster.antoinelavo.com/teachers/default.jpg';

function track(event, params) {
  try {
    if (typeof window.gtag === 'function') window.gtag('event', event, params);
  } catch {
    // Analytics must never break the page.
  }
}

export default function SpecsList({ cards }) {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [group, setGroup] = useState(null);
  const [interested, setInterested] = useState(() => new Set());
  const [interestLoaded, setInterestLoaded] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setInterestLoaded(false);
    if (!user) {
      setInterested(new Set());
      return;
    }
    let cancelled = false;
    supabase
      .from('spec_story_interest')
      .select('teacher_id')
      .eq('user_id', user.id)
      .then(({ data, error: err }) => {
        if (cancelled) return;
        if (!err) {
          setInterested(new Set((data || []).map(r => r.teacher_id)));
          setInterestLoaded(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const visible = useMemo(
    () => (group ? cards.filter(c => c.groups.includes(group)) : cards),
    [cards, group]
  );

  function pickGroup(key) {
    const next = group === key ? null : key;
    setGroup(next);
    if (next) track('spec_filter_used', { filter: next });
  }

  async function toggleInterest(teacherId) {
    setError('');
    if (!user) {
      rememberReturnPath('/specs');
      router.push('/login');
      return;
    }
    setBusyId(teacherId);
    const has = interested.has(teacherId);
    const query = has
      ? supabase.from('spec_story_interest').delete().eq('user_id', user.id).eq('teacher_id', teacherId)
      : supabase.from('spec_story_interest').insert({ user_id: user.id, teacher_id: teacherId });
    const { error: err } = await query;
    setBusyId(null);
    // 23505 = already marked (duplicate key): the end state is what was asked.
    if (err && err.code !== '23505') {
      setError('처리하지 못했습니다. 잠시 후 다시 시도해 주세요.');
      return;
    }
    setInterested(prev => {
      const next = new Set(prev);
      if (has) next.delete(teacherId);
      else next.add(teacherId);
      return next;
    });
    if (!has) track('spec_interest_click', { teacher_id: teacherId });
  }

  return (
    <>
      <div className="flex flex-wrap gap-2 mb-4">
        {SPEC_GROUPS.map(g => (
          <Chip key={g.key} selected={group === g.key} onClick={() => pickGroup(g.key)}>
            {g.label}
          </Chip>
        ))}
      </div>

      {error && <Notice color="red" compact className="mb-3">{error}</Notice>}

      {visible.length === 0 ? (
        <p className="text-sm text-gray-500 py-8 text-center">조건에 맞는 선생님이 없습니다.</p>
      ) : (
        <ul className="space-y-3 list-none p-0 m-0">
          {visible.map((c, i) => {
            const done = interested.has(c.id);
            return (
              <li key={c.id} className={cardClasses({ className: 'p-4' })}>
                <div className="flex items-start gap-4">
                  <div className="w-16 h-16 shrink-0 overflow-hidden rounded-xl border border-gray-200 bg-gray-100">
                    <Image
                      src={c.profile_picture || DEFAULT_PICTURE}
                      alt={`${c.name} 프로필 사진`}
                      width={64}
                      height={64}
                      priority={i < 2}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h2 className="text-base font-bold text-gray-900 m-0 leading-snug">{c.name}</h2>
                    {c.school && <p className="text-sm text-gray-500 font-medium m-0 mt-0.5">{c.school}</p>}
                    {c.shortintroduction && (
                      <p className="text-sm text-gray-600 m-0 mt-1 line-clamp-2">{c.shortintroduction}</p>
                    )}
                  </div>
                </div>
                {c.excerpt && <p className="text-sm text-gray-700 mt-3 mb-0 leading-relaxed">{c.excerpt}</p>}
                <div className="flex flex-wrap gap-2 mt-3">
                  <Button href={teacherProfilePath(c) || '/find'} variant="secondary" size="sm">
                    프로필 보기
                  </Button>
                  <Button
                    variant={done ? 'tinted' : 'primary'}
                    size="sm"
                    disabled={loading || busyId === c.id || (!!user && !interestLoaded)}
                    onClick={() => toggleInterest(c.id)}
                  >
                    {done ? '신청 완료' : '자세한 합격 스토리 알림 받기'}
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
