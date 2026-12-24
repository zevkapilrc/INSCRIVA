'use client';

import React from 'react';
import { cn } from '@/lib/utils';

const STATUS_STYLES: Record<string, string> = {
  SUBMITTED: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  INITIAL_SCREENING: 'bg-sky-50 text-sky-700 border-sky-200',
  DOCUMENT_VERIFICATION: 'bg-amber-50 text-amber-800 border-amber-200',
  UNDER_REVIEW: 'bg-purple-50 text-purple-700 border-purple-200',
  WAITLISTED: 'bg-orange-50 text-orange-800 border-orange-200',
  APPROVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  ENROLLMENT_CONFIRMED: 'bg-teal-100 text-teal-900 border-teal-300',
  REJECTED: 'bg-red-50 text-red-700 border-red-200',
  WITHDRAWN: 'bg-slate-100 text-slate-600 border-slate-300',
  PENDING: 'bg-amber-50 text-amber-800 border-amber-200',
  VERIFIED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  RESUBMISSION_REQUIRED: 'bg-orange-50 text-orange-800 border-orange-200',
  ACTIVE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  SUSPENDED: 'bg-red-50 text-red-700 border-red-200',
  PUBLISHED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  DRAFT: 'bg-slate-100 text-slate-700 border-slate-300',
};

export function StatusBadge({ status }: { status: string }) {
  const style = STATUS_STYLES[status] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold tracking-tight whitespace-nowrap',
        style,
      )}
    >
      {status.replace(/_/g, ' ')}
    </span>
  );
}

export function Card({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'rounded-2xl border border-[#e4e7f2] bg-white p-5 shadow-[0_6px_20px_rgba(20,24,56,0.04)]',
        className,
      )}
    >
      {children}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#d8dcef] bg-white/70 px-6 py-12 text-center">
      <h3 className="text-base font-semibold text-[#141838]">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-[#5d6484]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function LoadingRows({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-12 animate-pulse rounded-xl bg-slate-100" />
      ))}
    </div>
  );
}

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'danger' | 'teal' | 'ghost';
  size?: 'sm' | 'md';
}) {
  const variants = {
    primary: 'bg-[#5b47e0] text-white hover:bg-[#4b38c9] border border-transparent shadow-sm',
    teal: 'bg-[#087f6b] text-white hover:bg-[#066757] border border-transparent shadow-sm',
    secondary: 'bg-white text-[#141838] border border-[#dce0f0] hover:bg-slate-50',
    danger: 'bg-[#dc2626] text-white hover:bg-[#b91c1c] border border-transparent',
    ghost: 'bg-transparent text-[#5d6484] hover:bg-slate-100 border border-transparent',
  };
  const sizes = {
    sm: 'px-3 py-1.5 text-xs rounded-lg',
    md: 'px-4 py-2 text-sm rounded-xl',
  };
  return (
    <button
      {...props}
      className={cn(
        'inline-flex items-center justify-center gap-2 font-semibold transition disabled:cursor-not-allowed disabled:opacity-50',
        variants[variant],
        sizes[size],
        className,
      )}
    >
      {children}
    </button>
  );
}
