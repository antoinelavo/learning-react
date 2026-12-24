'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import { buttonClasses } from '@/components/ui';

export const FEED_URL_KEY = 'communityFeedUrl';

// Top-left "<" back button for sub-pages. With the default community href it
// returns to the last feed URL this tab visited (keeps board, tab, search and
// page); any other `href` is used as is.
export default function BackButton({ href = '/community', label = '목록으로', className = 'mb-2' }) {
  const [target, setTarget] = useState(href);

  useEffect(() => {
    if (href !== '/community') return;
    try {
      const saved = sessionStorage.getItem(FEED_URL_KEY);
      if (saved?.startsWith('/community')) setTarget(saved);
    } catch {
      // storage unavailable: keep href
    }
  }, [href]);

  return (
    <Link
      href={target}
      aria-label={label}
      title={label}
      className={buttonClasses({ variant: 'ghost', size: 'sm', className: `-ml-2 px-2 ${className}` })}
    >
      <ChevronLeft size={22} aria-hidden="true" />
    </Link>
  );
}
