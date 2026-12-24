'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { CheckCircle2 } from 'lucide-react';
import { Button, Card } from '@/components/ui';

interface PublicPayload {
  institution: { id: string; name: string; slug: string; city: string | null; state: string | null };
  campaign: { id: string; title: string; description: string | null; confirmationMessage: string | null; academicYear: { name: string } };
  form: { publishedVersionId: string | null; versions: Array<{ id: string; fields: Array<{ fieldKey: string; label: string; type: string; required: boolean; options?: string[] }> }> } | null;
  departments: Array<{ id: string; code: string; name: string }>;
  courses: Array<{ id: string; departmentId: string; code: string; name: string }>;
}

export default function PublicApplyPage() {
  const params = useParams<{ institutionSlug: string; campaignSlug: string }>();
  const [data, setData] = useState<PublicPayload | null>(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState<{ applicationNumber: string; message: string } | null>(null);

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    gender: '',
    dateOfBirth: '',
    departmentId: '',
    courseId: '',
    admissionCategory: 'GENERAL',
    previousSchool: '',
    passingYear: '',
    cgpa: '',
    percentage: '',
    guardianName: '',
    guardianPhone: '',
    consentAccepted: false,
  });
  const [responses, setResponses] = useState<Record<string, unknown>>({});

  useEffect(() => {
    fetch(`/api/public/apply/${params.institutionSlug}/${params.campaignSlug}`)
      .then(async (r) => {
        const json = await r.json();
        if (!r.ok) throw new Error(json.error || 'Campaign unavailable');
        setData(json);
        if (json.departments?.[0]?.id) {
          setForm((prev) => ({ ...prev, departmentId: json.departments[0].id }));
        }
      })
      .catch((e) => setError(e.message));
  }, [params.institutionSlug, params.campaignSlug]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.consentAccepted) {
      setError('Please accept the data processing consent to submit your application.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const res = await fetch(`/api/public/apply/${params.institutionSlug}/${params.campaignSlug}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          passingYear: form.passingYear ? Number(form.passingYear) : null,
          cgpa: form.cgpa ? Number(form.cgpa) : null,
          percentage: form.percentage ? Number(form.percentage) : null,
          responses,
          formVersionId: data?.form?.versions?.[0]?.id || null,
          idempotencyKey: `${form.email}-${form.courseId}-${new Date().toISOString().slice(0, 10)}`,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.details?.[0]?.message || json.error || 'Submission failed');
      setSubmitted(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit application');
    } finally {
      setSubmitting(false);
    }
  }

  if (submitted) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f6f7fb] p-6">
        <Card className="max-w-md text-center p-8">
          <CheckCircle2 className="mx-auto h-12 w-12 text-[#087f6b]" />
          <h1 className="font-display mt-4 text-2xl font-extrabold">Application Received</h1>
          <p className="mt-2 font-mono text-sm font-bold text-[#5b47e0]">{submitted.applicationNumber}</p>
          <p className="mt-3 text-sm text-[#5d6484]">{submitted.message}</p>
        </Card>
      </div>
    );
  }

  if (!data && !error) {
    return <div className="flex min-h-screen items-center justify-center bg-[#f6f7fb] text-sm text-[#5d6484]">Loading admission form…</div>;
  }

  const courses = (data?.courses || []).filter((c) => !form.departmentId || c.departmentId === form.departmentId);
  const customFields = data?.form?.versions?.[0]?.fields || [];

  return (
    <div className="min-h-screen bg-[#f6f7fb] py-10 px-4">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="text-center">
          <p className="font-display text-lg font-extrabold tracking-wider text-[#5b47e0]">INSCRIVA.</p>
          <h1 className="font-display mt-2 text-3xl font-extrabold text-[#141838]">
            {data?.institution.name || 'Admission Application'}
          </h1>
          <p className="mt-1 text-sm text-[#5d6484]">
            {data?.campaign.title} · {data?.campaign.academicYear.name}
          </p>
        </div>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
        )}

        {data && (
          <Card className="p-6 sm:p-8">
            <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2 border-b border-[#eef0f7] pb-2 text-xs font-bold uppercase tracking-wider text-[#087f6b]">
                Personal & Program Details
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Full Name *</label>
                <input required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="w-full rounded-xl border border-[#dce0f0] px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Email *</label>
                <input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full rounded-xl border border-[#dce0f0] px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Mobile Number *</label>
                <input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full rounded-xl border border-[#dce0f0] px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Date of Birth</label>
                <input type="date" value={form.dateOfBirth} onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })} className="w-full rounded-xl border border-[#dce0f0] px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Department *</label>
                <select required value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value, courseId: '' })} className="w-full rounded-xl border border-[#dce0f0] px-3 py-2 text-sm">
                  <option value="">Select department</option>
                  {data.departments.map((d) => <option key={d.id} value={d.id}>{d.code} — {d.name}</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Course *</label>
                <select required value={form.courseId} onChange={(e) => setForm({ ...form, courseId: e.target.value })} className="w-full rounded-xl border border-[#dce0f0] px-3 py-2 text-sm">
                  <option value="">Select course</option>
                  {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Previous School / College</label>
                <input value={form.previousSchool} onChange={(e) => setForm({ ...form, previousSchool: e.target.value })} className="w-full rounded-xl border border-[#dce0f0] px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Percentage / CGPA</label>
                <input type="number" step="0.01" min="0" max="10" placeholder="CGPA (0–10)" value={form.cgpa} onChange={(e) => setForm({ ...form, cgpa: e.target.value })} className="w-full rounded-xl border border-[#dce0f0] px-3 py-2 text-sm" />
              </div>

              {customFields.length > 0 && (
                <>
                  <div className="sm:col-span-2 border-b border-[#eef0f7] pb-2 pt-3 text-xs font-bold uppercase tracking-wider text-[#087f6b]">
                    Additional Information
                  </div>
                  {customFields.map((f) => (
                    <div key={f.fieldKey} className={f.type === 'LONG_TEXT' ? 'sm:col-span-2' : ''}>
                      <label className="mb-1 block text-xs font-semibold">
                        {f.label} {f.required && '*'}
                      </label>
                      {f.type === 'LONG_TEXT' ? (
                        <textarea
                          required={f.required}
                          rows={3}
                          onChange={(e) => setResponses({ ...responses, [f.fieldKey]: e.target.value })}
                          className="w-full rounded-xl border border-[#dce0f0] px-3 py-2 text-sm"
                        />
                      ) : f.type === 'YES_NO' ? (
                        <select
                          required={f.required}
                          onChange={(e) => setResponses({ ...responses, [f.fieldKey]: e.target.value })}
                          className="w-full rounded-xl border border-[#dce0f0] px-3 py-2 text-sm"
                        >
                          <option value="">Select</option>
                          <option value="Yes">Yes</option>
                          <option value="No">No</option>
                        </select>
                      ) : f.type === 'CHECKBOX' ? (
                        <input
                          type="checkbox"
                          onChange={(e) => setResponses({ ...responses, [f.fieldKey]: e.target.checked })}
                        />
                      ) : (
                        <input
                          required={f.required}
                          onChange={(e) => setResponses({ ...responses, [f.fieldKey]: e.target.value })}
                          className="w-full rounded-xl border border-[#dce0f0] px-3 py-2 text-sm"
                        />
                      )}
                    </div>
                  ))}
                </>
              )}

              <div className="sm:col-span-2 rounded-xl border border-[#e4e7f2] bg-slate-50 p-3">
                <label className="flex items-start gap-2 text-xs text-[#5d6484]">
                  <input
                    type="checkbox"
                    checked={form.consentAccepted}
                    onChange={(e) => setForm({ ...form, consentAccepted: e.target.checked })}
                    className="mt-0.5"
                  />
                  <span>
                    I consent to {data.institution.name} collecting and processing my personal information
                    solely for admission evaluation in accordance with applicable privacy laws (DPDP Act).
                  </span>
                </label>
              </div>

              <div className="sm:col-span-2 pt-2">
                <Button type="submit" disabled={submitting} className="w-full py-3">
                  {submitting ? 'Submitting application…' : 'Submit Admission Application'}
                </Button>
              </div>
            </form>
          </Card>
        )}
      </div>
    </div>
  );
}
