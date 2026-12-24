'use client';

import React, { useEffect, useState } from 'react';
import { Download, Eye } from 'lucide-react';
import { Button, Card, LoadingRows } from '@/components/ui';
import { formatDateTime } from '@/lib/utils';

interface ColumnMeta { key: string; label: string; sensitive: boolean; }
interface HistoryItem {
  id: string;
  fileName: string;
  rowCount: number;
  columns: string[];
  createdAt: string;
  exportedBy: { fullName: string; email: string };
}

export default function ExportsPage() {
  const [availableColumns, setAvailableColumns] = useState<ColumnMeta[]>([]);
  const [selectedColumns, setSelectedColumns] = useState<string[]>([
    'applicationNumber', 'fullName', 'email', 'department', 'course', 'academicYear', 'status', 'cgpa', 'submittedAt',
  ]);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [filters, setFilters] = useState({ q: '', status: '', dateFrom: '', dateTo: '' });
  const [preview, setPreview] = useState<{ totalMatching: number; columns: Array<{ key: string; label: string }>; previewRows: Array<Record<string, unknown>> } | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  async function loadHistory() {
    setLoading(true);
    const res = await fetch('/api/exports');
    const data = await res.json();
    setAvailableColumns(data.availableColumns || []);
    setHistory(data.history || []);
    setLoading(false);
  }

  useEffect(() => { loadHistory(); }, []);

  const toggleCol = (key: string) =>
    setSelectedColumns((prev) => (prev.includes(key) ? prev.filter((c) => c !== key) : [...prev, key]));

  async function handlePreview() {
    const res = await fetch('/api/exports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ columns: selectedColumns, filters, previewOnly: true }),
    });
    if (res.ok) setPreview(await res.json());
  }

  async function handleExport() {
    setExporting(true);
    try {
      const res = await fetch('/api/exports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ columns: selectedColumns, filters, previewOnly: false }),
      });
      if (!res.ok) {
        const err = await res.json();
        window.alert(err.error || 'Export failed');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const disp = res.headers.get('Content-Disposition') || '';
      const match = disp.match(/filename="([^"]+)"/);
      a.href = url;
      a.download = match?.[1] || 'inscriva-export.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      loadHistory();
    } finally {
      setExporting(false);
    }
  }

  if (loading) return <LoadingRows rows={5} />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold">CSV Export Studio</h1>
        <p className="text-sm text-[#5d6484]">
          UTF-8 BOM Excel-compatible CSV exports with formula-injection protection, custom columns, and audit logging.
        </p>
      </div>

      <Card className="space-y-4">
        <h2 className="text-sm font-bold">1. Filter Records</h2>
        <div className="grid gap-3 sm:grid-cols-4">
          <input placeholder="Search keyword" value={filters.q} onChange={(e) => setFilters({ ...filters, q: e.target.value })} className="rounded-xl border border-[#dce0f0] px-3 py-2 text-sm" />
          <select value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })} className="rounded-xl border border-[#dce0f0] px-3 py-2 text-sm">
            <option value="">All statuses</option>
            <option value="SUBMITTED">Submitted</option>
            <option value="UNDER_REVIEW">Under Review</option>
            <option value="APPROVED">Approved</option>
            <option value="ENROLLMENT_CONFIRMED">Enrolled</option>
            <option value="REJECTED">Rejected</option>
          </select>
          <input type="date" value={filters.dateFrom} onChange={(e) => setFilters({ ...filters, dateFrom: e.target.value })} className="rounded-xl border border-[#dce0f0] px-3 py-2 text-sm" />
          <input type="date" value={filters.dateTo} onChange={(e) => setFilters({ ...filters, dateTo: e.target.value })} className="rounded-xl border border-[#dce0f0] px-3 py-2 text-sm" />
        </div>

        <h2 className="pt-2 text-sm font-bold">2. Select Columns ({selectedColumns.length})</h2>
        <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-4">
          {availableColumns.map((col) => (
            <label key={col.key} className="flex items-center gap-2 rounded-lg border border-[#eef0f7] px-3 py-2 text-xs font-medium hover:bg-slate-50">
              <input type="checkbox" checked={selectedColumns.includes(col.key)} onChange={() => toggleCol(col.key)} />
              <span>{col.label}</span>
              {col.sensitive && <span className="ml-auto rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-700">PII</span>}
            </label>
          ))}
        </div>

        <div className="flex flex-wrap gap-2 pt-2">
          <Button variant="secondary" onClick={handlePreview} disabled={selectedColumns.length === 0}>
            <Eye className="h-4 w-4" /> Preview Data
          </Button>
          <Button variant="teal" onClick={handleExport} disabled={exporting || selectedColumns.length === 0}>
            <Download className="h-4 w-4" /> {exporting ? 'Generating CSV…' : 'Download CSV'}
          </Button>
        </div>
      </Card>

      {preview && (
        <Card className="overflow-hidden p-0">
          <div className="border-b border-[#e4e7f2] px-4 py-3 text-xs font-semibold text-[#5d6484]">
            Previewing {preview.previewRows.length} of {preview.totalMatching} matching rows
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[#5d6484]">
                <tr>{preview.columns.map((c) => <th key={c.key} className="p-2.5">{c.label}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-[#eef0f7]">
                {preview.previewRows.map((row, idx) => (
                  <tr key={idx}>
                    {preview.columns.map((c) => <td key={c.key} className="p-2.5">{String(row[c.key] ?? '')}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Card>
        <h2 className="mb-3 text-sm font-bold">Export History</h2>
        {history.length === 0 ? (
          <p className="text-sm text-[#5d6484]">No exports recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#e4e7f2] text-[#5d6484]">
                <tr>
                  <th className="py-2 pr-3">File</th>
                  <th className="py-2 pr-3">Rows</th>
                  <th className="py-2 pr-3">Exported By</th>
                  <th className="py-2">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eef0f7]">
                {history.map((h) => (
                  <tr key={h.id}>
                    <td className="py-2 pr-3 font-mono font-semibold">{h.fileName}</td>
                    <td className="py-2 pr-3">{h.rowCount}</td>
                    <td className="py-2 pr-3">{h.exportedBy.fullName}</td>
                    <td className="py-2 text-[#5d6484]">{formatDateTime(h.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
