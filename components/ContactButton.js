import { useState } from 'react';
import { useRouter } from 'next/router';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import { rememberReturnPath } from '@/lib/postLoginRedirect';
import { Button } from '@/components/ui';

// The contact is shown to signed-in users only, so it is fetched on click
// rather than passed in from the statically rendered profile page.
export default function ContactButton({ teacherId, teacherName }) {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [showContact, setShowContact] = useState(false);
  const [contactInfo, setContactInfo] = useState(null);
  const [loading, setLoading] = useState(false);

  const handleClick = async () => {
    if (!user) {
      // Login brings them back to this profile.
      rememberReturnPath(router.asPath);
      router.push('/login');
      return;
    }
    if (showContact) {
      setShowContact(false);
      return;
    }

    setLoading(true);
    const { data, error } = await supabase
      .from('teachers')
      .select('contact_information')
      .eq('id', teacherId)
      .single();
    setLoading(false);
    if (error) {
      console.error('ContactButton: failed to load contact', error);
      alert('연락처를 불러오지 못했습니다. 잠시 후 다시 시도해주세요.');
      return;
    }
    setContactInfo(data.contact_information);
    setShowContact(true);

    // Increment click count (RPC; teachers is not directly writable).
    await supabase.rpc('increment_teacher_click', { p_name: teacherName });
  };

  const visible = Boolean(user) && showContact;

  return (
    <div className="flex flex-col items-start space-y-2">
      <Button
        onClick={handleClick}
        disabled={authLoading}
        loading={loading}
        size="sm" className="contact-btn"
      >
        {!authLoading && !user ? '로그인 후 연락처 보기' : visible ? '연락처 숨기기' : '연락처 보기'}
      </Button>

      {visible && (
        <div className="text-gray-800">
          {contactInfo || '정보 없음'}
        </div>
      )}
    </div>
  );
}
