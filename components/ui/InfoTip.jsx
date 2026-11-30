'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { InformationCircleIcon } from '@heroicons/react/24/outline';
import cx from './cx';

const MARGIN = 8;
const MAX_WIDTH = 256;

// Small "i" button that opens a short note. Use it to tuck disclaimers and
// help text out of the way. The note is positioned from the button's screen
// position and clamped to the viewport, so it never runs off the edge.
export default function InfoTip({ label = '안내', className, children }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  const wrapRef = useRef(null);
  const buttonRef = useRef(null);

  const place = useCallback(() => {
    const btn = buttonRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const vw = document.documentElement.clientWidth;
    const width = Math.min(MAX_WIDTH, vw - MARGIN * 2);
    const left = Math.min(Math.max(rect.left, MARGIN), vw - width - MARGIN);
    setPos({ top: rect.bottom + 4, left, width });
  }, []);

  useLayoutEffect(() => {
    if (open) place();
  }, [open, place]);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (e) => {
      if (!wrapRef.current?.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, place]);

  return (
    <span ref={wrapRef} className={cx('inline-flex align-middle', className)}>
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="rounded-full p-1 text-gray-400 hover:text-gray-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
      >
        <InformationCircleIcon className="w-5 h-5" />
      </button>
      {open && pos && (
        <span
          role="note"
          style={{ position: 'fixed', top: pos.top, left: pos.left, width: pos.width }}
          className="z-50 rounded-xl border border-gray-200 bg-white p-3 text-left text-xs font-normal leading-relaxed text-gray-600 shadow-lg"
        >
          {children}
        </span>
      )}
    </span>
  );
}
