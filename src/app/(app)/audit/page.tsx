'use client';

import React, { useEffect, useState } from 'react';
import { Card, LoadingRows } from '@/components/ui';
import { formatDateTime } from '@/lib/utils';

interface AuditItem {
  id: string;
  action: string;
  actorEmail: string | null;
  targetType: string;
  targetId: string | null;
  ipAddress: string | null;
  createdAt: string;
}

export default function AuditPage() {
  const [items, setItems] = useState<AuditItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/audit-logs')
      .then((r) => r.json())
      .then((d) => setItems(d.items || []))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingRows rows={6} />;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-extrabold">Audit Logs</h1>
        <p className="text-sm text-[#5d6484]">Immutable record of authentication, workflow, document, export, and configuration events.</p>
      </div>
      <Card className="overflow-hidden p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#e4e7f2] bg-slate-50 text-[#5d6484]">
              <tr>
                <th className="p-3">Action</th>
                <th className="p-3">Actor</th>
                <th className="p-3">Target</th>
                <th className="p-3">IP</th>
                <th className="p-3">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eef0f7]">
              {items.length === 0 ? (
                <tr><td colSpan={5} className="p-6 text-center text-[#5d6484]">No audit entries yet.</td></tr>
              ) : items.map((log) => (
                <tr key={log.id}>
                  <td className="p-3 font-mono font-semibold text-[#5b47e0]">{log.action}</td>
                  <td className="p-3">{log.actorEmail || 'Public / System'}</td>
                  <td className="p-3">{log.targetType}</td>
                  <td className="p-3 font-mono text-[#5d6484]">{log.ipAddress || '—'}</td>
                  <td className="p-3 text-[#5d6484]">{formatDateTime(log.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
