import React from 'react';
import Link from 'next/link';

export function Navbar() {
  return (
    <header className="border-b border-slate-200 bg-white sticky top-0 z-40">
      <div className="max-w-5xl mx-auto px-4 min-h-16 py-3 flex flex-col items-start justify-between gap-3 sm:h-16 sm:py-0 sm:flex-row sm:items-center">
        <Link href="/" className="flex items-center gap-2">
          <span className="text-xl font-bold tracking-tight text-slate-900">
            Venterr<span className="text-emerald-600">.in</span>
          </span>
          <span className="hidden text-xs bg-emerald-100 text-emerald-800 font-medium px-2 py-0.5 rounded-full md:inline-flex">
            Trained Human Listeners
          </span>
        </Link>
        <nav
          aria-label="Primary navigation"
          className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm"
        >
          <Link
            href="/how-it-works"
            className="font-semibold text-emerald-700 hover:text-emerald-900"
          >
            How it works
          </Link>
          <Link
            href="/crisis"
            className="text-red-700 hover:text-red-900 font-medium"
          >
            Emergency & Crisis Help
          </Link>
          <span className="text-slate-300">|</span>
          <span className="hidden text-xs text-slate-500 font-medium lg:inline">
            18+ Adults Only
          </span>
        </nav>
      </div>
    </header>
  );
}
