const { useState, useEffect, useRef } = React;
const DEPTS = ['AI&DS', 'CSE', 'IT', 'ECE', 'EEE', 'MECH'];
const EMPTY = { reg_no: '', name: '', email: '', phone: '', department: 'AI&DS', year: '1', cgpa: '', gender: '' };
const FORM = [
  ['name', 'Full name', v => /^[A-Za-z .]{2,80}$/.test(v), 'Use 2 or more letters'],
  ['reg_no', 'Register number', v => /^[A-Za-z0-9]{4,20}$/.test(v), 'Use 4ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã¢â‚¬Å“20 letters or digits'],
  ['email', 'Email', v => /^\S+@\S+\.\S+$/.test(v), 'Enter a valid email'],
  ['phone', 'Mobile number', v => /^[6-9]\d{9}$/.test(v), 'Enter a 10-digit mobile number'],
  ['cgpa', 'CGPA', v => v !== '' && +v >= 0 && +v <= 10, 'Enter 0 to 10']
];

async function api(path = '', method = 'GET', body) {
  const res = await fetch('/api/students' + path, {
    method, body: body && JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', 'x-admin-key': sessionStorage.key_ || '' }
  });
  if (res.status === 401) {
    const k = prompt('Enter admin key');
    if (k) { sessionStorage.key_ = k; return api(path, method, body); }
  }
  const data = await res.json();
  if (!res.ok) throw new Error(data.error);
  return data;
}
const spot = e => {
  const r = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty('--x', e.clientX - r.left + 'px');
  e.currentTarget.style.setProperty('--y', e.clientY - r.top + 'px');
};
const Box = ({ children, className = '' }) => <div className={`box spot ${className}`} onMouseMove={spot}>{children}</div>;

function Count({ to, digits = 0 }) {
  const [n, set] = useState(0);
  useEffect(() => {
    let id, start;
    const tick = t => {
      start = start || t;
      const p = Math.min((t - start) / 700, 1);
      set(to * p);
      if (p < 1) id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [to]);
  return <div className="num">{n.toFixed(digits)}</div>;
}

// From Uiverse.io by narmesh_sah - https://uiverse.io/narmesh_sah/sour-swan-62
// MIT License, Copyright (c) narmesh_sah (Narmesh Kumar Sah)
/* From Uiverse.io by narmesh_sah - https://uiverse.io/narmesh_sah/sour-swan-62
   MIT License, Copyright (c) narmesh_sah (Narmesh Kumar Sah) */
function IdCard({ s }) {
  const stop = e => e.stopPropagation();
  const has = value => value !== undefined && value !== null && String(value).trim() !== '';
  const details = [['Department', s.department], ['Year', has(s.year) ? `Year ${s.year}` : ''], ['Gender', s.gender]].filter(([, value]) => has(value));
  return <div className="uv-card">
    <div className="uv-image">{s.photo ? <img src={s.photo} alt="" /> : <Avatar gender={s.gender} />}</div>
    <div className="uv-info">
      {has(s.name) && <p className="uv-name">{s.name}</p>}
      {has(s.reg_no) && <div className="uv-title">Register no. <strong>{s.reg_no}</strong></div>}
    </div>
    {details.length > 0 && <div className="uv-details">{details.map(([label, value]) => <div className="uv-detail" key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>}
    {has(s.cgpa) && <div className="uv-cgpa"><span>CGPA</span><strong>{s.cgpa}</strong></div>}
    {(has(s.email) || has(s.phone)) && <div className="uv-contact-row">
      <span>CONTACT</span>
      <div className="uv-links">
        {has(s.email) && <a className="uv-btn" aria-label={'Email ' + s.email} title={s.email} href={'mailto:' + s.email} onClick={stop}><svg viewBox="0 0 24 24"><path d="M2 4h20v16H2V4zm10 9L4 7v11h16V7l-8 6z" /></svg></a>}
        {has(s.phone) && <a className="uv-btn" aria-label={'Call ' + s.phone} title={s.phone} href={'tel:' + s.phone} onClick={stop}><svg viewBox="0 0 24 24"><path d="M6.6 10.8a15 15 0 006.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 013 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1z" /></svg></a>}
      </div>
    </div>}
  </div>;
}
function Particles() {
  const ref = useRef();
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const c = ref.current, g = c.getContext('2d'), m = { x: -999, y: -999 };
    let id;
    const size = () => { c.width = innerWidth; c.height = innerHeight; };
    const move = e => { m.x = e.clientX; m.y = e.clientY; };
    size(); addEventListener('resize', size); addEventListener('pointermove', move);
    const dots = Array.from({ length: Math.min(80, innerWidth / 14) }, () => ({ x: Math.random() * innerWidth, y: Math.random() * innerHeight, a: Math.random() - .5, b: Math.random() - .5 }));
    const draw = () => {
      g.clearRect(0, 0, c.width, c.height);
      dots.forEach((d, i) => {
        d.x = (d.x + d.a * .4 + c.width) % c.width;
        d.y = (d.y + d.b * .4 + c.height) % c.height;
        g.fillStyle = '#8b7bff'; g.fillRect(d.x, d.y, 2, 2);
        [m, ...dots.slice(i + 1)].forEach(o => {
          const n = Math.hypot(d.x - o.x, d.y - o.y);
          if (n < 120) { g.strokeStyle = `rgba(62,230,196,${(1 - n / 120) * .35})`; g.beginPath(); g.moveTo(d.x, d.y); g.lineTo(o.x, o.y); g.stroke(); }
        });
      });
      id = requestAnimationFrame(draw);
    };
    draw();
    return () => { cancelAnimationFrame(id); removeEventListener('resize', size); removeEventListener('pointermove', move); };
  }, []);
  return <canvas ref={ref} className="particles" />;
}

function Hero({ onAdd }) {
  return <section className="hero">
    <div className="hero-copy">
      <span className="hero-kicker"><i /> STUDENT MANAGEMENT, REIMAGINED</span>
      <h1>Student records,<br /><span>beautifully in order.</span></h1>
      <p>Bring student profiles, academic details, and department insights together in one calm, easy-to-use space.</p>
      <div className="actions hero-actions" style={{ justifyContent: 'flex-start' }}>
        <button className="primary" onClick={onAdd}>Register a student</button>
        <button onClick={() => document.getElementById('records').scrollIntoView({ behavior: 'smooth' })}>Browse records</button>
      </div>
      <div className="hero-highlights"><span>Student profiles</span><i /><span>Department insights</span><i /><span>Quick search</span></div>
    </div>
    <div className="hero-visual"><div className="hero-glow" /><img src="campus-hero.png" alt="Illustrated campus with academic buildings, gardens, and a student identity card" /></div>
  </section>;
}
function Avatar({ gender }) {
  const female = gender === 'Female', male = gender === 'Male';
  return <svg viewBox="0 0 64 64" width="100%" height="100%" role="img" aria-label={(gender || 'Student') + ' avatar'}>
    <rect width="64" height="64" fill={female ? '#fde4ef' : male ? '#dfeaff' : '#e6f4ec'} />
    {female && <path d="M17 46V27a15 15 0 0130 0v19z" fill="#4a2c2a" />}
    <path d="M10 64c2-14 11-19 22-19s20 5 22 19z" fill={female ? '#d6528a' : male ? '#3f66c9' : '#2f8f72'} />
    <circle cx="32" cy="29" r="12" fill="#f1c7a3" />
    <path fill={female ? '#4a2c2a' : '#2b2b33'} d={female ? 'M20 29c0-18 24-18 24 0-7-1-12-4-14-8-2 4-6 7-10 8z' : 'M20 28c-2-19 27-19 24 0-3-6-6-7-9-7-6 3-12 0-15 7z'} />
    <circle cx="28" cy="30" r="1.5" /><circle cx="36" cy="30" r="1.5" />
    <path d="M28 35q4 3 8 0" fill="none" stroke="#242424" strokeWidth="1.5" />
  </svg>;
}

const ACTIVE_DRAFT_KEY = 'inscriva:active-student-draft';
const draftKeyFor = student => `inscriva:student-draft:${student.id || 'new'}`;
function readDraft(key) {
  try { return JSON.parse(localStorage.getItem(key) || 'null'); }
  catch { return null; }
}
function restoreActiveDraft() {
  try {
    const key = localStorage.getItem(ACTIVE_DRAFT_KEY);
    const draft = key && readDraft(key);
    return draft?.pending && draft.data ? { ...draft.data, __restoredDraft: true } : null;
  } catch { return null; }
}

function StudentForm({ initial, onSave, onClose, departments, onDirtyChange = () => {}, onExported = () => {} }) {
  const draftKey = draftKeyFor(initial);
  const savedDraft = readDraft(draftKey);
  const recovered = initial.__restoredDraft === true;
  const initialData = { ...initial };
  delete initialData.__restoredDraft;
  const [s, set] = useState(initialData);
  const baseline = useRef(recovered ? null : JSON.stringify(initialData));
  const [exported, setExported] = useState(Boolean(recovered && savedDraft?.exported));
  const dirty = baseline.current === null || JSON.stringify(s) !== baseline.current;
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const change = k => e => { set({ ...s, [k]: e.target.value }); setExported(false); };

  useEffect(() => {
    const pending = dirty && !exported;
    onDirtyChange(pending);
    try {
      localStorage.setItem(draftKey, JSON.stringify({ data: s, pending, exported, updatedAt: new Date().toISOString() }));
      if (pending) localStorage.setItem(ACTIVE_DRAFT_KEY, draftKey);
      else if (localStorage.getItem(ACTIVE_DRAFT_KEY) === draftKey) localStorage.removeItem(ACTIVE_DRAFT_KEY);
    } catch (error) {
      onDirtyChange(pending);
    }
  }, [s, exported, dirty, draftKey, onDirtyChange]);

  const exportData = () => {
    try {
      const completedFields = Object.keys(s).filter(key => s[key] !== undefined && s[key] !== null && String(s[key]).trim() !== '');
      const payload = {
        application: 'INSCRIVA. College Admission & Enrollment Management',
        exportedAt: new Date().toISOString(),
        recordType: s.id ? 'student-record-update' : 'student-registration',
        completedSections: [{ name: 'Student details', fields: completedFields }],
        studentDetails: s,
        uploadedDocumentReferences: []
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      if (!blob.size) throw new Error('The export file is empty. Your details are still here.');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const safeId = String(s.reg_no || 'draft').replace(/[^A-Za-z0-9_-]/g, '_');
      a.href = url;
      a.download = `inscriva-student-${safeId}.json`;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      baseline.current = JSON.stringify(s);
      setExported(true);
      onExported();
    } catch (error) {
      window.alert(error.message || 'Could not generate the export. Your details are still here.');
    }
  };
  const submit = async e => {
    e.preventDefault(); setTried(true);
    if (FORM.some(([k, , ok]) => !ok(String(s[k]).trim()))) return;
    setBusy(true); await onSave(s); setBusy(false);
  };
  const select = (k, label, options) => <label>{label}
    <select value={s[k]} onChange={change(k)}>{options.map(o => <option key={o}>{o}</option>)}</select>
  </label>;

  return <div className="shade"><div className="box modal pop">
    <div className="pop-head"><h2>{s.id ? 'Edit student' : 'Register student'}</h2></div>
    <div className="pop-body">
      <form onSubmit={submit} noValidate>
        {FORM.map(([k, label, ok, msg]) => {
          const bad = (tried || s[k] !== '') && !ok(String(s[k]).trim());
          return <label key={k}>{label}
            <input value={s[k]} onChange={change(k)} />
            <span className="err">{bad ? msg : ''}</span>
          </label>;
        })}
        <label>Gender<select value={s.gender || ''} onChange={change('gender')}><option value="">Select gender</option><option>Male</option><option>Female</option><option>Other</option></select></label>
        {select('department', 'Department', departments)}
        {select('year', 'Year', ['1', '2', '3', '4'])}
        <div className="pop-actions">
          <button type="button" className="cancel-btn" onClick={onClose}>Cancel</button>
          <button className="register-btn" disabled={busy}>{s.id ? 'Save changes' : 'Register student'}</button>
        </div>
      </form>
      <IdCard s={s} />
    </div>
  </div></div>;
}

function App() {
  const [list, setList] = useState([]);
  const [q, setQ] = useState('');
  const [dept, setDept] = useState('');
  const [sort, setSort] = useState('new');
  const [page, setPage] = useState(1);
  const [form, setForm] = useState(null);
  const [del, setDel] = useState(null);
  const [toast, setToast] = useState('');
  const [view, setView] = useState('cards');
  const search = useRef();
  const load = () => api().then(rows => setList(rows.map(s => ({ ...s, gender: localStorage.getItem('student-gender:' + s.reg_no) || '' })))).catch(e => setToast(e.message));

  useEffect(() => {
    load();
    const key = e => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') { e.preventDefault(); search.current.focus(); }
      if (e.key === 'Escape') { setForm(null); setDel(null); }
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);
  useEffect(() => {
    if (!form && !del) return;
    const y = window.scrollY;
    const old = { position: document.body.style.position, top: document.body.style.top, width: document.body.style.width, overflow: document.body.style.overflow };
    document.body.style.position = 'fixed';
    document.body.style.top = `-${y}px`;
    document.body.style.width = '100%';
    document.body.style.overflow = 'hidden';
    return () => {
      Object.assign(document.body.style, old);
      window.scrollTo(0, y);
    };
  }, [form, del]);
  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(''), 3500); return () => clearTimeout(t); } }, [toast]);

  const run = async (job, msg) => {
    try { await job(); setForm(null); setDel(null); setToast(msg); await load(); }
    catch (e) { setToast(e.message); }
  };
  const save = s => run(async () => {
    await api(s.id ? '/' + s.id : '', s.id ? 'PUT' : 'POST', s);
    const key = 'student-gender:' + s.reg_no;
    if (s.gender) localStorage.setItem(key, s.gender); else localStorage.removeItem(key);
  }, s.id ? 'Changes saved' : 'Student registered');

  const departments = [...new Set([...DEPTS, ...list.map(s => String(s.department || '').trim()).filter(Boolean)])];
  const shown = list
    .filter(s => (!dept || s.department === dept) && [s.name, s.reg_no, s.email].join(' ').toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => sort === 'name' ? a.name.localeCompare(b.name) : sort === 'cgpa' ? b.cgpa - a.cgpa : b.id - a.id);
  const pages = Math.max(1, Math.ceil(shown.length / 9));
  const now = Math.min(page, pages);

  const exportCsv = () => {
    const keys = Object.keys(EMPTY);
    const cell = v => '"' + String(v).replace(/^([=+\-@])/, "'$1").replace(/"/g, '""') + '"';
    const csv = [keys, ...shown.map(s => keys.map(k => s[k]))].map(r => r.map(cell).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = 'students.csv'; a.click();
  };

  return <main>
    <Particles />
    <nav>
      <h3 className="nav-title">INSCRIVA.</h3>
      <div className="actions">
        <button className="nav-switch" onClick={() => setView(view === 'cards' ? 'table' : 'cards')}>{view === 'cards' ? 'Table view' : 'Card view'}</button>
      </div>
    </nav>
    <Hero onAdd={() => setForm(EMPTY)} />
    <section className="split">
      <div className="stats" style={{ marginTop: 0 }}>
        <Box className="summary-card">
          <div className="metric-head"><span>Total students</span><span className="metric-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3"/><path d="M3.5 19v-1.5A4.5 4.5 0 0 1 8 13h2a4.5 4.5 0 0 1 4.5 4.5V19M16 5.5a3 3 0 0 1 0 5.8M17 13.2a4.5 4.5 0 0 1 3.5 4.4V19"/></svg></span></div>
          <Count to={list.length} />
          <small className="metric-note">Registered across all departments</small>
        </Box>
        <Box className="summary-card">
          <div className="metric-head"><span>Average CGPA</span><span className="metric-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m3 9 9-5 9 5-9 5-9-5ZM6.5 11.5v5c3.5 2.5 7.5 2.5 11 0v-5M21 9v6"/><path d="M21 15v2"/></svg></span></div>
          <Count to={list.length ? list.reduce((t, s) => t + +s.cgpa, 0) / list.length : 0} digits={2} />
          <small className="metric-note">Overall academic average</small>
        </Box>
        <Box className="summary-card">
          <div className="metric-head"><span>High achievers</span><span className="metric-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m12 3 2.6 5.3 5.9.9-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.9L12 3Z"/></svg></span></div>
          <Count to={list.filter(s => s.cgpa >= 8.5).length} />
          <small className="metric-note">Students with CGPA 8.5+</small>
        </Box>
      </div>
      <Box className="dept-panel">
        <div className="dept-header"><div><h3>Department overview</h3><small>Students by department</small></div><span className="dept-total">{DEPTS.length} DEPTS</span></div>
        <div className="dept-list">{departments.map(d => {
          const n = list.filter(s => s.department === d).length;
          const pct = list.length ? Math.round(n / list.length * 100) : 0;
          return <div className="dept-item" key={d}>
            <div className="dept-meta"><strong>{d}</strong><span>{n} <small>students</small></span></div>
            <div className="meter"><i style={{ width: pct + '%' }} /></div>
          </div>;
        })}</div>
      </Box>
    </section>
    <div className="bar" id="records">
      <input ref={search} placeholder="Search name, register no. or email (Ctrl+K)" value={q} onChange={e => { setQ(e.target.value); setPage(1); }} />
      <select aria-label="Department" value={dept} onChange={e => { setDept(e.target.value); setPage(1); }}><option value="">All departments</option>{departments.map(d => <option key={d}>{d}</option>)}</select>
      <select aria-label="Sort" value={sort} onChange={e => setSort(e.target.value)}><option value="new">Newest</option><option value="name">Name</option><option value="cgpa">Top CGPA</option></select>
      <button className="export-btn" onClick={exportCsv}>Export CSV</button>
    </div>
    {view === 'table' ? <div className="box table"><table>
      <thead><tr>{['Name', 'Register no.', 'Department', 'Year', 'CGPA', 'Actions'].map(h => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{shown.slice((now - 1) * 9, now * 9).map(s => <tr key={s.id}>
        <td>{s.name}<br /><small>{s.email}</small></td><td>{s.reg_no}</td><td>{s.department}</td><td>{s.year}</td><td>{s.cgpa}</td>
        <td><button onClick={() => setForm({ ...s, year: String(s.year) })}>Edit</button> <button onClick={() => setDel(s)}>Delete</button></td>
      </tr>)}</tbody>
    </table></div> : <section className="grid">
      {shown.slice((now - 1) * 9, now * 9).map(s => <Box key={s.id}>
        <IdCard s={s} />
        <div className="actions student-actions"><button onClick={() => setForm({ ...s, year: String(s.year), gender: s.gender || '' })}>Edit</button><button onClick={() => setDel(s)}>Delete</button></div>
      </Box>)}
    </section>}
    {!shown.length && <p style={{ marginTop: 20 }}>No students found. Register one or change the search.</p>}
    <div className="bar"><button disabled={now === 1} onClick={() => setPage(now - 1)}>Previous</button><small>Page {now} of {pages}</small><button disabled={now === pages} onClick={() => setPage(now + 1)}>Next</button></div>
    {form && <StudentForm initial={form} onSave={save} onClose={() => setForm(null)} departments={departments} />}
    {del && <div className="shade"><div className="box modal" style={{ maxWidth: 400 }}>
      <h3>Delete {del.name}?</h3><p>This cannot be undone.</p>
      <div className="actions"><button onClick={() => setDel(null)}>Cancel</button><button className="primary" onClick={() => run(() => api('/' + del.id, 'DELETE'), 'Student deleted')}>Delete student</button></div>
    </div></div>}
    {toast && <div className="toast" role="status">{toast}</div>}
  </main>;
}
ReactDOM.createRoot(document.getElementById('root')).render(<App />);
