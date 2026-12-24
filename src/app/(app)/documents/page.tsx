'use client';

import React, { useEffect, useState } from 'react';
import { Button, Card, EmptyState, LoadingRows, StatusBadge } from '@/components/ui';
import { formatDateTime } from '@/lib/utils';

interface DocItem {
  id: string;
  documentType: string;
  originalName: string;
  sizeBytes: number;
  mimeType: string;
  verificationStatus: string;
  uploadedAt: string;
  student: { fullName: string; email: string };
  application: { applicationNumber: string } | null;
}

export default function DocumentsPage() {
  const [items, setItems] = useState<DocItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('');
  const [toast, setToast] = useState('');

  async function load() {
    setLoading(true);
    const qs = filter ? `?status=${filter}` : '';
    const res = await fetch(`/api/documents${qs}`);
    const data = await res.json();
    setItems(data.items || []);
    setLoading(false);
  }

  useEffect(() => { load(); }, [filter]);

  async function verify(id: string, status: string) {
    const remarks = window.prompt(`Add verification remark for ${status}:`) || '';
    const res = await fetch(`/api/documents/${id}/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, remarks }),
    });
    if (res.ok) {
      setToast(`Document marked ${status}`);
      load();
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold">Document Verification Center</h1>
          <p className="text-sm text-[#5d6484]">Private object storage with content-type inspection and officer verification audit trail.</p>
        </div>
        <select value={filter} onChange={(e) => setFilter(e.target.value)} className="rounded-xl border border-[#dce0f0] bg-white px-3 py-2 text-sm">
          <option value="">All statuses</option>
          <option value="PENDING">Pending</option>
          <option value="VERIFIED">Verified</option>
          <option value="REJECTED">Rejected</option>
          <option value="RESUBMISSION_REQUIRED">Resubmission Required</option>
        </select>
      </div>

      {toast && <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm text-emerald-800">{toast}</div>}

      {loading ? (
        <LoadingRows rows={5} />
      ) : items.length === 0 ? (
        <EmptyState title="No documents uploaded" description="Uploaded marksheets, photos, and certificates will appear here for verification." />
      ) : (
        <Card className="overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#e4e7f2] bg-slate-50 text-xs text-[#5d6484]">
                <tr>
                  <th className="p-3">Document</th>
                  <th className="p-3">Student</th>
                  <th className="p-3">Application</th>
                  <th className="p-3">Size</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Uploaded</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eef0f7]">
                {items.map((d) => (
                  <tr key={d.id}>
                    <td className="p-3">
                      <div className="font-semibold">{d.documentType.replace(/_/g, ' ')}</div>
                      <div className="text-xs text-[#5d6484]">{d.originalName}</div>
                    </td>
                    <td className="p-3 text-xs">{d.student.fullName}</td>
                    <td className="p-3 font-mono text-xs">{d.application?.applicationNumber || '—'}</td>
                    <td className="p-3 text-xs">{(d.sizeBytes / 1024).toFixed(1)} KB</td>
                    <td className="p-3"><StatusBadge status={d.verificationStatus} /></td>
                    <td className="p-3 text-xs text-[#5d6484]">{formatDateTime(d.uploadedAt)}</td>
                    <td className="p-3 text-right">
                      <div className="flex justify-end gap-1.5">
                        <a href={`/api/documents/${d.id}/download`} className="rounded-lg border border-[#dce0f0] px-2.5 py-1 text-xs font-semibold hover:bg-slate-50">
                          Download
                        </a>
                        <Button size="sm" variant="teal" onClick={() => verify(d.id, 'VERIFIED')}>Verify</Button>
                        <Button size="sm" variant="danger" onClick={() => verify(d.id, 'REJECTED')}>Reject</Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
