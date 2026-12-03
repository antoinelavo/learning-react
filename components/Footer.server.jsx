import Link from 'next/link';

const columns = [
  {
    title: '서비스',
    links: [
      { href: '/find', label: '선생님 찾기' },
      { href: '/students', label: '학생 찾기' },
      { href: '/hagwons', label: '학원 찾기' },
      { href: '/sat-hagwons', label: 'SAT 학원' },
      { href: '/community', label: '커뮤니티' },
    ],
  },
  {
    title: '리소스',
    links: [
      { href: '/blog', label: 'IB 관련 정보' },
      { href: '/tools/ib-calculator', label: 'IB 성적 계산기' },
      { href: '/tools/calendar', label: '시험 일정 캘린더' },
    ],
  },
  {
    title: '회사',
    links: [
      { href: '/aboutus', label: '소개' },
      { href: '/terms', label: '이용약관' },
      { href: '/privacy-policy', label: '개인정보처리방침' },
    ],
  },
];

const businessInfo = [
  'IB Master',
  '사업자 등록 번호 634-10-03129',
  '통신판매업신고: 신고면제',
  '010 9785 3409',
  '성남시 분당구 미금로 177',
  '대표 박유진',
];

export default function Footer() {
  return (
    <footer className="bg-gray-50 dark:bg-gray-900 border-t border-gray-200 dark:border-gray-800 text-sm text-gray-600 dark:text-gray-400">
      <div className="max-w-5xl mx-auto px-4 py-12">
        <div className="grid gap-10 md:grid-cols-[1.5fr_1fr_1fr_1fr]">
          {/* Brand */}
          <div className="space-y-4">
            <Link href="/" className="inline-block">
              <img
                src="/images/mainlogo.svg"
                alt="IB Master Logo"
                className="h-6"
              />
            </Link>
            <p className="max-w-xs leading-relaxed">
              IB·SAT 선생님과 학원을 한곳에서 찾아보세요.
            </p>
            <ul className="space-y-1 text-xs text-gray-500 dark:text-gray-400">
              {businessInfo.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>

          {/* Link columns */}
          {columns.map((column) => (
            <nav key={column.title} aria-label={column.title}>
              <h3 className="mb-4 font-semibold text-gray-900 dark:text-gray-100">
                {column.title}
              </h3>
              <ul className="space-y-3">
                {column.links.map((link) => (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      className="hover:text-gray-900 dark:hover:text-white hover:underline focus-visible:underline"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <div className="mt-10 border-t border-gray-200 dark:border-gray-800 pt-6 text-xs text-gray-500 dark:text-gray-400">
          2026 IB Master
        </div>
      </div>
    </footer>
  );
}
