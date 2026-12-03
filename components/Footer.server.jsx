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
    <footer className="px-4 pb-6 pt-16 bg-white dark:bg-gray-950">
      <div className="max-w-5xl mx-auto rounded-3xl bg-gray-50 dark:bg-gray-900 ring-1 ring-gray-200 dark:ring-gray-800 px-6 py-10 md:px-12 md:py-14">
        {/* Two columns: logo | links */}
        <div className="grid gap-10 md:grid-cols-[1fr_2fr] md:gap-16">
          <div>
            <Link href="/" className="inline-block">
              <img
                src="/images/mainlogo.svg"
                alt="IB Master Logo"
                className="h-7"
              />
            </Link>
          </div>

          <div className="grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-3">
            {columns.map((column) => (
              <nav key={column.title} aria-label={column.title}>
                <h3 className="mb-5 text-xs font-semibold tracking-wider text-blue-500 dark:text-blue-400">
                  {column.title}
                </h3>
                <ul className="space-y-3.5 text-sm">
                  {column.links.map((link) => (
                    <li key={link.href}>
                      <Link
                        href={link.href}
                        className="text-gray-700 dark:text-gray-300 transition-colors hover:text-blue-500 dark:hover:text-blue-400 focus-visible:text-blue-500 focus-visible:underline"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>
        </div>

        {/* Business info below the links */}
        <div className="mt-12 border-t border-gray-200 dark:border-gray-800 pt-8">
          <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs leading-relaxed text-gray-500 dark:text-gray-400">
            {businessInfo.map((item, index) => (
              <li key={item} className="flex items-center gap-4">
                {item}
                {index < businessInfo.length - 1 && (
                  <span aria-hidden="true" className="hidden h-3 w-px bg-gray-300 dark:bg-gray-700 sm:block" />
                )}
              </li>
            ))}
          </ul>
          <p className="mt-6 text-xs text-gray-400 dark:text-gray-500">2026 IB Master</p>
        </div>
      </div>
    </footer>
  );
}
