import React, { useState, useEffect } from 'react';
import { API_BASE_URL } from '../../config';

const URL = `${API_BASE_URL}/contract-terms`;
const box = { width: '100%', boxSizing: 'border-box', padding: '10px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 16, fontFamily: 'inherit', background: '#fff', marginTop: 6 };
const btn = { border: 0, borderRadius: 8, padding: '6px 12px', fontWeight: 700, cursor: 'pointer', background: '#2563eb', color: '#fff' };

// value = the terms text used on this contract, onChange(text) updates it
export default function TermsSelector({ value = '', onChange }) {
  const [list, setList] = useState([]);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch(URL)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => setList(d.data || []))
      .catch(() => setError('Could not load saved terms.'));
  }, []);

  const save = async () => {
    if (!name.trim() || !body.trim()) { setError('Enter both a name and the terms text.'); return; }
    setBusy(true);
    setError('');
    try {
      const res = await fetch(URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), body: body.trim() }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message);
      setList((prev) => [json.data, ...prev]);
      onChange(json.data.body);
      setName('');
      setBody('');
      setAdding(false);
    } catch (e) {
      setError(e.message || 'Could not save the terms.');
    } finally {
      setBusy(false);
    }
  };

  const selected = list.find((t) => t.body === value);

  return (
    <div style={{ marginBottom: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <label style={{ fontSize: 13, fontWeight: 700 }}>Terms &amp; Conditions</label>
        <button type="button" style={{ ...btn, background: '#f4623a' }} onClick={() => setAdding((a) => !a)}>
          {adding ? 'Close' : 'Add Terms'}
        </button>
      </div>

      <select style={box} aria-label="Saved terms" value={selected?.id ?? ''}
        onChange={(e) => onChange(list.find((t) => String(t.id) === e.target.value)?.body || '')}>
        <option value="">Select saved terms</option>
        {list.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
      </select>

      {adding && (
        <div>
          <input style={box} placeholder="Name, e.g. Wrap Terms 2026" value={name} onChange={(e) => setName(e.target.value)} />
          <textarea style={{ ...box, minHeight: 120 }} placeholder="Type or paste the terms and conditions" value={body} onChange={(e) => setBody(e.target.value)} />
          <button type="button" style={{ ...btn, marginTop: 6 }} disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save Terms'}</button>
        </div>
      )}

      {value && !adding && (
        <div style={{ ...box, maxHeight: 130, overflowY: 'auto', whiteSpace: 'pre-wrap', fontSize: 13, background: '#f9fafb' }}>{value}</div>
      )}
      {error && <div role="alert" style={{ color: '#dc2626', fontSize: 12, marginTop: 6 }}>{error}</div>}
    </div>
  );
}