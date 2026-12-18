'use client';

import { Moon, Sun } from 'lucide-react';

export function Mark() {
  return (
    <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true" className="shrink-0">
      <rect x="1" y="1" width="32" height="32" rx="6" fill="var(--sign-deep)" />
      <rect x="3.5" y="3.5" width="27" height="27" rx="4" fill="none" stroke="#fff" strokeWidth="1.5" />
      <path d="M6 18h6l2.5-6 4 11 3-8 1.5 3H28" fill="none" stroke="var(--caution)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function SiteHeader({ dark, onToggleTheme }: { dark: boolean; onToggleTheme: () => void }) {
  const link = 'whitespace-nowrap rounded px-2.5 py-2 text-[15px] font-medium text-muted hover:text-ink lg:px-3';
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-paper/92 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-[1640px] items-center justify-between gap-3 px-4 sm:gap-4 sm:px-10">
        <a href="#top" className="flex min-w-0 items-center gap-2.5 sm:gap-3" aria-label="CivicPulse AI home">
          <Mark />
          <span className="whitespace-nowrap font-display text-[18px] font-extrabold leading-none min-[380px]:text-[20px] sm:text-[22px]">CivicPulse<span className="hidden min-[360px]:inline"> AI</span></span>
        </a>

        <nav aria-label="Sections" className="hidden items-center gap-1 lg:flex">
          <a href="#report" className={link}>Report</a>
          <a href="#ledger" className={link}>Public ledger</a>
          <a href="#accountability" className={link}>Accountability</a>
        </nav>

        <div className="flex items-center gap-2">
          <a href="/admin" className="hidden whitespace-nowrap rounded px-2.5 py-2 text-[14px] font-medium text-muted hover:text-ink lg:block">
            Officer login
          </a>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
            className="flex h-10 w-10 items-center justify-center rounded border border-line bg-surface text-ink hover:bg-raised"
          >
            {dark ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
          </button>
          <a
            href="#report"
            className="whitespace-nowrap rounded bg-caution px-3.5 py-2.5 text-[15px] font-bold sm:px-4 text-on-caution hover:brightness-95"
          >
            <span className="sm:hidden">Report</span>
            <span className="hidden sm:inline">Report an issue</span>
          </a>
        </div>
      </div>
    </header>
  );
}
