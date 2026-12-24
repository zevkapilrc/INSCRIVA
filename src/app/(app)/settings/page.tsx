'use client';

import React, { useEffect, useState } from 'react';
import { Button, Card, LoadingRows } from '@/components/ui';

export default function SettingsPage() {
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');
  const [members, setMembers] = useState<Array<{ id: string; role: string; user: { fullName: string; email: string } }>>([]);
  const [invite, setInvite] = useState({ email: '', role: 'ADMISSION_OFFICER' });
  const [settings, setSettings] = useState({
    name: '',
    email: '',
    applicationIdPrefix: 'INS',
    timeZone: 'Asia/Kolkata',
    confirmationMessage: '',
  });

  async function load() {
    setLoading(true);
    const [sRes, tRes] = await Promise.all([fetch('/api/settings'), fetch('/api/team')]);
    if (sRes.ok) {
      const s = await sRes.json();
      setSettings({
        name: s.institution?.name || '',
        email: s.institution?.email || '',
        applicationIdPrefix: s.institution?.settings?.applicationIdPrefix || 'INS',
        timeZone: s.institution?.settings?.timeZone || 'Asia/Kolkata',
        confirmationMessage: s.institution?.settings?.confirmationMessage || '',
      });
    }
    if (tRes.ok) {
      const t = await tRes.json();
      setMembers(t.members || []);
    }
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(settings),
    });
    setMsg(res.ok ? 'Institution settings saved.' : 'Failed to save settings (admin permission required).');
  }

  async function sendInvite(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/team', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(invite),
    });
    const data = await res.json();
    if (!res.ok) { setMsg(data.error || 'Invitation failed'); return; }
    setInvite({ email: '', role: 'ADMISSION_OFFICER' });
    setMsg(`Invitation created (email status: ${data.emailStatus}).`);
    load();
  }

  if (loading) return <LoadingRows rows={5} />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold">Settings & Team Management</h1>
        <p className="text-sm text-[#5d6484]">Configure institution profile, Application ID format, and RBAC team members.</p>
      </div>
      {msg && <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-sm text-indigo-800">{msg}</div>}

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <h2 className="text-sm font-bold">Institution Profile</h2>
          <form onSubmit={saveSettings} className="mt-4 space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#5d6484]">Institution Name</label>
              <input value={settings.name} onChange={(e) => setSettings({ ...settings, name: e.target.value })} className="w-full rounded-xl border border-[#dce0f0] px-3 py-2 text-sm" />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#5d6484]">App ID Prefix</label>
                <input value={settings.applicationIdPrefix} onChange={(e) => setSettings({ ...settings, applicationIdPrefix: e.target.value.toUpperCase() })} className="w-full rounded-xl border border-[#dce0f0] px-3 py-2 font-mono text-sm uppercase" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#5d6484]">Time Zone</label>
                <input value={settings.timeZone} onChange={(e) => setSettings({ ...settings, timeZone: e.target.value })} className="w-full rounded-xl border border-[#dce0f0] px-3 py-2 text-sm" />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#5d6484]">Confirmation Message</label>
              <textarea rows={2} value={settings.confirmationMessage} onChange={(e) => setSettings({ ...settings, confirmationMessage: e.target.value })} className="w-full rounded-xl border border-[#dce0f0] px-3 py-2 text-sm" />
            </div>
            <Button type="submit">Save Settings</Button>
          </form>
        </Card>

        <Card>
          <h2 className="text-sm font-bold">Invite Admission Team Member</h2>
          <form onSubmit={sendInvite} className="mt-4 flex flex-wrap gap-2">
            <input type="email" required placeholder="officer@college.edu" value={invite.email} onChange={(e) => setInvite({ ...invite, email: e.target.value })} className="flex-1 min-w-[180px] rounded-xl border border-[#dce0f0] px-3 py-2 text-sm" />
            <select value={invite.role} onChange={(e) => setInvite({ ...invite, role: e.target.value })} className="rounded-xl border border-[#dce0f0] px-3 py-2 text-xs">
              <option value="INSTITUTION_ADMIN">Institution Admin</option>
              <option value="ADMISSION_OFFICER">Admission Officer</option>
              <option value="APPLICATION_REVIEWER">Reviewer</option>
              <option value="DOCUMENT_VERIFICATION_OFFICER">Doc Verifier</option>
              <option value="READ_ONLY_AUDITOR">Read-only Auditor</option>
            </select>
            <Button type="submit">Invite</Button>
          </form>

          <ul className="mt-5 space-y-2">
            {members.map((m) => (
              <li key={m.id} className="flex items-center justify-between rounded-xl border border-[#eef0f7] px-3 py-2 text-xs">
                <div>
                  <div className="font-semibold">{m.user.fullName}</div>
                  <div className="text-[#5d6484]">{m.user.email}</div>
                </div>
                <span className="rounded bg-slate-100 px-2 py-0.5 font-semibold text-[#141838]">
                  {m.role.replace(/_/g, ' ')}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
