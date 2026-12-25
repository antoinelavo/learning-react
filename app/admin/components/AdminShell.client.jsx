'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Bars3Icon, XMarkIcon } from '@heroicons/react/24/outline';
import { useAuth } from '@/contexts/AuthContext';
import { cardClasses } from '@/components/ui';
import AdminNav from './AdminNav.client';
import usePendingDepositCount from './usePendingDepositCount';
import { findActiveItem } from './adminNav';

// Sidebar (desktop) and top bar + drawer (mobile) around every admin page.
// This is layout only: each page still checks the admin role itself, and the
// real protection is RLS and getAdminFromRequest. Until the role is known to
// be admin the pages render alone, so visitors never see the admin menu.
export default function AdminShell({ children }) {
  const { role, loading } = useAuth();
  const isAdmin = !loading && role === 'admin';
  const pathname = usePathname();
  const pendingDeposits = usePendingDepositCount(isAdmin) ?? 0;

  const [open, setOpen] = useState(false);
  const closeButtonRef = useRef(null);

  // Close the drawer after navigating.
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  // While open: Escape closes, the page behind does not scroll.
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  if (!isAdmin) return children;

  const current = findActiveItem(pathname);

  return (
    <div className="max-w-screen-xl mx-auto lg:flex lg:items-start lg:gap-6 lg:px-4 lg:pt-6">
      {/* Mobile top bar */}
      <div className="lg:hidden flex items-center gap-3 px-4 py-2 bg-white border-b border-gray-200">
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="어드민 메뉴 열기"
          aria-expanded={open}
          className="-ml-2 inline-flex h-10 w-10 items-center justify-center rounded-lg text-gray-600 hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
        >
          <Bars3Icon className="h-6 w-6" />
        </button>
        <span className="text-sm font-semibold text-gray-900">{current?.label ?? '어드민'}</span>
      </div>

      {/* Desktop sidebar */}
      <aside
        className={cardClasses({
          padding: 'none',
          className:
            'hidden lg:block w-56 shrink-0 p-3 sticky top-20 max-h-[calc(100dvh-6rem)] overflow-y-auto',
        })}
      >
        <AdminNav pendingDeposits={pendingDeposits} />
      </aside>

      {/* Mobile drawer */}
      <div className="lg:hidden">
        <div
          onClick={() => setOpen(false)}
          aria-hidden="true"
          className={[
            'fixed inset-0 z-[1100] bg-black/40 transition-opacity duration-200 motion-reduce:transition-none',
            open ? 'opacity-100' : 'opacity-0 pointer-events-none',
          ].join(' ')}
        />
        <div
          role="dialog"
          aria-modal="true"
          aria-label="어드민 메뉴"
          inert={!open}
          className={[
            'fixed inset-y-0 left-0 z-[1110] w-72 max-w-[85vw] overflow-y-auto bg-white p-3 shadow-xl',
            'transition-transform duration-200 ease-out motion-reduce:transition-none',
            open ? 'translate-x-0' : '-translate-x-full',
          ].join(' ')}
        >
          <div className="flex items-center justify-between px-3 py-2 mb-2">
            <span className="text-sm font-semibold text-gray-900">어드민</span>
            <button
              ref={closeButtonRef}
              type="button"
              onClick={() => setOpen(false)}
              aria-label="어드민 메뉴 닫기"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
            >
              <XMarkIcon className="h-5 w-5" />
            </button>
          </div>
          <AdminNav pendingDeposits={pendingDeposits} onNavigate={() => setOpen(false)} />
        </div>
      </div>

      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
