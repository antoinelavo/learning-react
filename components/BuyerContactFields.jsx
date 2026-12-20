'use client';

// Collects the buyer details the Inicis card window requires (mobile number,
// plus an email when the account has none, e.g. some Kakao sign-ups).
// Usage: const contact = useBuyerContact();
//        <BuyerContactFields contact={contact} />
//        const details = contact.validate(); // null when incomplete
import { useEffect, useId, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { Input } from '@/components/ui';
import {
  PLACEHOLDER_PHONE,
  USE_PLACEHOLDER_PHONE,
  isEmail,
  loadSavedPhone,
  normalizePhone,
  savePhone,
} from '@/lib/buyerContact';

export function useBuyerContact() {
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  // null while loading, '' when the account has no email.
  const [accountEmail, setAccountEmail] = useState(null);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!USE_PLACEHOLDER_PHONE) setPhone(loadSavedPhone());
    let cancelled = false;
    supabase.auth.getSession().then(({ data }) => {
      if (!cancelled) setAccountEmail(data?.session?.user?.email || '');
    });
    return () => { cancelled = true; };
  }, []);

  const needEmail = accountEmail === '';
  const phoneNumber = normalizePhone(phone);
  const emailValue = needEmail ? email.trim() : accountEmail || undefined;

  const phoneError = !USE_PLACEHOLDER_PHONE && touched && !phoneNumber ? '휴대폰 번호를 입력해주세요. (예: 010-1234-5678)' : '';
  const emailError = touched && needEmail && !isEmail(emailValue) ? '이메일 주소를 확인해주세요.' : '';

  // Call right before paying. Returns { phoneNumber, email } to send to
  // PortOne, or null (and shows the errors) when something is missing.
  const validate = () => {
    setTouched(true);
    if (needEmail && !isEmail(emailValue)) return null;
    if (USE_PLACEHOLDER_PHONE) return { phoneNumber: PLACEHOLDER_PHONE, email: emailValue };
    if (!phoneNumber) return null;
    savePhone(phoneNumber);
    setPhone(phoneNumber);
    return { phoneNumber, email: emailValue };
  };

  return { phone, setPhone, email, setEmail, needEmail, phoneError, emailError, validate };
}

export default function BuyerContactFields({ contact, disabled = false, className = '' }) {
  const id = useId();
  // Nothing to ask while the placeholder number is in use and the account
  // already has an email.
  if (USE_PLACEHOLDER_PHONE && !contact.needEmail) return null;
  return (
    <div className={`space-y-3 text-left ${className}`}>
      {!USE_PLACEHOLDER_PHONE && (
        <Input
          id={`${id}-phone`}
          label="휴대폰 번호"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="010-1234-5678"
          maxLength={16}
          value={contact.phone}
          onChange={(e) => contact.setPhone(e.target.value)}
          error={contact.phoneError}
          hint="카드 결제창(결제대행사)에 전달되는 정보입니다."
          disabled={disabled}
        />
      )}
      {contact.needEmail && (
        <Input
          id={`${id}-email`}
          label="이메일"
          type="email"
          autoComplete="email"
          placeholder="name@example.com"
          value={contact.email}
          onChange={(e) => contact.setEmail(e.target.value)}
          error={contact.emailError}
          disabled={disabled}
        />
      )}
    </div>
  );
}
