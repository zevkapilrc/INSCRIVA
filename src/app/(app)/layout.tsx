'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  Users,
  FileText,
  BookOpen,
  FolderCheck,
  FileSpreadsheet,
  BarChart3,
  ShieldAlert,
  Settings,
  Building2,
  Bell,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface SessionUser {
  id: string;
  email: string;
  fullName: string;
  isSuperAdmin: boolean;
  role: string;
  activeInstitutionId: string | null;
  memberships: Array<{
    institutionId: string;
    institutionName: string;
    institutionSlug: string;
    role: string;
  }>;
}

const NAV_ITEMS = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/applications', label: 'Applications', icon: Users },
  { href: '/forms', label: 'Form Builder', icon: FileText },
  { href: '/courses', label: 'Courses & Seats', icon: BookOpen },
  { href: '/documents', label: 'Documents', icon: FolderCheck },
  { href: '/exports', label: 'CSV Export Studio', icon: FileSpreadsheet },
  { href: '/analytics', label: 'Analytics', icon: BarChart3 },
  { href: '/audit', label: 'Audit Logs', icon: ShieldAlert },
  { href: '/settings', label: 'Settings & Team', icon: Settings },
];

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    fetch('/api/auth/me')
      .then((r) => r.json())
      .then((data) => {
        if (!data.user) {
          router.replace('/login');
          return;
        }
        setUser(data.user);
        fetch('/api/notifications')
          .then((r) => (r.ok ? r.json() : { unreadCount: 0 }))
          .then((n) => setUnread(n.unreadCount || 0))
          .catch(() => {});
      })
      .catch(() => router.replace('/login'))
      .finally(() => setLoading(false));
  }, [router]);

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
    router.refresh();
  }

  async function handleSwitchInstitution(institutionId: string) {
    const res = await fetch('/api/auth/switch-institution', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ institutionId }),
    });
    if (res.ok) {
      window.location.reload();
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f6f7fb]">
        <div className="text-sm font-semibold text-[#5d6484]">Loading INSCRIVA workspace…</div>
      </div>
    );
  }

  if (!user) return null;

  const activeInst = user.memberships.find((m) => m.institutionId === user.activeInstitutionId);
  const allNav = user.isSuperAdmin
    ? [...NAV_ITEMS, { href: '/platform', label: 'Platform Admin', icon: Building2 }]
    : NAV_ITEMS;

  return (
    <div className="flex min-h-screen bg-[#f6f7fb] text-[#141838]">
      {/* Mobile backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-[#e4e7f2] bg-white transition-transform lg:static lg:translate-x-0',
          mobileOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-[#e4e7f2] px-5">
          <Link href="/dashboard" className="font-display text-xl font-extrabold tracking-wider">
            INSCRIVA<span className="text-[#087f6b]">.</span>
          </Link>
          <button
            className="rounded-lg p-1 text-[#5d6484] lg:hidden"
            onClick={() => setMobileOpen(false)}
            aria-label="Close menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {user.memberships.length > 0 && (
          <div className="border-b border-[#e4e7f2] px-4 py-3">
            <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-[#5d6484]">
              Institution Workspace
            </label>
            {user.memberships.length > 1 ? (
              <select
                value={user.activeInstitutionId || ''}
                onChange={(e) => handleSwitchInstitution(e.target.value)}
                className="w-full rounded-lg border border-[#dce0f0] bg-[#f8f9fd] px-2.5 py-1.5 text-xs font-semibold text-[#141838]"
              >
                {user.memberships.map((m) => (
                  <option key={m.institutionId} value={m.institutionId}>
                    {m.institutionName}
                  </option>
                ))}
              </select>
            ) : (
              <p className="truncate text-xs font-semibold text-[#141838]">
                {activeInst?.institutionName || 'Workspace'}
              </p>
            )}
          </div>
        )}

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {allNav.map(({ href, label, icon: Icon }) => {
            const active = pathname === href || pathname.startsWith(href + '/');
            return (
              <Link
                key={href}
                href={href}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition',
                  active
                    ? 'bg-[#f0effc] font-semibold text-[#5b47e0]'
                    : 'text-[#5d6484] hover:bg-slate-50 hover:text-[#141838]',
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-[#e4e7f2] p-4">
          <div className="mb-3 min-w-0">
            <p className="truncate text-xs font-bold text-[#141838]">{user.fullName}</p>
            <p className="truncate text-[11px] text-[#5d6484]">{user.email}</p>
            <span className="mt-1 inline-block rounded bg-[#eaf6f2] px-2 py-0.5 text-[10px] font-bold text-[#087f6b]">
              {user.role.replace(/_/g, ' ')}
            </span>
          </div>
          <button
            onClick={handleLogout}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#dce0f0] py-2 text-xs font-semibold text-[#5d6484] hover:bg-slate-50 hover:text-[#dc2626]"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-[#e4e7f2] bg-white px-4 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              className="rounded-lg border border-[#dce0f0] p-2 text-[#141838] lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <span className="text-sm font-semibold text-[#5d6484]">
              {activeInst?.institutionName || 'INSCRIVA Platform'}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/applications"
              className="rounded-xl bg-[#5b47e0] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#4b38c9]"
            >
              + New Application
            </Link>
            <button
              onClick={() => router.push('/settings')}
              className="relative rounded-xl border border-[#dce0f0] p-2 text-[#5d6484] hover:bg-slate-50"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
              {unread > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#dc2626] text-[10px] font-bold text-white">
                  {unread > 9 ? '9+' : unread}
                </span>
              )}
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
