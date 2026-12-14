import React, { useState, useMemo } from 'react';
import { API_BASE_URL } from '../../config';
import TermsSelector from './TermsSelector';

// CRM-side card. One wrap contract per invoice, built from the cart's type 'B' lines.
// Wrap details (qty, size, costs, warranty, graphics) are entered ONCE in Add Items and
// shown here read-only. This card only collects what the contract itself needs.
// Props: wrapItems (cart items with type 'B'), customer, invoiceId, ensureInvoiceSaved,
//        data (saved contract or undefined), onChange(nextContract | null)

const money = (n) => `$${(Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const today = () => new Date().toISOString().slice(0, 10);

// Always derived from the cart, never typed here.
const busesFromCart = (wrapItems) =>
  wrapItems.map((it, i) => {
    const w = it.wrap || {};
    const sides = w.sides?.length ? w.sides : [{ name: 'Side', w: w.w, h: w.h }];
    const sideSqft = sides.reduce((s, x) => s + (Number(x.w) || 0) * (Number(x.h) || 0), 0);
    return {
      cartId: it.id,
      label: it.name || `Bus ${i + 1}`,
      brand: w.brand || '',
      warranty: w.warranty || '',
      qty: Number(w.qty) || 1,
      sides,
      width: Number(sides[0].w) || 0,
      height: Number(sides[0].h) || 0,
      sqftPerBus: Number(w.sqftPerBus) || sideSqft,
      wrapCost: w.wrapCost != null ? Number(w.wrapCost) : Number(it.price) || 0,
      installCost: w.installCost != null ? Number(w.installCost) : 0,
      graphicsUrl: w.graphicsUrl || it.img || '',
    };
  });

// Changes when anything the customer will sign changes in Add Items.
const signatureOf = (buses) =>
  JSON.stringify(buses.map((b) => [b.cartId, b.brand, b.warranty, b.qty, b.width, b.height, b.sqftPerBus, b.wrapCost, b.installCost,
    ...(b.sides.length > 1 ? [b.sides.map((s) => [s.name, s.w, s.h])] : [])]));

const emptyExtras = (customer, wrapItems) => ({
  attention: customer?.name || '',
  contractDate: today(),
  taxRate: 9.5,
  termsText: '',
  billingAddress: '',
  signerName: customer?.name || '',
  signerTitle: '',
  installLocation: '',
  installDate: '',
  specialInstructions: '',
  vehicles: wrapItems.map(() => ({ vehicleDesc: '', plateOrVin: '' })),
});

const WrapContractCard = ({ wrapItems, customer, invoiceId: invoiceIdProp, ensureInvoiceSaved, data, onChange }) => {
  const saved = data?.form;
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sendMethod, setSendMethod] = useState('both');
  const [extras, setExtras] = useState(null);
  const [touched, setTouched] = useState(false);
  const isSigned = data?.status === 'signed';

  const buses = useMemo(() => busesFromCart(wrapItems), [wrapItems]);
  const sig = useMemo(() => signatureOf(buses), [buses]);
  const isStale = Boolean(saved && saved.sig && saved.sig !== sig);

  const openForm = () => {
    const base = emptyExtras(customer, wrapItems);
    if (saved) {
      // Reuse only what the agent typed before; wrap data always comes from the cart.
      const { buses: _b, sig: _s, warranty: _w, ...savedExtras } = saved;
      const vehicles = wrapItems.map((it, i) => {
        const prev = (saved.buses || []).find((b) => b.cartId === it.id) || (saved.buses || [])[i] || {};
        return { vehicleDesc: prev.vehicleDesc || '', plateOrVin: prev.plateOrVin || '' };
      });
      setExtras({ ...base, ...savedExtras, vehicles });
    } else {
      setExtras(base);
    }
    setTouched(false);
    setOpen(true);
  };

  const setField = (k, v) => setExtras((e) => ({ ...e, [k]: v }));
  const setVehicle = (i, patch) =>
    setExtras((e) => ({ ...e, vehicles: e.vehicles.map((v, k) => (k === i ? { ...v, ...patch } : v)) }));

  // Totals come from the cart values.
  const wrapSum = r2(buses.reduce((s, b) => s + b.wrapCost, 0));
  const instSum = r2(buses.reduce((s, b) => s + b.installCost, 0));
  const tax = extras ? r2(wrapSum * (Number(extras.taxRate) || 0) / 100) : 0;

  // Only fields the cart cannot supply.
  const missing = useMemo(() => {
    if (!extras) return [];
    const m = [];
    const req = [
      ['attention', 'Attention'], ['contractDate', 'Contract date'], ['billingAddress', 'Billing address'],
      ['signerName', 'Signer name'], ['signerTitle', 'Signer title'],
      ['installLocation', 'Install location'], ['installDate', 'Install date'],
    ];
    req.forEach(([k, label]) => { if (!String(extras[k] || '').trim()) m.push(label); });
    extras.vehicles.forEach((v, i) => {
      if (!String(v.vehicleDesc || '').trim()) m.push(`${buses[i]?.label || `Wrap ${i + 1}`}: vehicle year/make/model`);
      if (!String(v.plateOrVin || '').trim()) m.push(`${buses[i]?.label || `Wrap ${i + 1}`}: plate or VIN`);
    });
    if (sendMethod !== 'manual' && !customer?.email && sendMethod !== 'sms') m.push('Customer email');
    if (sendMethod !== 'manual' && !customer?.phone && sendMethod !== 'email') m.push('Customer phone');
    return m;
  }, [extras, buses, sendMethod, customer]);

  const submit = async (isDraft) => {
   if (!isDraft) {
     setTouched(true);
     if (missing.length > 0) return;
   }
   setBusy(isDraft ? 'save' : 'send');
    try {
      let invoiceId = invoiceIdProp;
      if (!invoiceId) invoiceId = (await ensureInvoiceSaved?.())?.invoiceId;
      if (!invoiceId) throw new Error('Please save the invoice first.');

      // Snapshot = cart data + typed extras, so the public signing page has one object.
      const { vehicles, ...rest } = extras;
      const form = {
        ...rest,
        warranty: buses[0]?.warranty || '',
        buses: buses.map((b, i) => ({ ...b, ...(vehicles[i] || {}) })),
        sig,
      };

      const res = await fetch(`${API_BASE_URL}/wrap-contracts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          invoiceId, contractId: data?.id || null, form,
          sendMethod: isDraft ? 'manual' : sendMethod,
          draft: isDraft,
          customer: { name: customer?.name, email: customer?.email, phone: customer?.phone },
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || 'Failed to send contract');
      onChange(json.contract);
      setOpen(false);
      if (json.delivery?.sms === false) alert('⚠️ Saved, but the SMS could not be delivered.');
      if (json.delivery?.email === false) alert('⚠️ Saved, but the email could not be delivered.');
    } catch (e) { alert(`❌ ${e.message}`); } finally { setBusy(false); }
  };

  const remove = async () => {
    if (!window.confirm('Remove this wrap contract?')) return;
    try {
      const res = await fetch(`${API_BASE_URL}/wrap-contracts/${data.id}`, { method: 'DELETE' });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || 'Failed to remove');
      onChange(null);
    } catch (e) { alert(`❌ ${e.message}`); }
  };

  const copyLink = async () => { await navigator.clipboard.writeText(data.link); alert('🔗 Link copied'); };

  const chip = (s) => {
    const m = { draft: ['#f3f4f6', '#374151', 'Draft'], sent: ['#fef3c7', '#b45309', 'Sent'], viewed: ['#dbeafe', '#1d4ed8', 'Viewed'], signed: ['#dcfce7', '#16a34a', 'Signed'] }[s] || ['#f3f4f6', '#374151', s];
    return <span style={{ marginLeft: 8, padding: '1px 8px', borderRadius: 10, fontSize: 11, fontWeight: 700, background: m[0], color: m[1] }}>{m[2]}</span>;
  };

  const inp = { padding: '6px 8px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13, width: '100%' };
  const lbl = { fontSize: 11, fontWeight: 700, color: '#374151', display: 'block', marginBottom: 3 };
  const req = <span style={{ color: '#ef4444' }}> *</span>;
  const bad = (v) => touched && !String(v || '').trim();
  const withErr = (v) => (bad(v) ? { ...inp, borderColor: '#ef4444' } : inp);
  const ro = { fontSize: 12, color: '#4b5563' };

  return (
    <div className="ci-panel">
      <h3 className="ci-panel-title">🚌 Vehicle Wrap Contract</h3>

      {data && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 12, padding: 10, border: `1px solid ${isStale && !isSigned ? '#fde68a' : '#e5e7eb'}`, borderRadius: 8, flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 160 }}>
            <div style={{ fontWeight: 700, fontSize: 14 }}>Wrap Contract {data.stamp}{chip(data.status)}</div>
            <div style={{ fontSize: 12, color: '#6b7280' }}>
              {money(r2(data.form.buses.reduce((s, b) => s + (+b.wrapCost || 0) * (1 + (+data.form.taxRate || 0) / 100) + (+b.installCost || 0), 0)))} incl. tax
              {data.paymentMethod ? ` • Pay by ${data.paymentMethod}` : ''}
            </div>
            {isStale && !isSigned && data.status !== 'draft' && (
              <div style={{ fontSize: 12, color: '#b45309', fontWeight: 600, marginTop: 4 }}>
                ⚠ Wrap details changed in Add Items after this was sent. Use Edit / Resend so the customer signs the current version.
              </div>
            )}
          </div>
          {data.status !== 'draft' && <button type="button" className="btn-ghost" onClick={copyLink}>🔗 Copy link</button>}
          {!isSigned && <button type="button" className="btn-ghost" onClick={openForm}>✏ Edit / Resend</button>}
          {!isSigned && <button type="button" className="btn-ghost" style={{ color: '#dc2626' }} onClick={remove}>✕</button>}
        </div>
      )}

      {!data && !open && (
        <button type="button" className="btn-primary" style={{ marginTop: 12 }} onClick={openForm}>＋ Create Wrap Contract</button>
      )}

      {open && extras && (
        <div style={{ marginTop: 12 }}>

          {/* READ-ONLY: pulled from Add Items */}
          <div style={{ fontSize: 12, fontWeight: 800, color: '#1e3a8a', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>
            From Add Items (edit there)
          </div>
          {buses.map((b, i) => (
            <div key={b.cartId || i} style={{ border: '1px solid #bfdbfe', background: '#f8fbff', borderRadius: 8, padding: 10, marginBottom: 8 }}>
              <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                {b.graphicsUrl && <img src={b.graphicsUrl} alt="" style={{ width: 56, height: 44, borderRadius: 6, objectFit: 'contain', background: '#f3f4f6' }} />}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 13, color: '#111827' }}>{b.label}</div>
                  <div style={ro}>
                    {[b.brand, b.warranty && `${b.warranty} warranty`].filter(Boolean).join(' · ') || '—'}
                  </div>
                  <div style={ro}>
                    {b.sides.map((s) => `${s.name || 'Side'} ${s.w || 0}×${s.h || 0} ft`).join(', ')} ({b.sqftPerBus} sq ft/vehicle) · {b.qty} vehicle{b.qty === 1 ? '' : 's'}
                  </div>
                  <div style={ro}>Wrap {money(b.wrapCost)} · Install {money(b.installCost)}</div>
                </div>
              </div>

              {/* Only what the cart cannot supply, per wrap line */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 8, marginTop: 10 }}>
                <div>
                  <label style={lbl}>Vehicle year / make / model{req}</label>
                  <input
                    style={withErr(extras.vehicles[i]?.vehicleDesc)}
                    placeholder={b.qty > 1 ? 'e.g. 2022 Ford Transit (all vehicles)' : 'e.g. 2022 Ford Transit'}
                    value={extras.vehicles[i]?.vehicleDesc || ''}
                    onChange={(e) => setVehicle(i, { vehicleDesc: e.target.value })}
                  />
                </div>
                <div>
                  <label style={lbl}>Plate or VIN{req}</label>
                  <input
                    style={withErr(extras.vehicles[i]?.plateOrVin)}
                    placeholder={b.qty > 1 ? `${b.qty} plates/VINs, comma separated` : 'Plate or VIN'}
                    value={extras.vehicles[i]?.plateOrVin || ''}
                    onChange={(e) => setVehicle(i, { plateOrVin: e.target.value })}
                  />
                </div>
              </div>
            </div>
          ))}

          {/* CONTRACT-ONLY FIELDS */}
          <div style={{ fontSize: 12, fontWeight: 800, color: '#374151', textTransform: 'uppercase', letterSpacing: '0.05em', margin: '14px 0 6px' }}>
            Contract details
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10, marginBottom: 12 }}>
            <div><label style={lbl}>Attention{req}</label><input style={withErr(extras.attention)} value={extras.attention} onChange={(e) => setField('attention', e.target.value)} /></div>
            <div><label style={lbl}>Contract date{req}</label><input type="date" style={withErr(extras.contractDate)} value={extras.contractDate} onChange={(e) => setField('contractDate', e.target.value)} /></div>
            <div><label style={lbl}>Tax % (wrap only)</label><input type="number" step="0.01" style={inp} value={extras.taxRate} onChange={(e) => setField('taxRate', e.target.value)} /></div>
            <div><label style={lbl}>Signer name{req}</label><input style={withErr(extras.signerName)} value={extras.signerName} onChange={(e) => setField('signerName', e.target.value)} /></div>
            <div><label style={lbl}>Signer title{req}</label><input style={withErr(extras.signerTitle)} placeholder="e.g. Owner, Fleet Manager" value={extras.signerTitle} onChange={(e) => setField('signerTitle', e.target.value)} /></div>
            <div><label style={lbl}>Install date{req}</label><input type="date" style={withErr(extras.installDate)} value={extras.installDate} onChange={(e) => setField('installDate', e.target.value)} /></div>
            <div style={{ gridColumn: '1 / -1' }}><label style={lbl}>Install location{req}</label><input style={withErr(extras.installLocation)} placeholder="Address where the wrap will be installed" value={extras.installLocation} onChange={(e) => setField('installLocation', e.target.value)} /></div>
            <div style={{ gridColumn: '1 / -1' }}><label style={lbl}>Billing address{req}</label><input style={withErr(extras.billingAddress)} value={extras.billingAddress} onChange={(e) => setField('billingAddress', e.target.value)} /></div>
            <div style={{ gridColumn: '1 / -1' }}>
              <TermsSelector value={extras.termsText || ''} onChange={(text) => setField('termsText', text)} />
            </div>
            <div style={{ gridColumn: '1 / -1' }}><label style={lbl}>Special instructions (optional)</label><textarea rows={2} style={{ ...inp, resize: 'vertical' }} value={extras.specialInstructions} onChange={(e) => setField('specialInstructions', e.target.value)} /></div>
          </div>

          <div style={{ fontSize: 13, background: '#f8fafc', border: '1px solid #e5e7eb', borderRadius: 8, padding: 10, marginBottom: 10 }}>
            Wrap {money(wrapSum)} + Tax {money(tax)} + Install {money(instSum)} = <b>{money(wrapSum + tax + instSum)}</b>
          </div>

          {touched && missing.length > 0 && (
            <div style={{ fontSize: 12, color: '#b91c1c', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, padding: '8px 10px', marginBottom: 10 }}>
              Please fill in: {missing.join(', ')}
            </div>
          )}

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <select className="pl-select" style={{ width: 'auto' }} value={sendMethod} onChange={(e) => setSendMethod(e.target.value)}>
              <option value="both">SMS + Email</option><option value="sms">SMS only</option>
              <option value="email">Email only</option><option value="manual">Don't send (copy link)</option>
            </select>
            <button type="button" className="btn-primary" disabled={!!busy} onClick={() => submit(false)}>{busy === 'send' ? 'Sending…' : 'Generate & Send Contract'}</button>
            <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>Cancel</button>
            {(!data || data.status === 'draft') && (
               <button type="button" className="btn-ghost" disabled={!!busy} onClick={() => submit(true)}>
                {busy === 'save' ? 'Saving…' : '💾 Save'}
               </button>
           )}
          </div>
        </div>
      )}
    </div>
  );
};

export default WrapContractCard;