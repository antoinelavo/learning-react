// lib/buyerContact.js
// Buyer details the Inicis card window requires on every payment: name,
// email and mobile number (PortOne rejects the request without them). Names
// and emails come from the account; the mobile number is typed by the buyer
// and remembered in this browser only (never sent to our database).

const PHONE_KEY = 'ibm_buyer_phone';

// "01012345678" / "010 1234 5678" -> "010-1234-5678". Korean mobile numbers
// only; returns null for anything else.
export function normalizePhone(input) {
  let digits = String(input || '').replace(/\D/g, '');
  // +82 10-1234-5678 -> 010-1234-5678
  if (/^821[016789]/.test(digits)) digits = `0${digits.slice(2)}`;
  if (!/^01[016789]\d{7,8}$/.test(digits)) return null;
  return digits.length === 10
    ? `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`
    : `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`;
}

export function isEmail(input) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(input || '').trim());
}

export function loadSavedPhone() {
  try {
    return window.localStorage.getItem(PHONE_KEY) || '';
  } catch {
    return '';
  }
}

export function savePhone(phone) {
  try {
    window.localStorage.setItem(PHONE_KEY, phone);
  } catch {
    // Private mode etc.: the buyer just types it again next time.
  }
}
