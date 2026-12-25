// lib/email/depositRequestEmail.js
// Server-only: tells the admins that a teacher asked to pay by bank deposit.
// Sent to every users.role = 'admin' address. Never throws, so a mail problem
// can't affect the order.
import { Resend } from 'resend';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { SITE_URL } from '@/lib/email/teacherEmail';

const resend = new Resend(process.env.RESEND_API_KEY);
const FROM_EMAIL = process.env.RESEND_FROM_EMAIL || 'IBMaster <onboarding@resend.dev>';

const esc = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export async function sendDepositRequestEmail({ buyerName, product, subjects, months, amount, isTest }) {
  try {
    const { data: admins, error } = await getSupabaseAdmin().from('users').select('email').eq('role', 'admin');
    if (error) throw error;
    const to = admins.map((admin) => admin.email).filter(Boolean);
    if (!to.length) throw new Error('no admin email address');

    const item = product === 'plus' ? '플러스' : `프리미엄 프로필 ${subjects.join(', ')} (${months}개월)`;
    const price = `₩${amount.toLocaleString('ko-KR')}`;
    const name = buyerName || '선생님';
    const { error: sendError } = await resend.emails.send({
      from: FROM_EMAIL,
      to,
      subject: `${isTest ? '[테스트] ' : ''}[IBMaster] 무통장 입금 요청: ${name} ${price}`,
      html: `<p>${esc(name)} 선생님이 무통장 입금을 요청했습니다.</p>
<p>상품: ${esc(item)}<br />금액: ${price}</p>
<p>통장에서 입금을 확인한 뒤 '입금 확인'을 눌러주세요.</p>
<p><a href="${SITE_URL}/admin/sales">결제·매출 화면 열기</a></p>`,
    });
    if (sendError) throw sendError;
  } catch (err) {
    console.error('deposit request email failed:', err);
  }
}
