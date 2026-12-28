'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ADMIN_NAV_GROUPS, isActiveLink } from './adminNav';

// Grouped admin links, shared by the desktop sidebar and the mobile drawer.
export default function AdminNav({ pendingDeposits, onNavigate }) {
  const pathname = usePathname();

  return (
    <nav aria-label="어드민 메뉴" className="space-y-5">
      {ADMIN_NAV_GROUPS.map((group) => (
        <div key={group.label}>
          <div className="px-3 mb-1 text-xs font-semibold text-gray-400">{group.label}</div>
          <ul className="space-y-0.5">
            {group.items.map((item) => {
              const active = isActiveLink(pathname, item);
              const badge = item.badge === 'pendingDeposits' ? pendingDeposits : 0;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? 'page' : undefined}
                    className={[
                      'flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm transition-colors',
                      'focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-300',
                      active
                        ? 'bg-blue-50 text-blue-700 font-semibold'
                        : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900',
                    ].join(' ')}
                  >
                    <span>{item.label}</span>
                    {badge > 0 && (
                      <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-red-500 text-white text-xs font-semibold leading-none">
                        {badge}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
