import React, { useState, useMemo } from 'react';
import { API_BASE_URL } from '../../config';
import TermsSelector from './TermsSelector';
import { calcWrap } from './VehicleWrapPicker'; // adjust the path if the picker lives elsewhere

// CRM-side card. One wrap contract per invoice, built from the cart's type 'B' lines.
// Wrap details (qty, sides, rates, warranty, designs) are entered ONCE in Add Items and
// shown here read-only. This card only collects what the contract itself needs.
// Props: wrapItems (cart items with type 'B'), customer, invoiceId, ensureInvoiceSaved,
//        data (saved contract or undefined), onChange(nextContract | null)

const money = (n) => `$${(Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const SERVICE_LABEL = { print: 'Print only', wrap: 'Wrap only', both: 'Wrap + install' };

// Splits the picker's price into the two lines the contract carries.
// Profit is shared between print and install in proportion to their cost, so the
// line labels stay honest. Amounts are for the WHOLE line (all vehicles).
const splitCosts = (w) => {
  // wraps saved with explicit costs keep them
  if (w.wrapCost != null || w.installCost != null) {
    return { wrapCost: Number(w.wrapCost) || 0, installCost: Number(w.installCost) || 0 };
  }
  const t = calcWrap(w);
  const hasPrint = w.service !== 'wrap';
  if (t.cost <= 0) return { wrapCost: hasPrint ? t.profit : 0, installCost: hasPrint ? 0 : t.profit };
  const k = 1 + t.profit / t.cost;
  const wrapCost = r2(t.print * k);
  return { wrapCost, installCost: r2(t.cost + t.profit - wrapCost) };
};

// Always derived from the cart, never typed here.
const busesFromCart = (wrapItems) =>
  wrapItems.map((it, i) => {
    const w = it.wrap || {};
    const rawSides = w.sides?.length ? w.sides : [{ id: 1, name: 'Side', w: w.w, h: w.h }];
    const sides = rawSides.map((s) => ({
      id: s.id, name: s.name || '', w: s.w ?? '', h: s.h ?? '', imageUrl: s.imageUrl || '',
    }));
    const { wrapCost, installCost } = splitCosts(w);
    return {
      cartId: it.id,
      label: it.name || `Bus ${i + 1}`,
      service: w.service || 'both',
      brand: w.brand || '',
      warranty: w.warranty || '',
      qty: Math.max(1, parseInt(w.qty, 10) || 1),
      sides,
      width: Number(sides[0].w) || 0,
      height: Number(sides[0].h) || 0,
      sqftPerBus: Number(w.sqftPerBus) || calcWrap(w).sqftEach,
      wrapCost,
      installCost,
      graphicsUrl: w.imageUrl || w.graphicsUrl || '',
    };
  });

// Changes when anything the customer will sign changes in Add Items.
const signatureOf = (buses) =>
  JSON.stringify(buses.map((b) => [
    b.cartId, b.service, b.brand, b.warranty, b.qty, b.sqftPerBus, b.wrapCost, b.installCost, b.graphicsUrl,
    b.sides.map((s) => [s.name, s.w, s.h, s.imageUrl]),
  ]));

const emptyExtras = (customer, wrapItems) => ({
  attention: customer?.name || '',
  contractDate: today(),
  taxRate: wrapItems[0]?.wrap?.taxPct ?? 9.5,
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
  // Print Only wraps are not installed by us, so install date / location only apply
  // when at least one wrap includes installation.
  const needsInstall = useMemo(() => buses.some((b) => b.service !== 'print'), [buses]);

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
  const contractTotal = r2(wrapSum + tax + instSum);
  const invoiceLine = r2(wrapItems.reduce((s, it) => s + (Number(it.price) || 0), 0));
  const drift = r2(contractTotal - invoiceLine);

  // Only fields the cart cannot supply.
  const missing = useMemo(() => {
    if (!extras) return [];
    const m = [];
    const req = [
      ['attention', 'Attention'], ['contractDate', 'Contract date'], ['billingAddress', 'Billing address'],
      ['signerName', 'Signer name'], ['signerTitle', 'Signer title'],
      ...(needsInstall ? [['installLocation', 'Install location'], ['installDate', 'Install date']] : []),
    ];
    req.forEach(([k, label]) => { if (!String(extras[k] || '').trim()) m.push(label); });
    extras.vehicles.forEach((v, i) => {
      if (!String(v.vehicleDesc || '').trim()) m.push(`${buses[i]?.label || `Wrap ${i + 1}`}: vehicle year/make/model`);
      if (!String(v.plateOrVin || '').trim()) m.push(`${buses[i]?.label || `Wrap ${i + 1}`}: plate or VIN`);
    });
    if (sendMethod !== 'manual' && !customer?.email && sendMethod !== 'sms') m.push('Customer email');
    if (sendMethod !== 'manual' && !customer?.phone && sendMethod !== 'email') m.push('Customer phone');
    return m;
  }, [extras, buses, sendMethod, customer, needsInstall]);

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
        needsInstall,
        installDate: needsInstall ? (rest.installDate || '') : '',
        installLocation: needsInstall ? (rest.installLocation || '') : '',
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

  return (
    <div className="ci-panel">
      <style>{CSS}</style>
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
        <div className="wc" style={{ marginTop: 12 }}>

          {/* READ-ONLY: pulled from Add Items */}
          <div style={{ fontSize: 12, fontWeight: 800, color: '#1e3a8a', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>
            From Add Items (edit there)
          </div>

          {buses.map((b, i) => {
            const hasPrint = b.service !== 'wrap';
            const hasInstall = b.service !== 'print';
            return (
              <div className="wc-bus" key={b.cartId || i}>
                <div className="wc-top">
                  {b.graphicsUrl && (
                    <a href={b.graphicsUrl} target="_blank" rel="noreferrer" title="Open full design">
                      <img className="wc-full" src={b.graphicsUrl} alt="Full vehicle design" />
                    </a>
                  )}
                  <div className="wc-head">
                    <div className="wc-titlerow">
                      <div className="wc-title">{b.label}</div>
                      {b.graphicsUrl && (
                        <a className="wc-view" href={b.graphicsUrl} target="_blank" rel="noreferrer">👁 View design</a>
                      )}
                    </div>
                    <div className="wc-chips">
                      <span className="wc-chip">{SERVICE_LABEL[b.service] || SERVICE_LABEL.both}</span>
                      {b.brand && <span className="wc-chip g">{b.brand}</span>}
                      {b.warranty && <span className="wc-chip g">{b.warranty} warranty</span>}
                      <span className="wc-chip g">{b.qty} vehicle{b.qty === 1 ? '' : 's'}</span>
                    </div>
                  </div>
                </div>

                <div className="wc-sides">
                  {b.sides.map((s, k) => (
                    <div className="wc-side" key={s.id ?? k}>
                      {s.imageUrl ? (
                        <a href={s.imageUrl} target="_blank" rel="noreferrer" title="Open design" style={{ display: 'flex' }}>
                          <img className="wc-thumb" src={s.imageUrl} alt={`${s.name || 'Side'} design`} />
                        </a>
                      ) : (
                        <span className="wc-thumb ph" title="No design uploaded" aria-hidden="true" />
                      )}
                      <span className="wc-sname">{s.name || `Side ${k + 1}`}</span>
                      <span className="wc-sdim">{s.w || 0} × {s.h || 0} ft</span>
                      {s.imageUrl && (
                        <a className="wc-view" href={s.imageUrl} target="_blank" rel="noreferrer">👁 View</a>
                      )}
                    </div>
                  ))}
                  <div className="wc-sfoot">
                    <span>{b.sqftPerBus} sq ft / vehicle</span>
                    <span>{r2(b.sqftPerBus * b.qty)} sq ft total</span>
                  </div>
                </div>

                <div className="wc-money">
                  <div><span>Wrap</span><b>{hasPrint ? money(b.wrapCost) : '—'}</b></div>
                  <div><span>Install</span><b>{hasInstall ? money(b.installCost) : '—'}</b></div>
                  <div className="t"><span>Subtotal</span><b>{money(b.wrapCost + b.installCost)}</b></div>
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
            );
          })}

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
            {needsInstall && (
            <div><label style={lbl}>Install date{req}</label><input type="date" style={withErr(extras.installDate)} value={extras.installDate} onChange={(e) => setField('installDate', e.target.value)} /></div>
            )}
            {needsInstall ? (
            <div style={{ gridColumn: '1 / -1' }}><label style={lbl}>Install location{req}</label><input style={withErr(extras.installLocation)} placeholder="Address where the wrap will be installed" value={extras.installLocation} onChange={(e) => setField('installLocation', e.target.value)} /></div>
            ) : (
              <div style={{ gridColumn: '1 / -1', fontSize: 12, color: '#475569', background: '#f1f5f9', border: '1px solid #e2e8f0', borderRadius: 8, padding: '8px 10px' }}>
                Print only: nothing is installed, so install date and location are not needed.
              </div>
            )}
            <div style={{ gridColumn: '1 / -1' }}><label style={lbl}>Billing address{req}</label><input style={withErr(extras.billingAddress)} value={extras.billingAddress} onChange={(e) => setField('billingAddress', e.target.value)} /></div>
            <div style={{ gridColumn: '1 / -1' }}>
              <TermsSelector value={extras.termsText || ''} onChange={(text) => setField('termsText', text)} />
            </div>
            <div style={{ gridColumn: '1 / -1' }}><label style={lbl}>Special instructions (optional)</label><textarea rows={2} style={{ ...inp, resize: 'vertical' }} value={extras.specialInstructions} onChange={(e) => setField('specialInstructions', e.target.value)} /></div>
          </div>

          <div className="wc-sum">
            <div><span>Wrap</span><b>{money(wrapSum)}</b></div>
            <div><span>Tax ({Number(extras.taxRate) || 0}%)</span><b>{money(tax)}</b></div>
            <div><span>Install</span><b>{money(instSum)}</b></div>
            <div className="t"><span>Contract total</span><b>{money(contractTotal)}</b></div>
          </div>

          {Math.abs(drift) > 0.01 && (
            <div className="wc-note">
              Contract total is {money(Math.abs(drift))} {drift > 0 ? 'above' : 'below'} the invoice line ({money(invoiceLine)}).
              Tax here is charged on the wrap price including profit, while the invoice taxes the print cost only.
            </div>
          )}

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

const CSS = `
.wc { container-type: inline-size; }
.wc *, .wc *::before, .wc *::after { box-sizing: border-box; }

.wc-bus { border: 1px solid #bfdbfe; background: #f8fbff; border-radius: 10px; padding: 10px; margin-bottom: 8px; }
.wc-top { display: flex; align-items: flex-start; gap: 10px; }
.wc-full { display: block; width: 56px; height: 44px; flex: none; border-radius: 6px; object-fit: contain; background: #f3f4f6; border: 1px solid #e5e7eb; }
.wc-head { flex: 1; min-width: 0; }
.wc-titlerow { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
.wc-titlerow .wc-title { flex: 1; min-width: 0; }
.wc-view { flex: none; font-size: 11px; font-weight: 700; line-height: 1; padding: 5px 8px; color: #1d4ed8; background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 6px; text-decoration: none; white-space: nowrap; }
.wc-title { font-size: 14px; font-weight: 700; color: #111827; line-height: 1.25; overflow-wrap: anywhere; }
.wc-chips { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 5px; }
.wc-chip { font-size: 11px; font-weight: 600; line-height: 1; padding: 4px 8px; border-radius: 999px; background: #dbeafe; color: #1e40af; white-space: nowrap; }
.wc-chip.g { background: #eef2f7; color: #475569; }

.wc-sides { margin-top: 8px; border: 1px solid #dbe5f5; border-radius: 8px; background: #fff; overflow: hidden; }
.wc-side { display: flex; align-items: center; gap: 8px; padding: 6px 8px; font-size: 12px; color: #374151; }
.wc-side + .wc-side { border-top: 1px solid #eef2f9; }
.wc-thumb { display: block; width: 40px; height: 30px; flex: none; border-radius: 5px; object-fit: cover; background: #f3f4f6; border: 1px solid #e5e7eb; }
.wc-thumb.ph { border-style: dashed; background: #fafbff; }
.wc-sname { flex: 1; min-width: 0; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.wc-sdim { flex: none; color: #6b7280; white-space: nowrap; font-variant-numeric: tabular-nums; }
.wc-sfoot { display: flex; justify-content: space-between; gap: 8px; flex-wrap: wrap; padding: 6px 8px; font-size: 11px; font-weight: 600; color: #475569; background: #f4f7fc; border-top: 1px solid #e3eaf6; }

.wc-money { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; margin-top: 8px; }
.wc-money > div { min-width: 0; padding: 6px 8px; background: #fff; border: 1px solid #dbe5f5; border-radius: 8px; }
.wc-money span { display: block; font-size: 10.5px; font-weight: 600; color: #6b7280; }
.wc-money b { display: block; font-size: 13px; color: #111827; white-space: nowrap; font-variant-numeric: tabular-nums; }
.wc-money .t { background: #eff4ff; border-color: #c7d7fb; }
.wc-money .t b { color: #0a3fe0; }

.wc-sum { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 6px 16px; padding: 8px 10px; margin-bottom: 10px; background: #f8fafc; border: 1px solid #e5e7eb; border-radius: 8px; }
.wc-sum span { display: block; font-size: 11px; color: #6b7280; }
.wc-sum b { font-size: 13px; color: #111827; font-variant-numeric: tabular-nums; }
.wc-sum .t { margin-left: auto; text-align: right; }
.wc-sum .t b { font-size: 16px; color: #0a3fe0; }
.wc-note { margin-bottom: 10px; padding: 8px 10px; font-size: 12px; line-height: 1.4; color: #92400e; background: #fffbeb; border: 1px solid #fde68a; border-radius: 8px; }

@container (max-width: 380px) {
  .wc-money { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .wc-money .t { grid-column: 1 / -1; }
  .wc-full { width: 48px; height: 38px; }
  .wc-sum .t { margin-left: 0; text-align: left; flex-basis: 100%; }
}
`;

export default WrapContractCard;