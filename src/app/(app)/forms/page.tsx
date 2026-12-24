'use client';

import React, { useEffect, useState } from 'react';
import { Plus, Trash2, Eye } from 'lucide-react';
import { Button, Card, EmptyState, LoadingRows, StatusBadge } from '@/components/ui';

const FIELD_TYPES = [
  'SHORT_TEXT', 'LONG_TEXT', 'EMAIL', 'PHONE', 'NUMBER', 'DATE',
  'DROPDOWN', 'MULTI_SELECT', 'RADIO', 'CHECKBOX', 'YES_NO',
  'ADDRESS', 'SECTION_HEADING', 'PARAGRAPH', 'CONSENT', 'FILE_UPLOAD',
];

interface FieldDraft {
  fieldKey: string;
  label: string;
  type: string;
  step: number;
  section: string;
  required: boolean;
  options: string[];
}

interface FormItem {
  id: string;
  title: string;
  slug: string;
  isPublished: boolean;
  versions: Array<{ version: number; fields: FieldDraft[]; _count: { applications: number } }>;
}

export default function FormsPage() {
  const [forms, setForms] = useState<FormItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');
  const [preview, setPreview] = useState(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [fields, setFields] = useState<FieldDraft[]>([
    { fieldKey: 'sop', label: 'Statement of Purpose', type: 'LONG_TEXT', step: 2, section: 'Additional Info', required: false, options: [] },
    { fieldKey: 'hostelNeeded', label: 'Require hostel accommodation?', type: 'YES_NO', step: 2, section: 'Preferences', required: false, options: [] },
  ]);

  async function load() {
    setLoading(true);
    const res = await fetch('/api/forms');
    const data = await res.json();
    setForms(data.items || []);
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  function addField() {
    setFields((prev) => [
      ...prev,
      {
        fieldKey: `field_${prev.length + 1}`,
        label: `Custom Field ${prev.length + 1}`,
        type: 'SHORT_TEXT',
        step: 2,
        section: 'Additional Info',
        required: false,
        options: [],
      },
    ]);
  }

  function updateField(idx: number, patch: Partial<FieldDraft>) {
    setFields((prev) => prev.map((f, i) => (i === idx ? { ...f, ...patch } : f)));
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/forms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title,
        description,
        fields: fields.map((f, i) => ({
          ...f,
          sortOrder: i,
          options: f.options.length > 0 ? f.options : undefined,
        })),
      }),
    });
    const data = await res.json();
    if (!res.ok) { setMsg(data.details?.[0]?.message || data.error || 'Failed to create form'); return; }
    setTitle('');
    setDescription('');
    setMsg(`Form "${data.form.title}" created (v1)`);
    load();
  }

  async function togglePublish(f: FormItem) {
    const res = await fetch(`/api/forms/${f.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isPublished: !f.isPublished }),
    });
    if (res.ok) {
      setMsg(f.isPublished ? 'Form unpublished' : 'Form published');
      load();
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold">Dynamic Admission Form Builder</h1>
          <p className="text-sm text-[#5d6484]">
            No-code versioned forms. Editing fields creates a new immutable version to protect historical applications.
          </p>
        </div>
        <Button variant="secondary" onClick={() => setPreview(!preview)}>
          <Eye className="h-4 w-4" /> {preview ? 'Edit Mode' : 'Preview Mode'}
        </Button>
      </div>

      {msg && <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-sm text-indigo-800">{msg}</div>}

      <Card>
        <h2 className="text-sm font-bold">{preview ? 'Live Form Preview' : 'Create New Admission Form'}</h2>
        {preview ? (
          <div className="mt-4 space-y-4 rounded-xl border border-[#e4e7f2] bg-[#f8f9fd] p-5">
            <h3 className="font-display text-lg font-bold">{title || 'Untitled Admission Form'}</h3>
            <p className="text-xs text-[#5d6484]">{description || 'Form description preview'}</p>
            <div className="grid gap-4 sm:grid-cols-2">
              {fields.map((f) => (
                <div key={f.fieldKey}>
                  <label className="mb-1 block text-xs font-semibold">
                    {f.label} {f.required && <span className="text-red-500">*</span>}
                  </label>
                  {f.type === 'LONG_TEXT' ? (
                    <textarea className="w-full rounded-lg border border-[#dce0f0] bg-white p-2 text-sm" rows={3} disabled />
                  ) : f.type === 'DROPDOWN' ? (
                    <select className="w-full rounded-lg border border-[#dce0f0] bg-white p-2 text-sm" disabled>
                      <option>Select option</option>
                      {f.options.map((o) => <option key={o}>{o}</option>)}
                    </select>
                  ) : (
                    <input className="w-full rounded-lg border border-[#dce0f0] bg-white p-2 text-sm" placeholder={f.type} disabled />
                  )}
                </div>
              ))}
            </div>
          </div>
        ) : (
          <form onSubmit={handleCreate} className="mt-4 space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <input required placeholder="Form title (e.g. UG Admissions 2026–27)" value={title} onChange={(e) => setTitle(e.target.value)} className="rounded-xl border border-[#dce0f0] px-3 py-2 text-sm" />
              <input placeholder="Description" value={description} onChange={(e) => setDescription(e.target.value)} className="rounded-xl border border-[#dce0f0] px-3 py-2 text-sm" />
            </div>

            <div className="space-y-2">
              {fields.map((f, idx) => (
                <div key={idx} className="grid gap-2 rounded-xl border border-[#eef0f7] bg-slate-50/70 p-3 sm:grid-cols-6">
                  <input required value={f.fieldKey} onChange={(e) => updateField(idx, { fieldKey: e.target.value })} placeholder="key" className="rounded-lg border border-[#dce0f0] bg-white px-2.5 py-1.5 font-mono text-xs" />
                  <input required value={f.label} onChange={(e) => updateField(idx, { label: e.target.value })} placeholder="Field label" className="sm:col-span-2 rounded-lg border border-[#dce0f0] bg-white px-2.5 py-1.5 text-xs" />
                  <select value={f.type} onChange={(e) => updateField(idx, { type: e.target.value })} className="rounded-lg border border-[#dce0f0] bg-white px-2 py-1.5 text-xs">
                    {FIELD_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                  <label className="flex items-center gap-1.5 text-xs font-semibold">
                    <input type="checkbox" checked={f.required} onChange={(e) => updateField(idx, { required: e.target.checked })} />
                    Required
                  </label>
                  <button type="button" onClick={() => setFields((prev) => prev.filter((_, i) => i !== idx))} className="flex items-center justify-center rounded-lg text-red-500 hover:bg-red-50">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex gap-2">
              <Button type="button" variant="secondary" onClick={addField}><Plus className="h-4 w-4" /> Add Field</Button>
              <Button type="submit">Save Form (Version 1)</Button>
            </div>
          </form>
        )}
      </Card>

      {loading ? (
        <LoadingRows rows={3} />
      ) : forms.length === 0 ? (
        <EmptyState title="No forms yet" description="Build your first custom admission form above." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {forms.map((f) => {
            const latest = f.versions[0];
            return (
              <Card key={f.id}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-[#141838]">{f.title}</h3>
                    <p className="font-mono text-xs text-[#5d6484]">/{f.slug} · v{latest?.version ?? 1}</p>
                  </div>
                  <StatusBadge status={f.isPublished ? 'PUBLISHED' : 'DRAFT'} />
                </div>
                <p className="mt-2 text-xs text-[#5d6484]">
                  {latest?.fields?.length ?? 0} custom fields · {latest?._count?.applications ?? 0} submissions on latest version
                </p>
                <div className="mt-4 flex gap-2">
                  <Button size="sm" variant={f.isPublished ? 'secondary' : 'teal'} onClick={() => togglePublish(f)}>
                    {f.isPublished ? 'Unpublish' : 'Publish'}
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
