import React, { useEffect, useMemo, useState } from 'react';
import { API_BASE_URL } from '../../config';

const money = (n) => `$${(Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const VendorContractCard = ({ wrapItems, invoiceId: invoiceIdProp, ensureInvoiceSaved }) => {
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sendMethod, setSendMethod] = useState('both');
  const [vendor, setVendor] = useState({ company: '', contact: '', email: '', phone: '' });
  const [signer, setSigner] = useState('David Braun');
  const [costs, setCosts] = useState([]);

  const lines = useMemo(() => wrapItems.map((it) => {
    const w = it.wrap || {};
    return {
      cartId: it.id,
      qty: Number(w.qty) || 1,
      sqftPerBus: Number(w.sqftPerBus) || (Number(w.w) || 0) * (Number(w.h) || 0),
      graphicsUrl: w.graphicsUrl || it.img || '',
      imageUrl: it.img || '',
    };
  }), [wrapItems]);

  useEffect(() => {
    if (!invoiceIdProp) return;
    fetch(`${API_BASE_URL}/vendor-contracts?invoiceId=${invoiceIdProp}`)
      .then((r) => r.json()).then((j) => { if (j.success) setData((j.contracts || [])[0] || null); })
      .catch(() => {});
  }, [invoiceIdProp]);

  const openForm = () => {
    if (data) {
      setVendor(data.vendor); setSigner(data.globalSignerName || 'David Braun');
      setCosts(lines.map((l, i) => String(data.form.buses?.[i]?.vendorCost ?? '')));
    } else setCosts(lines.map(() => ''));
    setOpen(true);
  };

  const total = costs.reduce((s, c) => s + (Number(c) || 0), 0);
  const isSigned = data?.status === 'signed';

  const send = async () => {
    setBusy(true);
    try {
      let invoiceId = invoiceIdProp;
      if (!invoiceId) invoiceId = (await ensureInvoiceSaved?.())?.invoiceId;
      if (!invoiceId) throw new Error('Please save the invoice first.');
      const res = await fetch(`${API_BASE_URL}/vendor-contracts`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          invoiceId, contractId: data?.id || null, sendMethod, vendor,
          globalSigner: { name: signer },
          form: { contractDate: new Date().toISOString().slice(0, 10), buses: lines.map((l, i) => ({ ...l, vendorCost: costs[i] })) },
        }),
      });
      const j = await res.json();
      if (!res.ok || !j.success) throw new Error(j.message || 'Failed to send');
      setData(j.contract); setOpen(false);
    } catch (e) { alert(`❌ ${e.message}`); } finally { setBusy(false); }
  };

  const remove = async () => {
    if (!window.confirm('Remove this vendor contract?')) return;
    const res = await fetch(`${API_BASE_URL}/vendor-contracts/${data.id}`, { method: 'DELETE' });
    const j = await res.json();
    if (j.success) setData(null); else alert(`❌ ${j.message}`);
  };

  const inp = { padding: '6px 8px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13, width: '100%' };
  const lbl = { fontSize: 11, fontWeight: 700, color: '#374151', display: 'block', marginBottom: 3 };

  return (
    <div className="ci-panel">
      <h3 className="ci-panel-title">🛠 Vendor Installation Agreement</h3>

      {data && (
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 12, padding: 10, border: '1px solid #e5e7eb', borderRadius: 8, flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 160 }}>
            <div style={{ fontWeight: 700, fontSize: 14 }}>{data.vendor.company} · {data.stamp} <span style={{ fontSize: 11, color: '#6b7280' }}>({data.status})</span></div>
            <div style={{ fontSize: 12, color: '#6b7280' }}>Vendor total {money(data.totals.contractTotal)}</div>
          </div>
          <button type="button" className="btn-ghost" onClick={async () => { await navigator.clipboard.writeText(data.link); alert('🔗 Link copied'); }}>🔗 Copy link</button>
          {!isSigned && <button type="button" className="btn-ghost" onClick={openForm}>✏ Edit / Resend</button>}
          {!isSigned && <button type="button" className="btn-ghost" style={{ color: '#dc2626' }} onClick={remove}>✕</button>}
        </div>
      )}

      {!data && !open && <button type="button" className="btn-primary" style={{ marginTop: 12 }} onClick={openForm}>＋ Create Vendor Agreement</button>}

      {open && (
        <div style={{ marginTop: 12 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10, marginBottom: 12 }}>
            <div><label style={lbl}>Vendor company *</label><input style={inp} value={vendor.company} onChange={(e) => setVendor({ ...vendor, company: e.target.value })} /></div>
            <div><label style={lbl}>Contact</label><input style={inp} value={vendor.contact} onChange={(e) => setVendor({ ...vendor, contact: e.target.value })} /></div>
            <div><label style={lbl}>Vendor email</label><input style={inp} value={vendor.email} onChange={(e) => setVendor({ ...vendor, email: e.target.value })} /></div>
            <div><label style={lbl}>Vendor phone</label><input style={inp} value={vendor.phone} onChange={(e) => setVendor({ ...vendor, phone: e.target.value })} /></div>
            <div><label style={lbl}>Global Customs signer *</label><input style={inp} value={signer} onChange={(e) => setSigner(e.target.value)} /></div>
          </div>

          {lines.map((l, i) => (
            <div key={l.cartId || i} style={{ display: 'flex', alignItems: 'center', gap: 10, border: '1px solid #e5e7eb', borderRadius: 8, padding: 10, marginBottom: 8, flexWrap: 'wrap' }}>
              <div style={{ flex: 1, fontSize: 13 }}><b>Bus {i + 1}</b> · {l.qty} × {l.sqftPerBus} sq ft = {l.qty * l.sqftPerBus} sq ft</div>
              <div style={{ width: 150 }}>
                <label style={lbl}>Vendor cost $ *</label>
                <input type="number" step="0.01" style={inp} value={costs[i] ?? ''} onChange={(e) => setCosts((c) => c.map((v, k) => (k === i ? e.target.value : v)))} />
              </div>
            </div>
          ))}

          <div style={{ fontSize: 13, background: '#f8fafc', border: '1px solid #e5e7eb', borderRadius: 8, padding: 10, marginBottom: 10 }}>
            Vendor contract total: <b>{money(total)}</b>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <select className="pl-select" style={{ width: 'auto' }} value={sendMethod} onChange={(e) => setSendMethod(e.target.value)}>
              <option value="both">SMS + Email</option><option value="sms">SMS only</option>
              <option value="email">Email only</option><option value="manual">Don't send (copy link)</option>
            </select>
            <button type="button" className="btn-primary" disabled={busy} onClick={send}>{busy ? 'Sending…' : 'Generate & Send to Vendor'}</button>
            <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
};

export default VendorContractCard;