'use client';

import React, { useEffect, useState } from 'react';
import { Button, Card, LoadingRows, StatusBadge } from '@/components/ui';

interface InstRow {
  id: string;
  name: string;
  code: string;
  slug: string;
  status: string;
  _count: { applications: number; memberships: number; courses: number };
}

export default function PlatformAdminPage() {
  const [data, setData] = useState<{ institutions: InstRow[]; stats: Record<string, number> } | null>(null);
  const [error, setError] = useState('');

  async function load() {
    const res = await fetch('/api/platform/institutions');
    const json = await res.json();
    if (!res.ok) { setError(json.error || 'Access denied'); return; }
    setData(json);
  }

  useEffect(() => { load(); }, []);

  async function setStatus(id: string, status: string) {
    await fetch(`/api/platform/institutions/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    load();
  }

  if (error) return <Card className="border-red-200 bg-red-50 text-sm text-red-700">{error}</Card>;
  if (!data) return <LoadingRows rows={5} />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold">Platform Super Admin</h1>
        <p className="text-sm text-[#5d6484]">Manage registered institutions, platform users, and tenant status.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-4">
        <Card><p className="text-xs text-[#5d6484]">Institutions</p><div className="font-display mt-1 text-2xl font-extrabold">{data.stats.totalInstitutions}</div></Card>
        <Card><p className="text-xs text-[#5d6484]">Active</p><div className="font-display mt-1 text-2xl font-extrabold text-[#087f6b]">{data.stats.activeInstitutions}</div></Card>
        <Card><p className="text-xs text-[#5d6484]">Total Users</p><div className="font-display mt-1 text-2xl font-extrabold">{data.stats.totalUsers}</div></Card>
        <Card><p className="text-xs text-[#5d6484]">Total Applications</p><div className="font-display mt-1 text-2xl font-extrabold">{data.stats.totalApplications}</div></Card>
      </div>
      <Card className="overflow-hidden p-0">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#e4e7f2] bg-slate-50 text-xs text-[#5d6484]">
            <tr>
              <th className="p-3">Institution</th>
              <th className="p-3">Applications</th>
              <th className="p-3">Users</th>
              <th className="p-3">Status</th>
              <th className="p-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#eef0f7]">
            {data.institutions.map((inst) => (
              <tr key={inst.id}>
                <td className="p-3">
                  <div className="font-semibold">{inst.name}</div>
                  <div className="font-mono text-xs text-[#5d6484]">{inst.code} · /{inst.slug}</div>
                </td>
                <td className="p-3">{inst._count.applications}</td>
                <td className="p-3">{inst._count.memberships}</td>
                <td className="p-3"><StatusBadge status={inst.status} /></td>
                <td className="p-3 text-right">
                  {inst.status !== 'ACTIVE' ? (
                    <Button size="sm" variant="teal" onClick={() => setStatus(inst.id, 'ACTIVE')}>Activate</Button>
                  ) : (
                    <Button size="sm" variant="danger" onClick={() => setStatus(inst.id, 'SUSPENDED')}>Suspend</Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
