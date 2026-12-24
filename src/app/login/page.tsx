'use client';

import React, { useState, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  User,
} from 'lucide-react';
import { Button } from '@/components/ui';

function AuthBackground() {
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#f5f6fc]" aria-hidden="true">
      {/* Subtle architectural dot grid */}
      <div
        className="auth-dot-grid absolute inset-0 opacity-75"
        style={{
          maskImage: 'radial-gradient(ellipse at center, black 35%, transparent 85%)',
          WebkitMaskImage: 'radial-gradient(ellipse at center, black 35%, transparent 85%)',
        }}
      />

      {/* Soft ambient color washes */}
      <div className="animate-auth-drift absolute -left-24 -top-24 h-[420px] w-[420px] rounded-full bg-[#5b47e0]/14 blur-[90px]" />
      <div
        className="animate-auth-drift absolute -bottom-28 -right-20 h-[460px] w-[460px] rounded-full bg-[#087f6b]/14 blur-[100px]"
        style={{ animationDelay: '-6s' }}
      />
      <div
        className="animate-auth-drift absolute left-1/2 top-1/3 h-[280px] w-[280px] -translate-x-1/2 rounded-full bg-[#7c6cf0]/10 blur-[80px]"
        style={{ animationDelay: '-3s' }}
      />

      {/* Crisp geometric floating accents */}
      <div className="animate-auth-float absolute right-[10%] top-[14%] h-24 w-24 rounded-full border-[14px] border-[#5b47e0]/10" />
      <div
        className="animate-auth-float absolute bottom-[14%] left-[7%] h-20 w-20 rounded-3xl border-[10px] border-[#087f6b]/10"
        style={{ animationDelay: '-5s' }}
      />
      <div
        className="animate-auth-float absolute right-[24%] bottom-[10%] h-10 w-10 rounded-xl border-2 border-[#5b47e0]/15 bg-white/40 backdrop-blur-sm"
        style={{ animationDelay: '-2s' }}
      />
      <div
        className="animate-auth-float absolute left-[20%] top-[12%] h-3 w-3 rounded-full bg-[#087f6b]/30"
        style={{ animationDelay: '-4s' }}
      />
      <div
        className="animate-auth-float absolute right-[35%] top-[8%] h-2.5 w-2.5 rounded-full bg-[#5b47e0]/30"
        style={{ animationDelay: '-7s' }}
      />
    </div>
  );
}

function LoginContent() {
  const router = useRouter();
  const params = useSearchParams();
  const [mode, setMode] = useState<'login' | 'register'>(
    params.get('mode') === 'register' ? 'register' : 'login',
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showAdminPassword, setShowAdminPassword] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [reg, setReg] = useState({
    institutionName: '',
    institutionCode: '',
    institutionEmail: '',
    city: '',
    state: '',
    adminName: '',
    adminEmail: '',
    adminPassword: '',
  });

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Login failed');
      router.push('/dashboard');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in');
    } finally {
      setLoading(false);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/register-institution', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(reg),
      });
      const data = await res.json();
      if (!res.ok) {
        const detail = data.details?.[0]?.message;
        throw new Error(detail || data.error || 'Registration failed');
      }
      router.push('/dashboard');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register institution');
    } finally {
      setLoading(false);
    }
  }

  const inputClass =
    'w-full rounded-xl border border-[#d8dcef] bg-white px-3.5 py-2.5 text-sm text-[#141838] placeholder:text-[#949bb8] transition focus:border-[#5b47e0] focus:outline-none focus:ring-4 focus:ring-[#5b47e0]/10';

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center px-4 py-8 sm:px-6">
      <AuthBackground />

      {/* Top return link */}
      <div className="mb-5 flex w-full max-w-5xl items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#5d6484] transition hover:bg-white/80 hover:text-[#141838]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to home
        </Link>
        <span className="hidden items-center gap-1.5 rounded-full border border-[#d6e8e2] bg-white/80 px-3 py-1 text-[11px] font-semibold text-[#087f6b] backdrop-blur sm:inline-flex">
          <ShieldCheck className="h-3.5 w-3.5" />
          Secure Workspace Access
        </span>
      </div>

      {/* Main Split Card */}
      <div className="grid w-full max-w-5xl overflow-hidden rounded-3xl border border-[#e0e4f2] bg-white/95 shadow-[0_24px_70px_rgba(20,24,56,0.1)] backdrop-blur-xl lg:grid-cols-12">
        {/* Left Brand Panel */}
        <div className="relative hidden flex-col justify-between overflow-hidden bg-[#141838] p-10 text-white lg:col-span-5 lg:flex">
          {/* Subtle inner decorative glows */}
          <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-[#5b47e0]/35 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-20 -left-16 h-56 w-56 rounded-full bg-[#087f6b]/30 blur-3xl" />

          <div className="relative z-10">
            <Link href="/" className="font-display text-2xl font-extrabold tracking-wider">
              INSCRIVA<span className="text-[#3ee6c4]">.</span>
            </Link>
            <h2 className="font-display mt-8 text-3xl font-extrabold leading-tight tracking-tight">
              Admissions managed with clarity and trust.
            </h2>
            <p className="mt-3 text-sm leading-6 text-slate-300">
              One isolated workspace for applications, dynamic versioned forms, document
              verification, seat allocations, and audit-ready CSV exports.
            </p>

            <ul className="mt-8 space-y-3 text-xs text-slate-200">
              {[
                'Strict multi-tenant institution isolation',
                'Role-based access across 6 admission roles',
                'Immutable form versions & full audit trail',
                'Excel-compatible, formula-safe CSV exports',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#3ee6c4]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="relative z-10 mt-8 overflow-hidden rounded-2xl border border-white/10 bg-white/5 p-3 backdrop-blur-sm">
            <img
              src="/campus-hero.png"
              alt="INSCRIVA campus illustration"
              className="h-36 w-full rounded-xl object-cover object-center opacity-95"
            />
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="p-6 sm:p-10 lg:col-span-7">
          <div className="mb-6 flex flex-col gap-1 lg:hidden">
            <Link href="/" className="font-display text-2xl font-extrabold tracking-wider text-[#141838]">
              INSCRIVA<span className="text-[#087f6b]">.</span>
            </Link>
          </div>

          <div className="mb-6">
            <h1 className="font-display text-2xl font-extrabold text-[#141838]">
              {mode === 'login' ? 'Sign in to your workspace' : 'Register your institution'}
            </h1>
            <p className="mt-1 text-sm text-[#5d6484]">
              {mode === 'login'
                ? 'Enter your institutional email and password to continue.'
                : 'Provision an isolated admission management workspace in seconds.'}
            </p>
          </div>

          {/* Mode Tabs */}
          <div className="mb-6 flex rounded-xl border border-[#e4e7f2] bg-[#f4f5fb] p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`flex-1 rounded-lg py-2 text-sm font-semibold transition ${
                mode === 'login'
                  ? 'bg-white text-[#141838] shadow-sm'
                  : 'text-[#5d6484] hover:text-[#141838]'
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className={`flex-1 rounded-lg py-2 text-sm font-semibold transition ${
                mode === 'register'
                  ? 'bg-white text-[#141838] shadow-sm'
                  : 'text-[#5d6484] hover:text-[#141838]'
              }`}
            >
              Register Institution
            </button>
          </div>

          {error && (
            <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          {mode === 'login' ? (
            <form onSubmit={handleLogin} autoComplete="off" className="space-y-4">
              <div>
                <label
                  htmlFor="login-email"
                  className="mb-1.5 block text-xs font-semibold text-[#3d4466]"
                >
                  Email address
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#8c94b4]" />
                  <input
                    id="login-email"
                    name="inscriva_login_email"
                    type="email"
                    required
                    autoComplete="off"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@college.edu"
                    className={`${inputClass} pl-10`}
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="mb-1.5 block text-xs font-semibold text-[#3d4466]"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#8c94b4]" />
                  <input
                    id="login-password"
                    name="inscriva_login_password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className={`${inputClass} pl-10 pr-10`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-2.5 rounded-md p-1 text-[#8c94b4] transition hover:text-[#141838]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <Button type="submit" disabled={loading} className="mt-2 w-full py-3">
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Signing in…
                  </>
                ) : (
                  'Sign in to workspace'
                )}
              </Button>

              <p className="pt-2 text-center text-xs text-[#5d6484]">
                New institution?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setError('');
                  }}
                  className="font-semibold text-[#5b47e0] hover:underline"
                >
                  Create a workspace
                </button>
              </p>
            </form>
          ) : (
            <form onSubmit={handleRegister} autoComplete="off" className="grid gap-3.5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-[#3d4466]">
                  Institution name
                </label>
                <div className="relative">
                  <Building2 className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#8c94b4]" />
                  <input
                    required
                    autoComplete="off"
                    value={reg.institutionName}
                    onChange={(e) => setReg({ ...reg, institutionName: e.target.value })}
                    placeholder="e.g. St. Xavier Institute of Technology"
                    className={`${inputClass} pl-10`}
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#3d4466]">
                  Institution code
                </label>
                <input
                  required
                  autoComplete="off"
                  value={reg.institutionCode}
                  onChange={(e) =>
                    setReg({ ...reg, institutionCode: e.target.value.toUpperCase() })
                  }
                  placeholder="SXIT"
                  className={`${inputClass} font-mono uppercase`}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#3d4466]">
                  Official email
                </label>
                <input
                  type="email"
                  required
                  autoComplete="off"
                  value={reg.institutionEmail}
                  onChange={(e) => setReg({ ...reg, institutionEmail: e.target.value })}
                  placeholder="admissions@college.edu"
                  className={inputClass}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#3d4466]">City</label>
                <input
                  autoComplete="off"
                  value={reg.city}
                  onChange={(e) => setReg({ ...reg, city: e.target.value })}
                  placeholder="Chennai"
                  className={inputClass}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#3d4466]">State</label>
                <input
                  autoComplete="off"
                  value={reg.state}
                  onChange={(e) => setReg({ ...reg, state: e.target.value })}
                  placeholder="Tamil Nadu"
                  className={inputClass}
                />
              </div>

              <div className="sm:col-span-2 border-t border-[#e4e7f2] pt-3">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#087f6b]">
                  Administrator Account
                </p>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#3d4466]">Full name</label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#8c94b4]" />
                  <input
                    required
                    autoComplete="off"
                    value={reg.adminName}
                    onChange={(e) => setReg({ ...reg, adminName: e.target.value })}
                    placeholder="Admin full name"
                    className={`${inputClass} pl-10`}
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#3d4466]">
                  Admin email
                </label>
                <input
                  type="email"
                  required
                  autoComplete="off"
                  value={reg.adminEmail}
                  onChange={(e) => setReg({ ...reg, adminEmail: e.target.value })}
                  placeholder="admin@college.edu"
                  className={inputClass}
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-[#3d4466]">
                  Password (min 10 chars, uppercase, lowercase & digit)
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#8c94b4]" />
                  <input
                    type={showAdminPassword ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    value={reg.adminPassword}
                    onChange={(e) => setReg({ ...reg, adminPassword: e.target.value })}
                    placeholder="Create a strong password"
                    className={`${inputClass} pl-10 pr-10`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowAdminPassword((prev) => !prev)}
                    aria-label={showAdminPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-2.5 rounded-md p-1 text-[#8c94b4] transition hover:text-[#141838]"
                  >
                    {showAdminPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="sm:col-span-2 pt-2">
                <Button type="submit" disabled={loading} className="w-full py-3">
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Provisioning workspace…
                    </>
                  ) : (
                    'Create institution workspace'
                  )}
                </Button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#f5f6fc]" />}>
      <LoginContent />
    </Suspense>
  );
}
