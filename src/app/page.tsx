import Link from 'next/link';
import { ArrowRight, CheckCircle2, FileSpreadsheet, ShieldCheck, Building2, FileText } from 'lucide-react';

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[#f6f7fb] text-[#141838]">
      <header className="sticky top-0 z-20 border-b border-[#e4e7f2] bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-20 max-w-7xl items-center justify-between px-6">
          <Link href="/" className="font-display text-2xl font-extrabold tracking-wider text-[#141838]">
            INSCRIVA<span className="text-[#087f6b]">.</span>
          </Link>
          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="rounded-xl border border-[#dce0f0] bg-white px-4 py-2 text-sm font-semibold text-[#141838] hover:bg-slate-50"
            >
              Sign in
            </Link>
            <Link
              href="/login?mode=register"
              className="rounded-xl bg-[#5b47e0] px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-[#4b38c9]"
            >
              Onboard Institution
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-12 lg:py-16">
        <section className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-5">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#d6e8e2] bg-[#f4faf8] px-3.5 py-1.5 text-xs font-bold tracking-widest text-[#087f6b]">
              <span className="h-2 w-2 rounded-full bg-[#087f6b]" />
              COLLEGE ADMISSION MANAGEMENT SAAS
            </span>
            <h1 className="font-display mt-6 text-4xl font-extrabold leading-[1.06] tracking-tight sm:text-5xl xl:text-6xl">
              Student records,
              <span className="block text-[#087f6b]">beautifully in order.</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-7 text-[#5d6484] sm:text-lg">
              INSCRIVA 2.0 helps colleges run multi-tenant admission campaigns, build versioned
              forms, verify documents, manage seat allocations, and export audit-ready CSV reports.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href="/login?mode=register"
                className="inline-flex items-center gap-2 rounded-xl bg-[#5b47e0] px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-[#4b38c9]"
              >
                Create institution workspace
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/login"
                className="inline-flex items-center gap-2 rounded-xl border border-[#dce0f0] bg-white px-5 py-3 text-sm font-semibold text-[#141838] hover:bg-slate-50"
              >
                Open dashboard
              </Link>
            </div>
            <div className="mt-8 flex flex-wrap gap-5 text-xs font-semibold text-[#5d6484]">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-[#087f6b]" /> Multi-tenant isolation
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-[#087f6b]" /> PostgreSQL + Prisma
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-[#087f6b]" /> DPDP-aware audit logs
              </span>
            </div>
          </div>

          <div className="relative flex items-center justify-center lg:col-span-7">
            <div
              className="pointer-events-none absolute h-[78%] w-[78%] rounded-full bg-[radial-gradient(circle,rgba(8,127,107,0.18),rgba(91,71,224,0.12)_50%,transparent_75%)] blur-2xl"
              aria-hidden="true"
            />
            <img
              src="/campus-hero.png"
              alt="Illustrated college campus with academic buildings and student identity card"
              className="relative z-10 mx-auto w-full max-w-2xl rounded-3xl object-contain drop-shadow-[0_28px_44px_rgba(24,42,67,0.18)] lg:max-w-[780px] xl:scale-[1.04]"
            />
          </div>
        </section>

        <section className="mt-20 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: Building2,
              title: 'Multi-Institution Workspaces',
              desc: 'Strict tenant isolation, role-based access control, and a Platform Super Admin console.',
            },
            {
              icon: FileText,
              title: 'Versioned Form Builder',
              desc: 'No-code admission forms with immutable versions so historical submissions never break.',
            },
            {
              icon: ShieldCheck,
              title: 'Document Verification',
              desc: 'Private uploads with content-type inspection, verification history, and officer review.',
            },
            {
              icon: FileSpreadsheet,
              title: 'CSV Export Studio',
              desc: 'Custom columns, filtering, live preview, UTF-8 BOM, formula-injection protection, and history.',
            },
          ].map(({ icon: Icon, title, desc }) => (
            <div key={title} className="rounded-2xl border border-[#e4e7f2] bg-white p-5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#f0effc] text-[#5b47e0]">
                <Icon className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-sm font-bold text-[#141838]">{title}</h3>
              <p className="mt-1.5 text-sm leading-6 text-[#5d6484]">{desc}</p>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}
