'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Search, X, Printer } from 'lucide-react';
import { Button, Card, EmptyState, LoadingRows, StatusBadge } from '@/components/ui';
import { formatDate, formatDateTime } from '@/lib/utils';

interface ApplicationItem {
  id: string;
  applicationNumber: string;
  status: string;
  submittedAt: string;
  admissionCategory: string;
  student: {
    id: string;
    regNo: string | null;
    fullName: string;
    email: string;
    phone: string;
    gender: string | null;
    cgpa: number | null;
    percentage: number | null;
  };
  department: { id: string; code: string; name: string };
  course: { id: string; code: string; name: string };
  academicYear: { id: string; code: string; name: string };
}

interface Department { id: string; code: string; name: string; }
interface Course { id: string; departmentId: string; code: string; name: string; }
interface AcademicYear { id: string; code: string; name: string; isCurrent: boolean; }

const STATUSES = [
  'SUBMITTED',
  'INITIAL_SCREENING',
  'DOCUMENT_VERIFICATION',
  'UNDER_REVIEW',
  'WAITLISTED',
  'APPROVED',
  'ENROLLMENT_CONFIRMED',
  'REJECTED',
  'WITHDRAWN',
];

export default function ApplicationsPage() {
  const [items, setItems] = useState<ApplicationItem[]>([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [page, setPage] = useState(1);

  const [departments, setDepartments] = useState<Department[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [showCreate, setShowCreate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    fullName: '',
    regNo: '',
    email: '',
    phone: '',
    gender: '',
    cgpa: '',
    percentage: '',
    departmentId: '',
    courseId: '',
    academicYearId: '',
    admissionCategory: 'GENERAL',
    previousSchool: '',
    passingYear: '',
  });

  // Detail modal
  const [detail, setDetail] = useState<Record<string, unknown> | null>(null);
  const [nextStatus, setNextStatus] = useState('');
  const [reason, setReason] = useState('');
  const [remark, setRemark] = useState('');

  const loadMeta = useCallback(async () => {
    const [d, c, a] = await Promise.all([
      fetch('/api/departments').then((r) => r.json()),
      fetch('/api/courses').then((r) => r.json()),
      fetch('/api/academic-years').then((r) => r.json()),
    ]);
    setDepartments(d.items || []);
    setCourses(c.items || []);
    setAcademicYears(a.items || []);
    const currentAy = (a.items || []).find((x: AcademicYear) => x.isCurrent) || a.items?.[0];
    setForm((prev) => ({
      ...prev,
      departmentId: prev.departmentId || d.items?.[0]?.id || '',
      courseId: prev.courseId || c.items?.[0]?.id || '',
      academicYearId: prev.academicYearId || currentAy?.id || '',
    }));
  }, []);

  const loadApps = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams({ page: String(page), pageSize: '20' });
      if (q) qs.set('q', q);
      if (status) qs.set('status', status);
      if (departmentId) qs.set('departmentId', departmentId);
      const res = await fetch(`/api/applications?${qs}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to fetch applications');
      setItems(data.items || []);
      setPagination(data.pagination || { page: 1, totalPages: 1, total: 0 });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load applications');
    } finally {
      setLoading(false);
    }
  }, [page, q, status, departmentId]);

  useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  useEffect(() => {
    loadApps();
  }, [loadApps]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const res = await fetch('/api/applications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          cgpa: form.cgpa ? Number(form.cgpa) : null,
          percentage: form.percentage ? Number(form.percentage) : null,
          passingYear: form.passingYear ? Number(form.passingYear) : null,
          consentAccepted: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.details?.[0]?.message || data.error || 'Failed to register student');
      setShowCreate(false);
      setForm((prev) => ({
        ...prev,
        fullName: '',
        regNo: '',
        email: '',
        phone: '',
        gender: '',
        cgpa: '',
        percentage: '',
        previousSchool: '',
        passingYear: '',
      }));
      setToast(`Registered ${data.application.applicationNumber}`);
      loadApps();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create application');
    } finally {
      setSaving(false);
    }
  }

  async function openDetail(id: string) {
    const res = await fetch(`/api/applications/${id}`);
    const data = await res.json();
    if (res.ok) {
      setDetail(data.application);
      setNextStatus(data.application.status);
      setReason('');
    }
  }

  async function handleTransition() {
    if (!detail || !nextStatus) return;
    const res = await fetch(`/api/applications/${detail.id}/transition`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ toStatus: nextStatus, reason }),
    });
    const data = await res.json();
    if (!res.ok) {
      setToast(data.error || 'Transition rejected');
      return;
    }
    setToast(`Status updated to ${nextStatus}`);
    openDetail(String(detail.id));
    loadApps();
  }

  async function handleAddRemark(e: React.FormEvent) {
    e.preventDefault();
    if (!detail || !remark.trim()) return;
    const res = await fetch(`/api/applications/${detail.id}/remarks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: remark, isInternal: true }),
    });
    if (res.ok) {
      setRemark('');
      openDetail(String(detail.id));
      setToast('Remark added');
    }
  }

  async function handleBulkStatus(targetStatus: string) {
    if (selectedIds.length === 0) return;
    const res = await fetch('/api/applications/bulk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        applicationIds: selectedIds,
        action: 'TRANSITION',
        toStatus: targetStatus,
        reason: 'Bulk workflow update',
      }),
    });
    const data = await res.json();
    setToast(`Updated ${data.succeeded?.length ?? 0} applications (${data.failed?.length ?? 0} skipped)`);
    setSelectedIds([]);
    loadApps();
  }

  const toggleSelect = (id: string) =>
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const filteredCourses = courses.filter((c) => !form.departmentId || c.departmentId === form.departmentId);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#141838]">Applications</h1>
          <p className="text-sm text-[#5d6484]">
            {pagination.total} total records · server-side search, filters, and workflow engine
          </p>
        </div>
        <Button onClick={() => setShowCreate(true)}>
          <Plus className="h-4 w-4" /> Register a student
        </Button>
      </div>

      {toast && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-800">
          {toast}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
          {error}
        </div>
      )}

      <Card className="p-4">
        <div className="flex flex-wrap gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#5d6484]" />
            <input
              value={q}
              onChange={(e) => { setQ(e.target.value); setPage(1); }}
              placeholder="Search name, application ID, email, phone, or register no."
              className="w-full rounded-xl border border-[#dce0f0] py-2 pl-9 pr-3 text-sm focus:border-[#5b47e0] focus:outline-none"
            />
          </div>
          <select
            value={status}
            onChange={(e) => { setStatus(e.target.value); setPage(1); }}
            className="rounded-xl border border-[#dce0f0] px-3 py-2 text-sm"
          >
            <option value="">All statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
            ))}
          </select>
          <select
            value={departmentId}
            onChange={(e) => { setDepartmentId(e.target.value); setPage(1); }}
            className="rounded-xl border border-[#dce0f0] px-3 py-2 text-sm"
          >
            <option value="">All departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>{d.code} — {d.name}</option>
            ))}
          </select>
        </div>

        {selectedIds.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-[#f0effc] px-4 py-2 text-xs">
            <span className="font-bold text-[#5b47e0]">{selectedIds.length} selected</span>
            <Button size="sm" variant="secondary" onClick={() => handleBulkStatus('INITIAL_SCREENING')}>
              Move to Screening
            </Button>
            <Button size="sm" variant="secondary" onClick={() => handleBulkStatus('DOCUMENT_VERIFICATION')}>
              Move to Doc Verification
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setSelectedIds([])}>
              Clear
            </Button>
          </div>
        )}
      </Card>

      {loading ? (
        <LoadingRows rows={6} />
      ) : items.length === 0 ? (
        <EmptyState
          title="No applications found"
          description="Register a student directly or share your published admission campaign form."
          action={<Button onClick={() => setShowCreate(true)}>Register a student</Button>}
        />
      ) : (
        <Card className="overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#e4e7f2] bg-slate-50/70 text-xs font-semibold text-[#5d6484]">
                <tr>
                  <th className="p-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.length === items.length && items.length > 0}
                      onChange={(e) => setSelectedIds(e.target.checked ? items.map((i) => i.id) : [])}
                    />
                  </th>
                  <th className="p-3">Application ID</th>
                  <th className="p-3">Student</th>
                  <th className="p-3">Department / Course</th>
                  <th className="p-3">CGPA</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Submitted</th>
                  <th className="p-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eef0f7]">
                {items.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50/60">
                    <td className="p-3">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(a.id)}
                        onChange={() => toggleSelect(a.id)}
                      />
                    </td>
                    <td className="p-3 font-mono text-xs font-semibold">{a.applicationNumber}</td>
                    <td className="p-3">
                      <div className="font-semibold text-[#141838]">{a.student.fullName}</div>
                      <div className="text-xs text-[#5d6484]">{a.student.email}</div>
                    </td>
                    <td className="p-3">
                      <div className="text-xs font-semibold">{a.department.code}</div>
                      <div className="text-xs text-[#5d6484]">{a.course.name}</div>
                    </td>
                    <td className="p-3 text-xs font-semibold">{a.student.cgpa ?? '—'}</td>
                    <td className="p-3"><StatusBadge status={a.status} /></td>
                    <td className="p-3 text-xs text-[#5d6484]">{formatDate(a.submittedAt)}</td>
                    <td className="p-3 text-right">
                      <Button size="sm" variant="secondary" onClick={() => openDetail(a.id)}>
                        Review
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t border-[#e4e7f2] px-4 py-3 text-xs text-[#5d6484]">
            <span>Page {pagination.page} of {pagination.totalPages} ({pagination.total} records)</span>
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                Previous
              </Button>
              <Button size="sm" variant="secondary" disabled={page >= pagination.totalPages} onClick={() => setPage(page + 1)}>
                Next
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* Register Student Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-xl font-bold">Register a student</h2>
              <button onClick={() => setShowCreate(false)} className="rounded-lg p-1 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#5d6484]">Full name *</label>
                <input required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="w-full rounded-xl border border-[#dce0f0] px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#5d6484]">Register number</label>
                <input value={form.regNo} onChange={(e) => setForm({ ...form, regNo: e.target.value })} className="w-full rounded-xl border border-[#dce0f0] px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#5d6484]">Email *</label>
                <input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full rounded-xl border border-[#dce0f0] px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#5d6484]">Mobile number *</label>
                <input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full rounded-xl border border-[#dce0f0] px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#5d6484]">Academic Year *</label>
                <select required value={form.academicYearId} onChange={(e) => setForm({ ...form, academicYearId: e.target.value })} className="w-full rounded-xl border border-[#dce0f0] px-3 py-2 text-sm">
                  <option value="">Select year</option>
                  {academicYears.map((ay) => <option key={ay.id} value={ay.id}>{ay.name}</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#5d6484]">Department *</label>
                <select required value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value, courseId: '' })} className="w-full rounded-xl border border-[#dce0f0] px-3 py-2 text-sm">
                  <option value="">Select department</option>
                  {departments.map((d) => <option key={d.id} value={d.id}>{d.code} — {d.name}</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#5d6484]">Course *</label>
                <select required value={form.courseId} onChange={(e) => setForm({ ...form, courseId: e.target.value })} className="w-full rounded-xl border border-[#dce0f0] px-3 py-2 text-sm">
                  <option value="">Select course</option>
                  {filteredCourses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#5d6484]">Category</label>
                <select value={form.admissionCategory} onChange={(e) => setForm({ ...form, admissionCategory: e.target.value })} className="w-full rounded-xl border border-[#dce0f0] px-3 py-2 text-sm">
                  <option>GENERAL</option>
                  <option>OBC</option>
                  <option>SC</option>
                  <option>ST</option>
                  <option>EWS</option>
                  <option>MANAGEMENT</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#5d6484]">CGPA (0–10)</label>
                <input type="number" step="0.01" min="0" max="10" value={form.cgpa} onChange={(e) => setForm({ ...form, cgpa: e.target.value })} className="w-full rounded-xl border border-[#dce0f0] px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#5d6484]">Gender</label>
                <select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })} className="w-full rounded-xl border border-[#dce0f0] px-3 py-2 text-sm">
                  <option value="">Prefer not to say</option>
                  <option>Male</option>
                  <option>Female</option>
                  <option>Other</option>
                </select>
              </div>
              <div className="sm:col-span-2 flex justify-end gap-2 pt-3">
                <Button type="button" variant="secondary" onClick={() => setShowCreate(false)}>Cancel</Button>
                <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Register student'}</Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Application Detail & Workflow Modal */}
      {detail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between border-b border-[#e4e7f2] pb-3">
              <div>
                <p className="font-mono text-xs font-semibold text-[#5b47e0]">{String(detail.applicationNumber)}</p>
                <h2 className="font-display text-xl font-bold">
                  {(detail.student as { fullName: string }).fullName}
                </h2>
              </div>
              <div className="flex items-center gap-2 no-print">
                <StatusBadge status={String(detail.status)} />
                <Button size="sm" variant="secondary" onClick={() => window.print()}>
                  <Printer className="h-3.5 w-3.5" /> Print
                </Button>
                <button onClick={() => setDetail(null)} className="rounded-lg p-1 hover:bg-slate-100">
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 text-sm">
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-xs font-bold uppercase text-[#5d6484]">Contact</p>
                <p className="mt-1">{(detail.student as { email: string }).email}</p>
                <p>{(detail.student as { phone: string }).phone}</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-xs font-bold uppercase text-[#5d6484]">Program</p>
                <p className="mt-1 font-semibold">{(detail.course as { name: string }).name}</p>
                <p className="text-xs text-[#5d6484]">
                  {(detail.department as { name: string }).name} · {(detail.academicYear as { name: string }).name}
                </p>
              </div>
            </div>

            {/* Workflow transition */}
            <div className="mt-5 rounded-xl border border-[#e4e7f2] p-4 no-print">
              <h3 className="text-xs font-bold uppercase text-[#5d6484]">Update Workflow Stage</h3>
              <div className="mt-2 flex flex-wrap gap-2">
                <select value={nextStatus} onChange={(e) => setNextStatus(e.target.value)} className="rounded-xl border border-[#dce0f0] px-3 py-2 text-sm">
                  {STATUSES.map((s) => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
                </select>
                <input
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Reason / note (required for Rejected/Withdrawn)"
                  className="flex-1 min-w-[200px] rounded-xl border border-[#dce0f0] px-3 py-2 text-sm"
                />
                <Button onClick={handleTransition}>Apply Stage</Button>
              </div>
            </div>

            {/* Remarks */}
            <div className="mt-5 no-print">
              <h3 className="mb-2 text-xs font-bold uppercase text-[#5d6484]">Internal Remarks</h3>
              <form onSubmit={handleAddRemark} className="flex gap-2">
                <input
                  value={remark}
                  onChange={(e) => setRemark(e.target.value)}
                  placeholder="Add an internal review note…"
                  className="flex-1 rounded-xl border border-[#dce0f0] px-3 py-2 text-sm"
                />
                <Button type="submit" variant="secondary">Add</Button>
              </form>
              <div className="mt-3 space-y-2">
                {((detail.remarks as Array<{ id: string; content: string; createdAt: string; author: { fullName: string } }>) || []).map((r) => (
                  <div key={r.id} className="rounded-xl bg-slate-50 p-3 text-xs">
                    <div className="font-semibold">{r.author.fullName} · {formatDateTime(r.createdAt)}</div>
                    <p className="mt-1 text-[#5d6484]">{r.content}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
