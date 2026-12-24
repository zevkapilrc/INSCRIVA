'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  AreaChart,
  Area,
  CartesianGrid,
} from 'recharts';
import { Users, CheckCircle2, Clock, Armchair, FileWarning, GraduationCap } from 'lucide-react';
import { Card, LoadingRows, StatusBadge } from '@/components/ui';
import { formatDate } from '@/lib/utils';

interface DashboardData {
  summary: {
    totalApplications: number;
    submitted: number;
    initialScreening: number;
    documentVerification: number;
    underReview: number;
    approved: number;
    rejected: number;
    waitlisted: number;
    enrolled: number;
    withdrawn: number;
    totalSanctionedSeats: number;
    totalAllocatedSeats: number;
    availableSeats: number;
    pendingDocuments: number;
    averageCgpa: number;
  };
  byDepartment: Array<{ id: string; code: string; name: string; applications: number }>;
  byCourse: Array<{
    id: string;
    code: string;
    name: string;
    applications: number;
    sanctionedSeats: number;
    allocatedSeats: number;
    availableSeats: number;
  }>;
  dailyTrend: Array<{ date: string; count: number }>;
  recentApplications: Array<{
    id: string;
    applicationNumber: string;
    status: string;
    submittedAt: string;
    student: { fullName: string; email: string; cgpa: number | null };
    course: { code: string; name: string };
    department: { code: string };
  }>;
  recentAudit: Array<{
    id: string;
    action: string;
    actorEmail: string | null;
    createdAt: string;
  }>;
  upcomingCampaigns: Array<{ id: string; title: string; closesAt: string; slug: string }>;
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/dashboard')
      .then(async (r) => {
        const json = await r.json();
        if (!r.ok) throw new Error(json.error || 'Failed to load dashboard');
        setData(json);
      })
      .catch((e) => setError(e.message));
  }, []);

  if (error) {
    return (
      <Card className="border-red-200 bg-red-50 text-sm text-red-700">
        {error}
      </Card>
    );
  }
  if (!data) return <LoadingRows rows={6} />;

  const s = data.summary;
  const kpis = [
    { label: 'Total Applications', value: s.totalApplications, note: `${s.submitted} newly submitted`, icon: Users },
    { label: 'Under Review', value: s.initialScreening + s.documentVerification + s.underReview, note: `${s.documentVerification} in doc verification`, icon: Clock },
    { label: 'Approved', value: s.approved, note: `${s.enrolled} enrollment confirmed`, icon: CheckCircle2 },
    { label: 'Available Seats', value: s.availableSeats, note: `${s.totalAllocatedSeats} / ${s.totalSanctionedSeats} allocated`, icon: Armchair },
    { label: 'Pending Documents', value: s.pendingDocuments, note: 'Awaiting verification', icon: FileWarning },
    { label: 'Average CGPA', value: s.averageCgpa.toFixed(2), note: 'Across applicants', icon: GraduationCap },
  ];

  const funnel = [
    { stage: 'Submitted', count: s.totalApplications },
    { stage: 'Screening', count: s.initialScreening + s.documentVerification + s.underReview + s.approved + s.enrolled },
    { stage: 'Approved', count: s.approved + s.enrolled },
    { stage: 'Enrolled', count: s.enrolled },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#141838]">Admission Dashboard</h1>
          <p className="text-sm text-[#5d6484]">Live metrics queried directly from PostgreSQL.</p>
        </div>
        <div className="flex gap-2">
          <Link
            href="/exports"
            className="rounded-xl border border-[#dce0f0] bg-white px-4 py-2 text-xs font-semibold text-[#141838] hover:bg-slate-50"
          >
            Export CSV
          </Link>
          <Link
            href="/forms"
            className="rounded-xl bg-[#087f6b] px-4 py-2 text-xs font-semibold text-white hover:bg-[#066757]"
          >
            Manage Forms
          </Link>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {kpis.map(({ label, value, note, icon: Icon }) => (
          <Card key={label}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#5d6484]">{label}</span>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#f0effc] text-[#5b47e0]">
                <Icon className="h-4 w-4" />
              </span>
            </div>
            <div className="font-display mt-3 text-3xl font-extrabold text-[#141838]">{value}</div>
            <p className="mt-1 text-xs text-[#5d6484]">{note}</p>
          </Card>
        ))}
      </div>

      {/* Charts */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <h2 className="text-sm font-bold text-[#141838]">30-Day Application Trend</h2>
          <div className="mt-4 h-64">
            {data.dailyTrend.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-[#5d6484]">
                No applications submitted in the last 30 days.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.dailyTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#eef0f7" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Area type="monotone" dataKey="count" stroke="#5b47e0" fill="#e9e6fc" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>

        <Card>
          <h2 className="text-sm font-bold text-[#141838]">Applications by Department</h2>
          <div className="mt-4 h-64">
            {data.byDepartment.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-[#5d6484]">
                Create departments to track application demand.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.byDepartment}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#eef0f7" />
                  <XAxis dataKey="code" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="applications" fill="#087f6b" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>
      </div>

      {/* Funnel + Recent Applications */}
      <div className="grid gap-5 lg:grid-cols-3">
        <Card>
          <h2 className="text-sm font-bold text-[#141838]">Admission Conversion Funnel</h2>
          <div className="mt-4 space-y-3">
            {funnel.map((step) => {
              const pct = s.totalApplications > 0 ? Math.round((step.count / s.totalApplications) * 100) : 0;
              return (
                <div key={step.stage}>
                  <div className="mb-1 flex justify-between text-xs font-semibold">
                    <span>{step.stage}</span>
                    <span className="text-[#5d6484]">
                      {step.count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-[#5b47e0]" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        <Card className="lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#141838]">Recent Applications</h2>
            <Link href="/applications" className="text-xs font-semibold text-[#5b47e0] hover:underline">
              View all
            </Link>
          </div>
          {data.recentApplications.length === 0 ? (
            <p className="py-8 text-center text-sm text-[#5d6484]">
              No applications yet. Create one or share your published admission form link.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#e4e7f2] text-xs text-[#5d6484]">
                  <tr>
                    <th className="py-2 pr-3">ID</th>
                    <th className="py-2 pr-3">Student</th>
                    <th className="py-2 pr-3">Dept</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2">Submitted</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef0f7]">
                  {data.recentApplications.map((a) => (
                    <tr key={a.id}>
                      <td className="py-2.5 pr-3 font-mono text-xs font-semibold">{a.applicationNumber}</td>
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold">{a.student.fullName}</div>
                        <div className="text-xs text-[#5d6484]">{a.student.email}</div>
                      </td>
                      <td className="py-2.5 pr-3 text-xs">{a.department.code}</td>
                      <td className="py-2.5 pr-3">
                        <StatusBadge status={a.status} />
                      </td>
                      <td className="py-2.5 text-xs text-[#5d6484]">{formatDate(a.submittedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      {/* Upcoming deadlines + Audit */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <h2 className="text-sm font-bold text-[#141838]">Upcoming Admission Deadlines</h2>
          {data.upcomingCampaigns.length === 0 ? (
            <p className="mt-3 text-sm text-[#5d6484]">No active campaign deadlines scheduled.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {data.upcomingCampaigns.map((c) => (
                <li key={c.id} className="flex items-center justify-between rounded-xl border border-[#eef0f7] px-3 py-2 text-sm">
                  <span className="font-semibold">{c.title}</span>
                  <span className="text-xs text-[#5d6484]">Closes {formatDate(c.closesAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <h2 className="text-sm font-bold text-[#141838]">Recent Administrative Activity</h2>
          {data.recentAudit.length === 0 ? (
            <p className="mt-3 text-sm text-[#5d6484]">No recent activity recorded.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {data.recentAudit.map((log) => (
                <li key={log.id} className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#141838]">{log.action.replace(/_/g, ' ')}</span>
                  <span className="text-[#5d6484]">
                    {log.actorEmail || 'System'} · {formatDate(log.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
