// lib/email/marketplaceEmails.js
// Server-only transactional emails for the marketplace (Resend). Every
// function returns { ok } and never throws, so a mail problem can't undo a
// payment, a refund or an admin decision.
import { Resend } from 'resend';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { getTeacherRecipient, SITE_URL } from '@/lib/email/teacherEmail';
import { formatKrw } from '@/lib/marketplace';

const resend = new Resend(process.env.RESEND_API_KEY);
const FROM_EMAIL = process.env.RESEND_FROM_EMAIL || 'IBMaster <onboarding@resend.dev>';

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function layout(title, bodyHtml, buttonLabel, buttonHref) {
  return `<!DOCTYPE html>
<html><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /></head>
<body style="margin:0;padding:0;background:#f9fafb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <div style="max-width:600px;margin:0 auto;padding:24px 16px;">
    <div style="background:#ffffff;border:1px solid #e5e7eb;border-radius:12px;padding:24px;">
      <h1 style="margin:0 0 12px;font-size:20px;color:#111827;">${esc(title)}</h1>
      <div style="font-size:14px;color:#374151;line-height:22px;">${bodyHtml}</div>
      <div style="margin-top:20px;">
        <a href="${esc(buttonHref)}" style="display:inline-block;padding:12px 24px;background:#2563eb;color:#ffffff;text-decoration:none;border-radius:8px;font-size:14px;font-weight:600;">${esc(buttonLabel)}</a>
      </div>
    </div>
  </div>
</body></html>`;
}

async function send({ to, subject, html }) {
  try {
    const { error } = await resend.emails.send({ from: FROM_EMAIL, to, subject, html });
    if (error) {
      console.error('marketplaceEmails: resend error', error);
      return { ok: false };
    }
    return { ok: true };
  } catch (err) {
    console.error('marketplaceEmails: send failed', err);
    return { ok: false };
  }
}

async function getUserEmail(userId) {
  const { data } = await getSupabaseAdmin().from('users').select('email').eq('id', userId).maybeSingle();
  return data?.email || null;
}

// Receipt to the buyer. The download itself happens in 내 구매 (signed link).
export async function sendBuyerReceipt(order, listing) {
  const to = await getUserEmail(order.buyer_id);
  if (!to) return { ok: false };
  return send({
    to,
    subject: `[IBMaster] 구매가 완료되었습니다: ${listing.title}`,
    html: layout(
      '구매가 완료되었습니다',
      `<p style="margin:0 0 8px;"><strong>${esc(listing.title)}</strong></p>
       <p style="margin:0 0 8px;">결제 금액: ${esc(formatKrw(order.price_krw))}</p>
       <p style="margin:0;">${
         listing.doc_type === 'story'
           ? '내 구매에서 전체 내용을 읽을 수 있습니다. 열람하면 환불이 불가능합니다.'
           : '내 구매에서 파일을 내려받을 수 있습니다. 파일을 내려받으면 환불이 불가능합니다.'
       }</p>`,
      '내 구매 보기',
      `${SITE_URL}/dashboard?tab=purchases`
    ),
  });
}

// New-sale notice to the seller.
export async function sendSellerSale(order, listing) {
  const { teacher, email, error } = await getTeacherRecipient(order.seller_teacher_id);
  if (error) return { ok: false };
  return send({
    to: email,
    subject: `[IBMaster] 자료가 판매되었습니다: ${listing.title}`,
    html: layout(
      '자료가 판매되었습니다',
      `<p style="margin:0 0 8px;">${esc(teacher.name)} 선생님, <strong>${esc(listing.title)}</strong> 자료가 판매되었습니다.</p>
       <p style="margin:0;">정산 금액: ${esc(formatKrw(order.seller_earning_krw))} (수수료 제외). 결제 후 7일이 지난 판매분이 월 단위로 정산됩니다.</p>`,
      '판매 현황 보기',
      `${SITE_URL}/dashboard?tab=sell`
    ),
  });
}

// Admin decision on a listing: approved | rejected | unpublished.
export async function sendListingDecision(listing, decision, reason) {
  const { teacher, email, error } = await getTeacherRecipient(listing.seller_teacher_id);
  if (error) return { ok: false };
  const titles = {
    approved: '자료가 승인되었습니다',
    rejected: '자료가 반려되었습니다',
    unpublished: '자료 판매가 중지되었습니다',
  };
  const title = titles[decision];
  if (!title) return { ok: false };
  const reasonHtml = reason ? `<p style="margin:8px 0 0;">사유: ${esc(reason)}</p>` : '';
  return send({
    to: email,
    subject: `[IBMaster] ${title}: ${listing.title}`,
    html: layout(
      title,
      `<p style="margin:0;">${esc(teacher.name)} 선생님, <strong>${esc(listing.title)}</strong> 자료가 ${esc(
        decision === 'approved' ? '승인되어 판매가 시작되었습니다.' : decision === 'rejected' ? '반려되었습니다. 수정 후 다시 제출할 수 있습니다.' : '판매가 중지되었습니다.'
      )}</p>${reasonHtml}`,
      '판매 자료 보기',
      `${SITE_URL}/dashboard?tab=sell`
    ),
  });
}

// Admin decision on a seller verification: approved | rejected.
export async function sendVerificationDecision(teacherId, decision, reason) {
  const { teacher, email, error } = await getTeacherRecipient(teacherId);
  if (error) return { ok: false };
  const approved = decision === 'approved';
  const reasonHtml = !approved && reason ? `<p style="margin:8px 0 0;">사유: ${esc(reason)}</p>` : '';
  return send({
    to: email,
    subject: `[IBMaster] 판매자 인증이 ${approved ? '승인' : '반려'}되었습니다`,
    html: layout(
      approved ? '판매자 인증이 승인되었습니다' : '판매자 인증이 반려되었습니다',
      `<p style="margin:0;">${esc(teacher.name)} 선생님, ${
        approved ? '이제 자료를 등록할 수 있습니다. 프로필과 자료에 인증 배지가 표시됩니다.' : '증빙 서류를 확인할 수 없어 반려되었습니다. 다시 제출해주세요.'
      }</p>${reasonHtml}`,
      approved ? '자료 등록하기' : '다시 제출하기',
      approved ? `${SITE_URL}/dashboard?tab=sell` : `${SITE_URL}/marketplace/verify`
    ),
  });
}
