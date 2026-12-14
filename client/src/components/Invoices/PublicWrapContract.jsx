import React, { useState, useEffect, useRef } from 'react';
import { useParams } from 'react-router-dom';
import { API_BASE_URL } from '../../config';

const money = (n) => `$${(Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const money0 = (n) => `$${(Number(n) || 0).toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
const fmtDate = (v) => {
  const d = new Date(v);
  return isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
};
const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const SignaturePad = ({ onChange }) => {
  const ref = useRef(null);
  const drawing = useRef(false);
  const [empty, setEmpty] = useState(true);

  useEffect(() => {
    const c = ref.current;
    const ratio = window.devicePixelRatio || 1;
    const r = c.getBoundingClientRect();
    c.width = r.width * ratio; c.height = r.height * ratio;
    const ctx = c.getContext('2d');
    ctx.scale(ratio, ratio);
    ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#1e3a8a';
  }, []);

  const pos = (e) => { const r = ref.current.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const start = (e) => {
    e.preventDefault(); ref.current.setPointerCapture(e.pointerId); drawing.current = true;
    const { x, y } = pos(e); const ctx = ref.current.getContext('2d');
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 0.01, y); ctx.stroke();
  };
  const move = (e) => {
    if (!drawing.current) return;
    const { x, y } = pos(e); const ctx = ref.current.getContext('2d'); ctx.lineTo(x, y); ctx.stroke();
  };
  const end = () => {
    if (!drawing.current) return;
    drawing.current = false; setEmpty(false); onChange(ref.current.toDataURL('image/png'));
  };
  const clear = () => {
    const c = ref.current; const r = c.getBoundingClientRect();
    c.getContext('2d').clearRect(0, 0, r.width, r.height); setEmpty(true); onChange('');
  };

  return (
    <div className="pwc-pad-wrap">
      <canvas ref={ref} className="pwc-pad" onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={end} />
      {empty && <span className="pwc-pad-hint">✍ Sign here with your finger or mouse</span>}
      <button type="button" className="pwc-pad-clear" onClick={clear}>Clear</button>
    </div>
  );
};

const PAY_OPTIONS = [
  { key: 'card', label: 'Card' },
  { key: 'zelle', label: 'Zelle®' },
  { key: 'check', label: 'Check' },
];

const US_STATES = 'AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split(' ');
const EMPTY_ADDR = { line1: '', line2: '', city: '', state: '', zip: '' };
const ADDR_TITLES = { billing: 'Billing', install: 'Install', shipping: 'Shipping' };

const AddressBlock = ({ k, addr, same, setAddr, setSame }) => {
  const linked = same[k];
  const isSource = Object.values(same).includes(k);
  const src = addr[linked || k];
  const set = (f) => (e) => setAddr((p) => ({ ...p, [k]: { ...p[k], [f]: e.target.value } }));
  const field = (f, label, props = {}) => (
    <label className={f === 'line1' ? 'pwc-full' : ''}>{label}
      <input className="pwc-input" value={addr[k][f]} onChange={set(f)} required={f !== 'line2'} {...props} />
    </label>
  );

  return (
    <div className="pwc-addr">
      <div className="pwc-addr-head">
        <b>{ADDR_TITLES[k]} Address</b>
        <div>
          {Object.keys(ADDR_TITLES).filter((o) => o !== k).map((o) => (
            <label key={o}>
              <input type="checkbox" checked={linked === o} disabled={isSource || Boolean(same[o])}
                onChange={(e) => setSame((p) => ({ ...p, [k]: e.target.checked ? o : '' }))} />
              Same as {ADDR_TITLES[o]} Address
            </label>
          ))}
        </div>
      </div>
      {linked ? (
        <div className="pwc-addr-copy">
          {[src.line1, src.line2, src.city, `${src.state} ${src.zip}`.trim()].filter(Boolean).join(', ') || `Fill in the ${ADDR_TITLES[linked]} Address`}
        </div>
      ) : (
        <div className="pwc-grid">
          {field('line1', 'Address')}
          {field('line2', 'Apt, Suite, etc. (Optional)')}
          {field('city', 'City')}
          <label>State
            <select className="pwc-input" value={addr[k].state} onChange={set('state')} required>
              <option value="">Select</option>
              {US_STATES.map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
          {field('zip', 'ZIP Code', { inputMode: 'numeric', pattern: '\\d{5}(-\\d{4})?' })}
        </div>
      )}
    </div>
  );
};

const PublicWrapContract = () => {
  const { token } = useParams();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [contract, setContract] = useState(null);

  const [payMethod, setPayMethod] = useState('card');
  const [agree, setAgree] = useState(false);
  const [signature, setSignature] = useState('');
  const [signDate, setSignDate] = useState(todayISO());
  const [submitting, setSubmitting] = useState(false);
  const [addr, setAddr] = useState({ billing: EMPTY_ADDR, install: EMPTY_ADDR, shipping: EMPTY_ADDR });
  const [same, setSame] = useState({ billing: '', install: 'billing', shipping: '' });

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/wrap-contracts/public/${token}`);
        const data = await res.json();
        if (!data.success) throw new Error(data.message || 'Contract not found.');
        setContract(data.contract);
        setAddr((p) => ({
          ...p,
          billing: { ...p.billing, line1: data.contract.billingAddress || '' },
          install: { ...p.install, line1: data.contract.installLocation || '' },
        }));
        if (data.contract.paymentMethod) setPayMethod(data.contract.paymentMethod);
      } catch (e) { setError(e.message); } finally { setLoading(false); }
    })();
  }, [token]);

  const handleSign = async (e) => {
    e.preventDefault();
    if (!agree) return alert('Please accept the terms to continue.');
    if (!signature) return alert('Please sign to continue.');
    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE_URL}/wrap-contracts/public/${token}/sign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          signedName: (contract.attention || contract.customerName || '').trim(),
          signature, signedDate: signDate, paymentMethod: payMethod, agree: true,
          addresses: Object.fromEntries(Object.keys(addr).map((k) => [k, addr[same[k] || k]])),
        }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.message || 'Failed to sign.');
      if (data.redirectUrl) return window.location.replace(data.redirectUrl);
      setContract((p) => ({ ...p, status: 'signed', signature, signedAt: new Date().toISOString(), paymentMethod: payMethod }));
    } catch (err) { alert(`❌ ${err.message}`); } finally { setSubmitting(false); }
  };

  if (loading) return <div style={{ padding: 40, textAlign: 'center', fontFamily: 'sans-serif' }}>Loading contract…</div>;
  if (error) return <div style={{ padding: 40, textAlign: 'center', color: '#dc2626', fontFamily: 'sans-serif' }}>{error}</div>;
  if (!contract) return null;

  const t = contract.totals;
  const isSigned = contract.status === 'signed';

  return (
    <div className="pwc-wrapper">
      <style>{`
        .pwc-wrapper, .pwc-wrapper *, .pwc-wrapper *::before, .pwc-wrapper *::after { box-sizing: border-box; }
        .pwc-wrapper { background: #eef3fb; min-height: 100vh; padding: 16px 12px 40px; font-family: 'Inter', system-ui, -apple-system, 'Segoe UI', sans-serif; color: #111827; }
        .pwc-card { max-width: 520px; margin: 0 auto; background: #fff; border: 1px solid #dbe4f3; border-radius: 16px; padding: 18px; box-shadow: 0 4px 16px rgba(15,23,42,.06); }
        .pwc-top { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 14px; }
        .pwc-brand { font-weight: 900; font-size: 22px; color: #1d4ed8; line-height: 1; }
        .pwc-brand small { display: block; font-size: 9px; letter-spacing: .12em; color: #6b7280; font-weight: 600; margin-top: 3px; }
        .pwc-title { background: #1e3a8a; color: #fff; padding: 10px 16px; border-radius: 10px; font-weight: 800; font-size: 18px; text-align: center; line-height: 1.15; }
        .pwc-meta { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; border: 1px solid #dbe4f3; border-radius: 10px; padding: 10px; margin-bottom: 14px; }
        .pwc-meta span { display: block; font-size: 11px; color: #6b7280; font-weight: 600; }
        .pwc-meta b { font-size: 14px; color: #111827; word-break: break-word; }
        .pwc-bus { display: grid; grid-template-columns: 70px 1fr auto; gap: 10px; align-items: center; padding: 10px; border: 1px solid #dbe4f3; border-radius: 10px; margin-bottom: 8px; }
        .pwc-bus-tag { background: #dbeafe; color: #1e3a8a; font-weight: 800; padding: 6px 8px; border-radius: 8px; text-align: center; font-size: 14px; }
        .pwc-bus-det { font-size: 13px; color: #374151; }
        .pwc-bus-det a { color: #2563eb; font-weight: 600; text-decoration: none; }
        .pwc-bus-tot { text-align: right; background: #eaf2ff; border-radius: 8px; padding: 6px 10px; }
        .pwc-bus-tot b { display: block; font-size: 18px; color: #1e3a8a; }
        .pwc-bus-tot small { font-size: 10px; color: #6b7280; }
        .pwc-strip { display: grid; grid-template-columns: repeat(3, 1fr); text-align: center; border: 1px solid #dbe4f3; border-radius: 10px; margin: 12px 0; }
        .pwc-strip div { padding: 10px 4px; border-right: 1px solid #dbe4f3; } .pwc-strip div:last-child { border-right: none; }
        .pwc-strip span { display: block; font-size: 11px; color: #6b7280; font-weight: 600; } .pwc-strip b { font-size: 16px; }
        .pwc-total { background: #1e3a8a; color: #fff; border-radius: 12px; padding: 14px 16px; display: flex; justify-content: space-between; align-items: center; }
        .pwc-total span { font-size: 18px; font-weight: 800; } .pwc-total b { font-size: 28px; font-weight: 900; }
        .pwc-warr { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 12px 4px; font-size: 14px; border-bottom: 1px solid #e5e7eb; margin-bottom: 14px; flex-wrap: wrap; }
        .pwc-warr a { color: #2563eb; font-weight: 600; text-decoration: none; }
        .pwc-pay { display: flex; gap: 8px; margin-bottom: 8px; flex-wrap: wrap; }
        .pwc-pay-lbl { background: #1e3a8a; color: #fff; padding: 7px 14px; border-radius: 8px; font-weight: 800; font-size: 14px; }
        .pwc-pay label { display: flex; align-items: center; gap: 6px; padding: 7px 12px; border: 1.5px solid #dbe4f3; border-radius: 8px; font-weight: 700; font-size: 14px; cursor: pointer; }
        .pwc-pay label.on { border-color: #2563eb; background: #eaf2ff; }
        .pwc-note { font-size: 12px; color: #6b7280; background: #f8fafc; border: 1px dashed #cbd5e1; border-radius: 8px; padding: 8px 10px; margin-bottom: 14px; }
        .pwc-lbl { font-size: 13px; font-weight: 700; color: #1e3a8a; display: block; margin-bottom: 5px; }
        .pwc-pad-wrap { position: relative; }
        .pwc-pad { display: block; width: 100%; height: 120px; border: 1px dashed #94a3b8; border-radius: 8px; background: #f8fafc; touch-action: none; cursor: crosshair; }
        .pwc-pad-hint { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; color: #94a3b8; font-size: 14px; pointer-events: none; }
        .pwc-pad-clear { position: absolute; top: 6px; right: 6px; padding: 3px 10px; font-size: 12px; border: 1px solid #cbd5e1; border-radius: 6px; background: #fff; cursor: pointer; }
        .pwc-input { width: 100%; min-height: 42px; padding: 9px 12px; border: 1px solid #d5deed; border-radius: 8px; font-size: 15px; font-weight: 600; font-family: inherit; }
        .pwc-check { display: flex; gap: 10px; align-items: flex-start; margin: 12px 0; font-size: 14px; cursor: pointer; }
        .pwc-check input { width: 18px; height: 18px; margin-top: 2px; accent-color: #2563eb; }
        .pwc-btn { width: 100%; padding: 15px; border: none; border-radius: 10px; background: #16a34a; color: #fff; font-size: 17px; font-weight: 800; cursor: pointer; margin-top: 8px; }
        .pwc-btn:disabled { background: #94a3b8; cursor: not-allowed; }
        .pwc-done { text-align: center; padding: 26px 8px 10px; }
        .pwc-done .ck { width: 64px; height: 64px; border-radius: 50%; background: #dcfce7; color: #16a34a; font-size: 32px; display: flex; align-items: center; justify-content: center; margin: 0 auto 14px; }
        @media (max-width: 420px) { .pwc-bus { grid-template-columns: 1fr; } .pwc-bus-tot { text-align: left; } .pwc-total b { font-size: 24px; } }
        .pwc-addr { border-top: 1px solid #e5e7eb; padding: 12px 0; }
.pwc-addr-head { display: flex; justify-content: space-between; gap: 8px; flex-wrap: wrap; margin-bottom: 8px; }
.pwc-addr-head label { display: flex; align-items: center; gap: 6px; font-size: 12px; }
.pwc-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; font-size: 12px; font-weight: 700; }
.pwc-full { grid-column: 1 / -1; }
.pwc-addr-copy { background: #e5e7eb; color: #6b7280; border-radius: 8px; padding: 10px 12px; font-size: 14px; }
.pwc-terms { border: 1px solid #dbe4f3; border-radius: 10px; padding: 10px 12px; font-size: 13px; }
.pwc-terms summary { font-weight: 700; color: #1e3a8a; cursor: pointer; }
.pwc-terms div { white-space: pre-wrap; max-height: 220px; overflow-y: auto; margin-top: 8px; }
      `}</style>

      <div className="pwc-card">
        <div className="pwc-top">
          <div className="pwc-brand">Global Customs<small>WRAPS · UPHOLSTERY · APPAREL</small></div>
          <div className="pwc-title">Vehicle Wrap<br />Contract</div>
        </div>

        <div className="pwc-meta">
          <div><span>Customer</span><b>{contract.customerName || '—'}</b></div>
          <div><span>Attention</span><b>{contract.attention || '—'}</b></div>
          <div><span>Date</span><b>{fmtDate(contract.contractDate)}</b></div>
        </div>

        {t.buses.map((b, i) => (
          <div className="pwc-bus" key={i}>
            <div className="pwc-bus-tag">{b.label || `Bus ${i + 1}`}</div>
            <div className="pwc-bus-det">
              Qty {b.qty} · {b.sqftPerBus} sq ft/bus · {b.totalSqft} sq ft
              {b.graphicsUrl && <div><a href={b.graphicsUrl} target="_blank" rel="noopener noreferrer">See Graphics ↗</a></div>}
            </div>
            <div className="pwc-bus-tot">
              <b>{money0(b.total)}</b>
              <small>{money0(b.wrapCost)} wrap · {money0(b.installCost)} install</small>
            </div>
          </div>
        ))}

        <div className="pwc-strip">
          <div><span>Wrap Materials</span><b>{money(t.wrapMaterials)}</b></div>
          <div><span>Tax ({t.taxRate}% on Wrap)</span><b>{money(t.tax)}</b></div>
          <div><span>Installation</span><b>{money(t.installation)}</b></div>
        </div>

        <div className="pwc-total"><span>Contract Total</span><b>{money(t.contractTotal)}</b></div>

        <div className="pwc-warr">
          <span>🛡 <b>Warranty:</b> {contract.warranty || '—'}</span>
          {contract.termsUrl && <a href={contract.termsUrl} target="_blank" rel="noopener noreferrer">Terms &amp; Conditions ↗</a>}
        </div>

        {isSigned ? (
          <div className="pwc-done">
            <div className="ck">✓</div>
            <h2 style={{ margin: '0 0 8px' }}>Contract Signed</h2>
            <p style={{ color: '#4b5563', margin: 0 }}>
              Thank you. Signed on {fmtDate(contract.signedAt)}. Your preferred payment method: <b style={{ textTransform: 'capitalize' }}>{contract.paymentMethod}</b>. We will follow up with payment instructions.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSign}>
            <div className="pwc-pay">
              <span className="pwc-pay-lbl">Pay By</span>
              {PAY_OPTIONS.map((o) => (
                <label key={o.key} className={payMethod === o.key ? 'on' : ''}>
                  <input type="radio" name="pay" checked={payMethod === o.key} onChange={() => setPayMethod(o.key)} /> {o.label}
                </label>
              ))}
            </div>
            <div className="pwc-note">Online payment is not enabled yet. Selecting a method records your preference, and our team will send payment instructions after you sign.</div>

            {Object.keys(ADDR_TITLES).map((k) => (
              <AddressBlock key={k} k={k} addr={addr} same={same} setAddr={setAddr} setSame={setSame} />
            ))}

            {contract.termsText && (
              <details className="pwc-terms">
                <summary>Terms &amp; Conditions</summary>
                <div>{contract.termsText}</div>
              </details>
            )}
            <label className="pwc-check">
              <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
              <span>I have read and agree to this contract, the warranty and the Terms &amp; Conditions.</span>
            </label>

            <span className="pwc-lbl">Signature</span>
            <SignaturePad onChange={setSignature} />
            <div style={{ marginTop: 10 }}>
              <span className="pwc-lbl">Date</span>
              <input type="date" className="pwc-input" value={signDate} onChange={(e) => setSignDate(e.target.value)} />
            </div>

            <button type="submit" className="pwc-btn" disabled={submitting || !agree || !signature}>
              {submitting ? 'Submitting…' : `Sign Contract – ${money(t.contractTotal)}`}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

export default PublicWrapContract;