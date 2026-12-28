'use client';

// Filter bar pieces shared by /find and /specs.

import { useEffect, useRef, useState } from 'react';
import Slider from 'rc-slider';
import 'rc-slider/assets/index.css';
import { Button, chipClasses } from '@/components/ui';

function CheckIcon() {
  return (
    <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
    </svg>
  );
}

export function FilterOptions({ options, selected, onToggle, scrollClass }) {
  return (
    <div className={`flex flex-col gap-1 overflow-y-auto ${scrollClass}`}>
      {options.map(({ label, value }) => {
        const active = selected.includes(value);
        return (
          <button
            key={label}
            type="button"
            aria-pressed={active}
            onClick={() => onToggle(value)}
            className={`flex items-center justify-between w-full min-h-[48px] px-4 py-3 rounded-xl text-base text-left transition-colors ${
              active ? 'bg-blue-50 text-blue-700 font-semibold' : 'text-gray-800 hover:bg-gray-50'
            }`}
          >
            {label}
            {active && <CheckIcon />}
          </button>
        );
      })}
    </div>
  );
}

// Filter chip that opens a dropdown on desktop and a bottom sheet on mobile.
// Changes apply immediately; 완료 / the backdrop just close.
export function FilterDropdown({ label, chipLabel, active, isOpen, onOpenChange, onClear, renderBody }) {

  // Lock page scroll behind the mobile sheet.
  useEffect(() => {
    if (!isOpen || !window.matchMedia('(max-width: 639px)').matches) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [isOpen]);

  return (
    <div className="relative filter-dropdown">
      <button
        type="button"
        onClick={() => onOpenChange(!isOpen)}
        className={chipClasses({ selected: active, soft: true, compact: true })}
      >
        {chipLabel}
        <svg className={`w-3 h-3 transition-transform ${isOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {isOpen && (
        <>
          {/* Desktop dropdown */}
          <div className="hidden sm:block absolute z-30 top-full left-0 mt-2 w-64 bg-white border border-gray-200 rounded-2xl shadow-lg p-2">
            {renderBody('desktop')}
          </div>

          {/* Mobile bottom sheet */}
          <div className="sm:hidden fixed inset-0 z-[1100] flex flex-col justify-end">
            <div className="absolute inset-0 bg-black/40" onClick={() => onOpenChange(false)} aria-hidden="true" />
            <div
              role="dialog"
              aria-label={label}
              className="filter-dropdown relative bg-white rounded-t-3xl shadow-xl px-4 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] animate-slide-up"
            >
              <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-gray-300" aria-hidden="true" />
              <h3 className="text-lg font-bold text-gray-900 mt-0 mb-3 px-1">{label}</h3>
              {renderBody('mobile')}
              <div className="mt-4 grid grid-cols-2 gap-2">
                <Button variant="secondary" onClick={onClear} disabled={!active}>초기화</Button>
                <Button onClick={() => onOpenChange(false)}>완료</Button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export function RangeSlider({ min, max, step = 1, value, onChange, format, caption }) {
  const handle = { borderColor: '#2686D1', backgroundColor: '#fff', width: 24, height: 24, marginTop: -9, opacity: 1 };
  return (
    <div className="px-3 pt-4 pb-2">
      <div className="px-2">
        <Slider
          range
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={onChange}
          allowCross={false}
          trackStyle={[{ backgroundColor: '#2686D1', height: 6 }]}
          railStyle={{ backgroundColor: '#e5e7eb', height: 6 }}
          handleStyle={[handle, handle]}
        />
      </div>
      <p className="text-center text-base font-semibold text-blue-700 mt-5 mb-1">
        {format(value[0])} – {format(value[1])}
      </p>
      <p className="text-center text-xs text-gray-400 m-0">{caption}</p>
    </div>
  );
}

// Which dropdown is open; a click outside any of them closes it.
export function useOpenDropdown() {
  const [openDropdown, setOpenDropdown] = useState(null);
  useEffect(() => {
    function handleClick(e) {
      if (!e.target.closest('.filter-dropdown')) setOpenDropdown(null);
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);
  return [openDropdown, setOpenDropdown];
}

// One swipeable row on phones, wrapping on desktop. The right-edge fade shows
// only while more chips are off-screen.
export function FilterRow({ children }) {
  const ref = useRef(null);
  const [fade, setFade] = useState(false);

  // No dependency list: chip labels change width as filters are set.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setFade(el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
    update();
    el.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      el.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  });

  return (
    <div className="relative mb-4">
      <div
        ref={ref}
        className="flex items-center gap-1 sm:gap-2 overflow-x-auto sm:overflow-visible sm:flex-wrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {children}
      </div>
      {fade && (
        <div className="sm:hidden pointer-events-none absolute right-0 top-0 bottom-0 w-10 bg-gradient-to-l from-gray-50 to-transparent" aria-hidden="true" />
      )}
    </div>
  );
}
