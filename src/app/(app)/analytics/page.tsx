'use client';

import React, { useEffect, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, PieChart, Pie, Cell } from 'recharts';
import { Card, LoadingRows } from '@/components/ui';

const COLORS = ['#5b47e0', '#087f6b', '#f59e0b', '#dc2626', '#64748b', '#0284c7'];

export default function AnalyticsPage() {
  const [data, setData] = useState<{
    summary: Record<string, number>;
    byCourse: Array<{ code: string; name: string; applications: number; sanctionedSeats: number; allocatedSeats: number }>;
    byDepartment: Array<{ code: string; applications: number }>;
  } | null>(null);

  useEffect(() => {
    fetch('/api/dashboard').then((r) => r.json()).then(setData);
  }, []);

  if (!data) return <LoadingRows rows={6} />;

  const statusData = [
    { name: 'Submitted', value: data.summary.submitted || 0 },
    { name: 'Review', value: (data.summary.initialScreening || 0) + (data.summary.underReview || 0) + (data.summary.documentVerification || 0) },
    { name: 'Approved', value: data.summary.approved || 0 },
    { name: 'Enrolled', value: data.summary.enrolled || 0 },
    { name: 'Waitlisted', value: data.summary.waitlisted || 0 },
    { name: 'Rejected', value: data.summary.rejected || 0 },
  ].filter((x) => x.value > 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold">Admission Analytics & Intelligence</h1>
        <p className="text-sm text-[#5d6484]">Actual database metrics only — zero fabricated statistics.</p>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <h2 className="text-sm font-bold">Application Status Distribution</h2>
          <div className="mt-4 h-72">
            {statusData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-[#5d6484]">No applications recorded yet.</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={statusData} dataKey="value" nameKey="name" outerRadius={100} label>
                    {statusData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>

        <Card>
          <h2 className="text-sm font-bold">Seat Utilization by Course</h2>
          <div className="mt-4 h-72">
            {data.byCourse.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-[#5d6484]">No courses configured yet.</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.byCourse}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#eef0f7" />
                  <XAxis dataKey="code" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="sanctionedSeats" name="Sanctioned" fill="#e2e8f0" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="allocatedSeats" name="Allocated" fill="#087f6b" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
