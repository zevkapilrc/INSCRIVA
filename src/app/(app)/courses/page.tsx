'use client';

import React, { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { Button, Card, EmptyState, LoadingRows } from '@/components/ui';

interface Department { id: string; code: string; name: string; _count: { courses: number; applications: number }; }
interface Course {
  id: string;
  code: string;
  name: string;
  degreeType: string;
  durationYears: number;
  sanctionedSeats: number;
  allocatedSeats: number;
  department: { code: string; name: string };
  _count: { applications: number };
}

export default function CoursesPage() {
  const [depts, setDepts] = useState<Department[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');

  const [deptForm, setDeptForm] = useState({ code: '', name: '' });
  const [courseForm, setCourseForm] = useState({ departmentId: '', code: '', name: '', degreeType: 'UG', sanctionedSeats: '60' });

  async function load() {
    setLoading(true);
    const [d, c] = await Promise.all([
      fetch('/api/departments').then((r) => r.json()),
      fetch('/api/courses').then((r) => r.json()),
    ]);
    setDepts(d.items || []);
    setCourses(c.items || []);
    if (!courseForm.departmentId && d.items?.[0]?.id) {
      setCourseForm((prev) => ({ ...prev, departmentId: d.items[0].id }));
    }
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  async function addDept(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/departments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(deptForm),
    });
    const data = await res.json();
    if (!res.ok) { setMsg(data.error || 'Failed to add department'); return; }
    setDeptForm({ code: '', name: '' });
    setMsg(`Department ${data.department.code} created`);
    load();
  }

  async function addCourse(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/courses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...courseForm, sanctionedSeats: Number(courseForm.sanctionedSeats) }),
    });
    const data = await res.json();
    if (!res.ok) { setMsg(data.error || 'Failed to add course'); return; }
    setCourseForm((prev) => ({ ...prev, code: '', name: '' }));
    setMsg(`Course ${data.course.code} created`);
    load();
  }

  if (loading) return <LoadingRows rows={5} />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold">Courses, Departments & Seat Management</h1>
        <p className="text-sm text-[#5d6484]">Seats are allocated only when an authorized officer confirms enrollment.</p>
      </div>

      {msg && <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-sm text-indigo-800">{msg}</div>}

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <h2 className="text-sm font-bold">Add Department</h2>
          <form onSubmit={addDept} className="mt-3 flex flex-wrap gap-2">
            <input required placeholder="Code (e.g. CSE)" value={deptForm.code} onChange={(e) => setDeptForm({ ...deptForm, code: e.target.value.toUpperCase() })} className="w-32 rounded-xl border border-[#dce0f0] px-3 py-2 text-sm" />
            <input required placeholder="Department name" value={deptForm.name} onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })} className="flex-1 min-w-[160px] rounded-xl border border-[#dce0f0] px-3 py-2 text-sm" />
            <Button type="submit"><Plus className="h-4 w-4" /> Add</Button>
          </form>
        </Card>

        <Card>
          <h2 className="text-sm font-bold">Add Course</h2>
          <form onSubmit={addCourse} className="mt-3 grid gap-2 sm:grid-cols-2">
            <select required value={courseForm.departmentId} onChange={(e) => setCourseForm({ ...courseForm, departmentId: e.target.value })} className="rounded-xl border border-[#dce0f0] px-3 py-2 text-sm">
              <option value="">Select department</option>
              {depts.map((d) => <option key={d.id} value={d.id}>{d.code}</option>)}
            </select>
            <input required placeholder="Code (e.g. BE-CSE)" value={courseForm.code} onChange={(e) => setCourseForm({ ...courseForm, code: e.target.value.toUpperCase() })} className="rounded-xl border border-[#dce0f0] px-3 py-2 text-sm" />
            <input required placeholder="Course name" value={courseForm.name} onChange={(e) => setCourseForm({ ...courseForm, name: e.target.value })} className="rounded-xl border border-[#dce0f0] px-3 py-2 text-sm" />
            <div className="flex gap-2">
              <input required type="number" min="1" placeholder="Seats" value={courseForm.sanctionedSeats} onChange={(e) => setCourseForm({ ...courseForm, sanctionedSeats: e.target.value })} className="w-24 rounded-xl border border-[#dce0f0] px-3 py-2 text-sm" />
              <Button type="submit" className="flex-1">Add Course</Button>
            </div>
          </form>
        </Card>
      </div>

      {courses.length === 0 ? (
        <EmptyState title="No courses configured" description="Create a department and course to start tracking seats and applications." />
      ) : (
        <Card className="overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#e4e7f2] bg-slate-50 text-xs text-[#5d6484]">
                <tr>
                  <th className="p-3">Course</th>
                  <th className="p-3">Department</th>
                  <th className="p-3">Applications</th>
                  <th className="p-3">Sanctioned</th>
                  <th className="p-3">Allocated</th>
                  <th className="p-3">Remaining</th>
                  <th className="p-3">Utilization</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eef0f7]">
                {courses.map((c) => {
                  const remaining = Math.max(0, c.sanctionedSeats - c.allocatedSeats);
                  const pct = c.sanctionedSeats > 0 ? Math.round((c.allocatedSeats / c.sanctionedSeats) * 100) : 0;
                  return (
                    <tr key={c.id}>
                      <td className="p-3">
                        <div className="font-semibold">{c.name}</div>
                        <div className="font-mono text-xs text-[#5d6484]">{c.code} · {c.degreeType}</div>
                      </td>
                      <td className="p-3 text-xs font-semibold">{c.department.code}</td>
                      <td className="p-3">{c._count.applications}</td>
                      <td className="p-3">{c.sanctionedSeats}</td>
                      <td className="p-3 font-semibold text-[#087f6b]">{c.allocatedSeats}</td>
                      <td className="p-3 font-semibold">{remaining}</td>
                      <td className="p-3 w-36">
                        <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                          <div className="h-full bg-[#087f6b]" style={{ width: `${pct}%` }} />
                        </div>
                        <span className="text-[11px] text-[#5d6484]">{pct}%</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
