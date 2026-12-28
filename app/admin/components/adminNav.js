// Sidebar structure for the admin area. `badge: 'pendingDeposits'` marks the
// link that shows how many deposit requests are waiting.
export const ADMIN_NAV_GROUPS = [
  {
    label: '개요',
    items: [
      { href: '/admin', label: '개요', exact: true },
      { href: '/admin/statistics', label: '통계' },
    ],
  },
  {
    label: '선생님',
    items: [
      { href: '/admin/teachers', label: '선생님 검색' },
      { href: '/admin/tiers', label: '플러스 회원' },
    ],
  },
  {
    label: '결제',
    items: [
      { href: '/admin/sales', label: '결제·매출', badge: 'pendingDeposits' },
      { href: '/admin/marketplace', label: '자료 마켓' },
    ],
  },
  {
    label: '커뮤니티',
    items: [
      { href: '/admin/community/drafts', label: '커뮤니티 초안' },
      { href: '/admin/community/reports', label: '커뮤니티 신고 관리' },
    ],
  },
  {
    label: '채팅',
    items: [
      { href: '/admin/conversations', label: '채팅 대화' },
      { href: '/admin/chat-reminders', label: '채팅 알림 발송' },
    ],
  },
];

// True when `pathname` is the link's page or a page nested under it.
export function isActiveLink(pathname, { href, exact }) {
  if (!pathname) return false;
  if (exact) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function findActiveItem(pathname) {
  for (const group of ADMIN_NAV_GROUPS) {
    for (const item of group.items) {
      if (isActiveLink(pathname, item)) return item;
    }
  }
  return null;
}
