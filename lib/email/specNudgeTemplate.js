// lib/email/specNudgeTemplate.js
// Tells a teacher that students are interested in one of their /specs records
// and asks them to complete their profile. Never includes who clicked.

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const SPEC_NUDGE_SUBJECT = '[IBMaster] 선생님의 합격 정보에 관심을 보인 학생이 있습니다';

export function buildSpecNudgeEmailHtml({ teacherName, university, interestedCount, dashboardUrl }) {
  return `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /></head>
<body style="margin: 0; padding: 0; background: #f9fafb; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
  <div style="max-width: 600px; margin: 0 auto; padding: 24px 16px;">
    <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse: collapse; margin-bottom: 16px;">
      <tr>
        <td style="background: #ffffff; border: 1px solid #e5e7eb; border-radius: 12px; padding: 20px 24px; box-shadow: 0 1px 3px rgba(0,0,0,0.08);">
          <h1 style="margin: 0 0 12px; font-size: 20px; font-weight: 700; color: #111827;">${escapeHtml(teacherName)} 선생님, 안녕하세요.</h1>
          <p style="margin: 0 0 8px; font-size: 14px; color: #374151; line-height: 22px;">
            IBMaster '합격자 스펙' 페이지에서 선생님의 <strong>${escapeHtml(university)}</strong> 합격 정보에 관심을 보인 학생이 있습니다 (총 ${Number(interestedCount)}명).
          </p>
          <p style="margin: 0 0 8px; font-size: 14px; color: #374151; line-height: 22px;">
            학생들은 점수, 지원 과정, 준비 방법 같은 더 자세한 합격 이야기를 궁금해합니다. 프로필에 이 내용을 보강해 두시면 더 많은 학생에게 도움이 됩니다.
          </p>
          <p style="margin: 0; font-size: 12px; color: #6b7280; line-height: 20px;">
            관심을 보인 학생의 정보는 공개되지 않습니다. 합격 정보를 '합격자 스펙' 페이지에서 제외하길 원하시면 회신해 주세요.
          </p>
        </td>
      </tr>
    </table>
    <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse: collapse;">
      <tr>
        <td align="center" style="padding: 8px 0 16px;">
          <a href="${escapeHtml(dashboardUrl)}" style="display: inline-block; padding: 12px 32px; background: #2563eb; color: #ffffff; text-decoration: none; border-radius: 8px; font-size: 14px; font-weight: 600;">
            프로필 보강하기
          </a>
        </td>
      </tr>
    </table>
    <p style="margin: 0; text-align: center; color: #9ca3af; font-size: 12px;">IBMaster · ibmaster.net</p>
  </div>
</body>
</html>`;
}
