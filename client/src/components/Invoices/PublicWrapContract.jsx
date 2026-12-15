import React, { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { API_BASE_URL } from '../../config';

// Customer-facing page opened from the SMS/email link: /sales/crm/wrap-contract/:token
// Everything the agent entered in the CRM (wraps, sides + designs, vehicle, install details,
// terms) comes from GET /wrap-contracts/public/:token. Signing posts to .../sign.

// Shown to the customer for Zelle / Check. Leave a value empty to hide that line.
const PAY_INFO = {
  zelle: { to: '' },                                   // e.g. 'payments@globalcustoms.com'
  check: { payableTo: 'Global Customs', mailTo: '' },  // e.g. '123 Main St, Oakland, CA 94607'
};

const US_STATES = ['AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'DC', 'FL', 'GA', 'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME', 'MD', 'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH', 'NJ', 'NM', 'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'RI', 'SC', 'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI', 'WY'];
const SERVICE_LABEL = { print: 'Print only', wrap: 'Installation only', both: 'Print + installation' };
const EMPTY = { line1: '', line2: '', city: '', state: '', zip: '' };

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const money = (n) => `$${(Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const num = (n) => (Number(n) || 0).toLocaleString('en-US', { maximumFractionDigits: 1 });
const fmtDate = (d) => {
  if (!d) return '';
  const x = new Date(String(d).length <= 10 ? `${d}T00:00:00` : d);
  return isNaN(x) ? String(d) : x.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};
const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const parseAddress = (txt) => {
  const t = String(txt || '').trim();
  const m = t.match(/^(.+?),\s*([^,]+),\s*([A-Za-z]{2})\s+(\d{5}(?:-\d{4})?)$/);
  return m ? { line1: m[1], line2: '', city: m[2], state: m[3].toUpperCase(), zip: m[4] } : { ...EMPTY, line1: t };
};
const addrOk = (a) => a.line1.trim() && a.city.trim() && a.state && /^\d{5}(-\d{4})?$/.test(a.zip.trim());

// card helpers (validation only; the full number never leaves this page)
const digits = (s) => String(s || '').replace(/\D/g, '');
const luhn = (n) => {
  if (n.length < 13) return false;
  let sum = 0; let alt = false;
  for (let i = n.length - 1; i >= 0; i -= 1) {
    let d = Number(n[i]);
    if (alt) { d *= 2; if (d > 9) d -= 9; }
    sum += d; alt = !alt;
  }
  return sum % 10 === 0;
};
const brandOf = (n) => (/^4/.test(n) ? 'Visa' : /^(5[1-5]|2[2-7])/.test(n) ? 'Mastercard' : /^3[47]/.test(n) ? 'Amex' : /^6(011|5)/.test(n) ? 'Discover' : '');
const fmtCard = (n) => (brandOf(n) === 'Amex'
  ? [n.slice(0, 4), n.slice(4, 10), n.slice(10, 15)].filter(Boolean).join(' ')
  : n.replace(/(\d{4})(?=\d)/g, '$1 '));
const fmtExp = (v) => { const d = digits(v).slice(0, 4); return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d; };
const expOk = (v) => {
  const m = String(v).match(/^(\d{2})\/(\d{2})$/);
  if (!m) return false;
  const mm = Number(m[1]); const yy = Number(m[2]);
  const now = new Date();
  return mm >= 1 && mm <= 12 && (2000 + yy) * 12 + mm >= now.getFullYear() * 12 + now.getMonth() + 1;
};

const sidesOf = (b) => (b.sides?.length ? b.sides : [{ name: 'Side', w: b.width, h: b.height }]);

/* ───────────── small building blocks (module level so inputs never remount) ───────────── */

const Sec = ({ title, aside, children }) => (
  <section className="pw-card">
    <div className="pw-sec"><h3>{title}</h3>{aside}</div>
    {children}
  </section>
);

const Check = ({ checked, onChange, children }) => (
  <label className="pw-chk">
    <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    <span>{children}</span>
  </label>
);

const Addr = ({ v, set, bad, prefix }) => {
  const f = (k) => (e) => set({ ...v, [k]: e.target.value });
  const cls = (k) => (bad && !String(v[k]).trim() ? 'err' : '');
  return (
    <div className="pw-addr">
      <label className="pw-f l1"><span>Address</span><input className={cls('line1')} autoComplete={`${prefix} address-line1`} value={v.line1} onChange={f('line1')} /></label>
      <label className="pw-f l2"><span>Apt / Suite (optional)</span><input autoComplete={`${prefix} address-line2`} value={v.line2} onChange={f('line2')} /></label>
      <label className="pw-f c"><span>City</span><input className={cls('city')} autoComplete={`${prefix} address-level2`} value={v.city} onChange={f('city')} /></label>
      <label className="pw-f s"><span>State</span>
        <select className={cls('state')} autoComplete={`${prefix} address-level1`} value={v.state} onChange={f('state')}>
          <option value="">Select</option>
          {US_STATES.map((s) => <option key={s}>{s}</option>)}
        </select>
      </label>
      <label className="pw-f z"><span>ZIP code</span><input className={bad && !/^\d{5}(-\d{4})?$/.test(v.zip.trim()) ? 'err' : ''} inputMode="numeric" autoComplete={`${prefix} postal-code`} value={v.zip} onChange={f('zip')} /></label>
    </div>
  );
};

const SignaturePad = ({ value, onChange, bad }) => {
  const ref = useRef(null);
  const drawing = useRef(false);
  const pos = (e) => {
    const r = ref.current.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * ref.current.width, y: ((e.clientY - r.top) / r.height) * ref.current.height };
  };
  const start = (e) => {
    drawing.current = true;
    const c = ref.current.getContext('2d');
    const { x, y } = pos(e);
    c.lineWidth = 3.5; c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = '#0b2a7a';
    c.beginPath(); c.moveTo(x, y);
    ref.current.setPointerCapture(e.pointerId);
  };
  const move = (e) => {
    if (!drawing.current) return;
    const c = ref.current.getContext('2d');
    const { x, y } = pos(e);
    c.lineTo(x, y); c.stroke();
  };
  const end = () => {
    if (!drawing.current) return;
    drawing.current = false;
    onChange(ref.current.toDataURL('image/png'));
  };
  const clear = () => {
    ref.current.getContext('2d').clearRect(0, 0, ref.current.width, ref.current.height);
    onChange('');
  };
  return (
    <div className={`pw-sig${bad ? ' err' : ''}`}>
      <canvas ref={ref} width={900} height={260} onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerLeave={end} aria-label="Signature pad" />
      {!value && <span className="pw-sig-hint">Sign here with your finger or mouse</span>}
      {value && <button type="button" className="pw-link pw-sig-clear" onClick={clear}>Clear</button>}
    </div>
  );
};

const Thumb = ({ url, label, onView }) => (url ? (
  <button type="button" className="pw-thumb" onClick={() => onView(url)} aria-label={`View ${label}`}>
    <img src={url} alt={label} />
  </button>
) : <span className="pw-thumb ph" aria-hidden="true" />);

const BusCard = ({ b, i, onView }) => {
  const sides = sidesOf(b);
  const qty = Math.max(1, Number(b.qty) || 1);
  const hasPrint = b.service !== 'wrap';
  const hasInstall = b.service !== 'print';
  const vehicle = [b.vehicleDesc, b.plateOrVin && `Plate/VIN: ${b.plateOrVin}`].filter(Boolean).join(' · ');
  return (
    <div className="pw-bus">
      <div className="pw-bus-top">
        <div className="pw-bus-name">{b.label || `Vehicle wrap ${i + 1}`}</div>
        <div className="pw-bus-sub">{money(r2((b.wrapCost || 0) + (b.installCost || 0)))}</div>
      </div>
      <div className="pw-chips">
        <span className="pw-chip on">{SERVICE_LABEL[b.service] || SERVICE_LABEL.both}</span>
        {b.brand && <span className="pw-chip">{b.brand}</span>}
        {b.warranty && <span className="pw-chip">{b.warranty} warranty</span>}
        <span className="pw-chip">{qty} vehicle{qty === 1 ? '' : 's'}</span>
      </div>
      {vehicle && <div className="pw-veh">{vehicle}</div>}

      <div className="pw-sides">
        {sides.map((s, k) => (
          <div className="pw-side" key={s.id ?? k}>
            <Thumb url={s.imageUrl} label={`${s.name || 'Side'} design`} onView={onView} />
            <div className="pw-side-name">
              {s.name || `Side ${k + 1}`}
              <small>{s.w || 0} × {s.h || 0} ft · {num((Number(s.w) || 0) * (Number(s.h) || 0))} sq ft</small>
            </div>
            {s.imageUrl && <button type="button" className="pw-view" onClick={() => onView(s.imageUrl)}>View</button>}
          </div>
        ))}
        {b.graphicsUrl && (
          <div className="pw-side">
            <Thumb url={b.graphicsUrl} label="Full vehicle design" onView={onView} />
            <div className="pw-side-name">Full vehicle design<small>Overall layout</small></div>
            <button type="button" className="pw-view" onClick={() => onView(b.graphicsUrl)}>View</button>
          </div>
        )}
        <div className="pw-side-foot">
          <span>{num(b.sqftPerBus)} sq ft / vehicle</span>
          <span>{num(r2((b.sqftPerBus || 0) * qty))} sq ft total</span>
        </div>
      </div>

      <div className="pw-tiles">
        <div><span>Wrap</span><b>{hasPrint ? money(b.wrapCost) : '—'}</b></div>
        <div><span>Installation</span><b>{hasInstall ? money(b.installCost) : '—'}</b></div>
      </div>
    </div>
  );
};

/* ───────────── page ───────────── */

const PublicWrapContract = () => {
  const { token } = useParams();
  const [c, setC] = useState(null);
  const [error, setError] = useState('');
  const [zoom, setZoom] = useState(null);

  const [method, setMethod] = useState('card');
  const [card, setCard] = useState({ name: '', number: '', exp: '', cvc: '' });
  const [zelle, setZelle] = useState({ sender: '', confirmation: '' });
  const [check, setCheck] = useState({ name: '', number: '' });

  const [bill, setBill] = useState({ ...EMPTY });
  const [inst, setInst] = useState({ ...EMPTY });
  const [ship, setShip] = useState({ ...EMPTY });
  const [instSame, setInstSame] = useState(true);
  const [shipSame, setShipSame] = useState('billing'); // 'billing' | 'install' | ''

  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [acct, setAcct] = useState('new');
  const [notice, setNotice] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [signer, setSigner] = useState('');
  const [sig, setSig] = useState('');
  const [agree, setAgree] = useState(false);

  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [redirectUrl, setRedirectUrl] = useState(null);

  useEffect(() => {
    fetch(`${API_BASE_URL}/wrap-contracts/public/${token}`)
      .then((r) => r.json())
      .then((j) => {
        if (!j.success) throw new Error(j.message || 'Contract not found or no longer valid.');
        const k = j.contract;
        setC(k);
        setBill(parseAddress(k.billingAddress));
        if (k.installLocation) { setInst(parseAddress(k.installLocation)); setInstSame(false); }
        setEmail(k.customerEmail || '');
        setSigner(k.signerName || k.customerName || '');
      })
      .catch((e) => setError(e.message));
  }, [token]);

  useEffect(() => {
    if (!zoom) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setZoom(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [zoom]);

  if (error) return <div className="pw"><style>{CSS}</style><div className="pw-state err">{error}</div></div>;
  if (!c) return <div className="pw"><style>{CSS}</style><div className="pw-state">Loading contract…</div></div>;

  const t = c.totals || {};
  const buses = (t.buses && t.buses.length ? t.buses : (c.vehicles || []));
  const total = Number(t.contractTotal) || 0;
  const signed = c.status === 'signed';
  const needsInstall = c.needsInstall ?? buses.some((b) => b.service !== 'print');

  const effInst = instSame ? bill : inst;
  const effShip = shipSame === 'billing' ? bill : (shipSame === 'install' && needsInstall ? effInst : ship);

  // validation
  const cardNum = digits(card.number);
  const brand = brandOf(cardNum);
  const cardBad = {
    name: !card.name.trim(),
    number: !luhn(cardNum),
    exp: !expOk(card.exp),
    cvc: card.cvc.length !== (brand === 'Amex' ? 4 : 3),
  };
  const issues = [];
  if (method === 'card') {
    if (cardBad.name) issues.push('Name on card');
    if (cardBad.number) issues.push('Valid card number');
    if (cardBad.exp) issues.push('Valid expiry date');
    if (cardBad.cvc) issues.push('Security code');
  }
  if (method === 'zelle' && !zelle.sender.trim()) issues.push('Zelle email or phone');
  if (method === 'check' && !check.name.trim()) issues.push('Name on check');
  if (!addrOk(bill)) issues.push('Billing address');
  if (needsInstall && !addrOk(effInst)) issues.push('Install address');
  if (!addrOk(effShip)) issues.push('Shipping address');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) issues.push('Valid email');
  if (acct === 'new' && pw.length < 8) issues.push('Password (8+ characters)');
  if (!signer.trim()) issues.push('Your full name');
  if (!sig) issues.push('Signature');
  if (!agree) issues.push('Agreement checkbox');

  const submit = async () => {
    setTouched(true);
    if (issues.length) {
      setTimeout(() => document.getElementById('pw-issues')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 0);
      return;
    }
    setBusy(true);
    try {
      const clean = (a) => ({ line1: a.line1.trim(), line2: a.line2.trim(), city: a.city.trim(), state: a.state, zip: a.zip.trim() });
      // The full card number and CVC are never sent or stored. Only safe metadata goes to the server.
      // To actually charge cards, replace the card inputs with Stripe Elements and send the token instead.
      const paymentDetails = method === 'card'
        ? { cardholder: card.name.trim(), brand: brand || 'Card', last4: cardNum.slice(-4), exp: card.exp }
        : method === 'zelle'
          ? { zelleSender: zelle.sender.trim(), zelleConfirmation: zelle.confirmation.trim() }
          : { checkName: check.name.trim(), checkNumber: check.number.trim() };

      const res = await fetch(`${API_BASE_URL}/wrap-contracts/public/${token}/sign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          signedName: signer.trim(),
          signature: sig,
          signedDate: localToday(),
          paymentMethod: method,
          agree: true,
          addresses: { billing: clean(bill), shipping: clean(effShip), ...(needsInstall ? { install: clean(effInst) } : {}) },
          paymentDetails,
          account: { mode: acct, email: email.trim(), ...(acct === 'new' ? { password: pw } : {}) },
        }),
      });
      const j = await res.json();
      if (!res.ok || !j.success) {
        if (j.code === 'NO_ACCOUNT') setAcct('new');
        if (j.code === 'ACCOUNT_EXISTS') setAcct('existing');
        throw new Error(j.message || 'Could not sign the contract.');
      }
      setRedirectUrl(j.redirectUrl || null);
      setNotice(j.notice || '');
      setC((p) => ({ ...p, status: 'signed', signedName: signer.trim(), signedAt: new Date().toISOString(), signature: sig, paymentMethod: method }));
      window.scrollTo({ top: 0, behavior: 'smooth' });
      if (j.redirectUrl) setTimeout(() => { window.location.href = j.redirectUrl; }, 1500);
    } catch (e) {
      alert(`❌ ${e.message}`);
    } finally {
      setBusy(false);
    }
  };

  const bad = touched;

  return (
    <div className="pw">
      <style>{CSS}</style>
      <div className="pw-wrap">

        {/* HEADER */}
        <header className="pw-card pw-head">
          <div className="pw-brand">Global Customs<small>Wraps · Upholstery · Apparel</small></div>
          <div className="pw-title">Vehicle Wrap Contract</div>
        </header>

        {signed && (
          <div className="pw-done">
            <b>✅ Contract signed</b>
            <span>
              {c.signedName ? `Signed by ${c.signedName}` : 'Signed'}{c.signedAt ? ` on ${fmtDate(c.signedAt)}` : ''}
              {c.paymentMethod ? ` · Pay by ${c.paymentMethod}` : ''}
            </span>
            {redirectUrl && <span>Logging you in…</span>}
            {redirectUrl && <a className="pw-go" href={redirectUrl}>Go to my orders</a>}
            {notice && <span>{notice}</span>}
          </div>
        )}

        {/* PARTIES */}
        <section className="pw-card pw-meta">
          <div><span>Customer</span><b>{c.customerName || '—'}</b></div>
          <div><span>Attention</span><b>{c.attention || '—'}</b></div>
          <div><span>Date</span><b>{fmtDate(c.contractDate) || '—'}</b></div>
          {needsInstall && (c.installDate || c.installLocation) && (
            <div className="wide">
              <span>Installation</span>
              <b>{[c.installDate && fmtDate(c.installDate), c.installLocation].filter(Boolean).join(' · ')}</b>
            </div>
          )}
        </section>

        {/* WRAPS */}
        <Sec title={`Vehicle wrap${buses.length === 1 ? '' : 's'} (${buses.length})`}>
          {buses.map((b, i) => <BusCard key={b.cartId || i} b={b} i={i} onView={setZoom} />)}
        </Sec>

        {/* TOTALS */}
        <section className="pw-card pw-totals">
          <div className="pw-tiles three">
            <div><span>Wrap materials</span><b>{money(t.wrapMaterials)}</b></div>
            <div><span>Tax ({Number(t.taxRate) || 0}% on wrap)</span><b>{money(t.tax)}</b></div>
            <div><span>Installation</span><b>{money(t.installation)}</b></div>
          </div>
          <div className="pw-total"><span>Contract total</span><b>{money(total)}</b></div>
        </section>

        {/* WARRANTY / TERMS / NOTES */}
        {(c.warranty || c.specialInstructions || c.termsText || c.termsUrl) && (
          <section className="pw-card pw-terms">
            {c.warranty && <div className="pw-row"><b>Warranty</b><span>{c.warranty}</span></div>}
            {c.specialInstructions && <div className="pw-row"><b>Special instructions</b><span>{c.specialInstructions}</span></div>}
            {(c.termsText || c.termsUrl) && (
              <details>
                <summary>Terms &amp; Conditions</summary>
                {c.termsText && <div className="pw-terms-body">{c.termsText}</div>}
                {c.termsUrl && <a className="pw-link" href={c.termsUrl} target="_blank" rel="noreferrer">Open full terms</a>}
              </details>
            )}
          </section>
        )}

        {!signed && (
          <>
            {/* PAYMENT */}
            <Sec title="Payment method">
              <div className="pw-seg" role="radiogroup" aria-label="Payment method">
                {[['card', 'Card'], ['zelle', 'Zelle'], ['check', 'Check']].map(([k, l]) => (
                  <button type="button" role="radio" aria-checked={method === k} key={k} className={method === k ? 'on' : ''} onClick={() => setMethod(k)}>{l}</button>
                ))}
              </div>

              {method === 'card' && (
                <div className="pw-pay">
                  <label className="pw-f full"><span>Name on card</span>
                    <input className={bad && cardBad.name ? 'err' : ''} autoComplete="cc-name" value={card.name} onChange={(e) => setCard({ ...card, name: e.target.value })} />
                  </label>
                  <label className="pw-f full"><span>Card number{brand ? ` · ${brand}` : ''}</span>
                    <input className={bad && cardBad.number ? 'err' : ''} inputMode="numeric" autoComplete="cc-number" placeholder="1234 5678 9012 3456"
                      value={fmtCard(cardNum)} onChange={(e) => setCard({ ...card, number: digits(e.target.value).slice(0, brandOf(digits(e.target.value)) === 'Amex' ? 15 : 19) })} />
                  </label>
                  <label className="pw-f"><span>Expiry</span>
                    <input className={bad && cardBad.exp ? 'err' : ''} inputMode="numeric" autoComplete="cc-exp" placeholder="MM/YY" value={card.exp} onChange={(e) => setCard({ ...card, exp: fmtExp(e.target.value) })} />
                  </label>
                  <label className="pw-f"><span>Security code</span>
                    <input className={bad && cardBad.cvc ? 'err' : ''} inputMode="numeric" autoComplete="cc-csc" placeholder={brand === 'Amex' ? '4 digits' : '3 digits'} value={card.cvc} onChange={(e) => setCard({ ...card, cvc: digits(e.target.value).slice(0, 4) })} />
                  </label>
                </div>
              )}

              {method === 'zelle' && (
                <div className="pw-pay">
                  {PAY_INFO.zelle.to && <div className="pw-info full">Send {money(total)} with Zelle to <b>{PAY_INFO.zelle.to}</b></div>}
                  <label className="pw-f full"><span>Your Zelle email or phone</span>
                    <input className={bad && !zelle.sender.trim() ? 'err' : ''} value={zelle.sender} onChange={(e) => setZelle({ ...zelle, sender: e.target.value })} />
                  </label>
                  <label className="pw-f full"><span>Confirmation number (optional)</span>
                    <input value={zelle.confirmation} onChange={(e) => setZelle({ ...zelle, confirmation: e.target.value })} />
                  </label>
                </div>
              )}

              {method === 'check' && (
                <div className="pw-pay">
                  <div className="pw-info full">
                    Make the check payable to <b>{PAY_INFO.check.payableTo}</b>{PAY_INFO.check.mailTo ? <> and mail it to <b>{PAY_INFO.check.mailTo}</b></> : null}.
                  </div>
                  <label className="pw-f"><span>Name on check</span>
                    <input className={bad && !check.name.trim() ? 'err' : ''} value={check.name} onChange={(e) => setCheck({ ...check, name: e.target.value })} />
                  </label>
                  <label className="pw-f"><span>Check number (optional)</span>
                    <input inputMode="numeric" value={check.number} onChange={(e) => setCheck({ ...check, number: e.target.value })} />
                  </label>
                </div>
              )}
            </Sec>

            {/* ADDRESSES */}
            <Sec title="Billing address">
              <Addr v={bill} set={setBill} bad={bad} prefix="billing" />
            </Sec>

            {needsInstall && (
              <Sec title="Install address" aside={<Check checked={instSame} onChange={setInstSame}>Same as billing</Check>}>
                {instSame
                  ? <div className="pw-same">{[bill.line1, bill.city, [bill.state, bill.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ') || 'Uses your billing address'}</div>
                  : <Addr v={inst} set={setInst} bad={bad} prefix="section-install" />}
              </Sec>
            )}

            <Sec
              title="Shipping address"
              aside={(
                <div className="pw-checks">
                  <Check checked={shipSame === 'billing'} onChange={(v) => setShipSame(v ? 'billing' : '')}>Same as billing</Check>
                  {needsInstall && <Check checked={shipSame === 'install'} onChange={(v) => setShipSame(v ? 'install' : '')}>Same as install</Check>}
                </div>
              )}
            >
              {shipSame
                ? <div className="pw-same">{[effShip.line1, effShip.city, [effShip.state, effShip.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ') || 'Uses the address above'}</div>
                : <Addr v={ship} set={setShip} bad={bad} prefix="shipping" />}
            </Sec>

            {/* ACCOUNT */}
            <Sec title="Account info">
              <div className="pw-seg two" role="radiogroup" aria-label="Account type">
                {[['existing', 'Existing user'], ['new', 'New user']].map(([k, l]) => (
                  <button type="button" role="radio" aria-checked={acct === k} key={k} className={acct === k ? 'on' : ''} onClick={() => setAcct(k)}>{l}</button>
                ))}
              </div>
              <div className="pw-pay">
                <label className="pw-f full"><span>Email</span>
                  <input className={bad && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ? 'err' : ''} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
                </label>
                {acct === 'new' && (
                  <label className="pw-f full"><span>Create password</span>
                    <span className="pw-pwwrap">
                      <input className={bad && pw.length < 8 ? 'err' : ''} type={showPw ? 'text' : 'password'} autoComplete="new-password" placeholder="At least 8 characters" value={pw} onChange={(e) => setPw(e.target.value)} />
                      <button type="button" className="pw-link" onClick={() => setShowPw((s) => !s)}>{showPw ? 'Hide' : 'Show'}</button>
                    </span>
                  </label>
                )}
                <div className="pw-hint full">
                  {acct === 'existing'
                    ? 'Enter the email of your existing account. After signing, you will be taken straight to your orders.'
                    : 'We will create your account with this email and password, then take you to your orders.'}
                </div>
              </div>
            </Sec>

            {/* SIGN */}
            <Sec title="Sign">
              <Check checked={agree} onChange={setAgree}>I have read and agree to this contract{c.warranty ? ', the warranty' : ''} and the Terms &amp; Conditions.</Check>
              <div className="pw-signgrid">
                <label className="pw-f"><span>Full name</span>
                  <input className={bad && !signer.trim() ? 'err' : ''} autoComplete="name" value={signer} onChange={(e) => setSigner(e.target.value)} />
                </label>
                <div className="pw-f"><span>Date</span><div className="pw-date">{fmtDate(localToday())}</div></div>
              </div>
              <div className="pw-f"><span>Signature</span></div>
              <SignaturePad value={sig} onChange={setSig} bad={bad && !sig} />

              {touched && issues.length > 0 && (
                <div id="pw-issues" className="pw-issues" role="alert">Please complete: {issues.join(', ')}.</div>
              )}
              <button type="button" className="pw-submit" onClick={submit} disabled={busy}>
                {busy ? 'Signing…' : `Sign contract · ${money(total)}`}
              </button>
            </Sec>
          </>
        )}

        {signed && c.signature && (
          <Sec title="Signature">
            <img className="pw-sigimg" src={c.signature} alt="Customer signature" />
            <div className="pw-hint">{c.signedName} · {fmtDate(c.signedAt)}</div>
          </Sec>
        )}
      </div>

      {zoom && (
        <div className="pw-lb" role="dialog" aria-modal="true" onClick={() => setZoom(null)}>
          <img src={zoom} alt="Design preview" onClick={(e) => e.stopPropagation()} />
          <div className="pw-lb-bar" onClick={(e) => e.stopPropagation()}>
            <a href={zoom} target="_blank" rel="noreferrer">Open in new tab</a>
            <button type="button" onClick={() => setZoom(null)}>Close</button>
          </div>
        </div>
      )}
    </div>
  );
};

const CSS = `
.pw { --navy:#0b2a7a; --blue:#1d4ed8; --sky:#eaf1ff; --line:#dbe4f0; --ink:#0f172a; --mut:#64748b; min-height:100vh; padding:12px 12px 28px; background:#f1f5fb; color:var(--ink); font-family:Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif; -webkit-text-size-adjust:100%; }
.pw *, .pw *::before, .pw *::after { box-sizing:border-box; }
.pw button { font-family:inherit; cursor:pointer; }
.pw-wrap { max-width:760px; margin:0 auto; display:flex; flex-direction:column; gap:10px; }
.pw-state { max-width:760px; margin:40px auto; text-align:center; color:var(--mut); }
.pw-state.err { color:#b91c1c; }
.pw-card { background:#fff; border:1px solid var(--line); border-radius:12px; padding:12px 14px; }

.pw-head { display:flex; align-items:center; justify-content:space-between; gap:10px 14px; flex-wrap:wrap; }
.pw-brand { font-size:21px; font-weight:800; color:var(--blue); line-height:1; letter-spacing:-.01em; }
.pw-brand small { display:block; margin-top:5px; font-size:9.5px; font-weight:700; letter-spacing:.14em; text-transform:uppercase; color:var(--mut); }
.pw-title { background:var(--navy); color:#fff; border-radius:10px; padding:9px 14px; font-size:15px; font-weight:800; line-height:1.15; text-align:center; }

.pw-done { display:flex; flex-wrap:wrap; align-items:center; gap:4px 12px; padding:10px 14px; border-radius:12px; background:#dcfce7; border:1px solid #bbf7d0; color:#166534; font-size:13px; }
.pw-done b { font-size:14px; }
.pw-go { margin-left:auto; padding:7px 14px; border-radius:8px; background:#16a34a; color:#fff; font-weight:700; text-decoration:none; }

.pw-meta { display:grid; grid-template-columns:repeat(auto-fit,minmax(130px,1fr)); gap:8px 14px; }
.pw-meta .wide { grid-column:1 / -1; }
.pw-meta span { display:block; font-size:11px; font-weight:600; color:var(--mut); }
.pw-meta b { display:block; font-size:14px; font-weight:700; overflow-wrap:anywhere; }

.pw-sec { display:flex; align-items:center; justify-content:space-between; gap:8px 12px; flex-wrap:wrap; margin-bottom:10px; }
.pw-sec h3 { margin:0; font-size:14px; font-weight:800; color:var(--navy); }
.pw-checks { display:flex; flex-wrap:wrap; gap:4px 14px; }
.pw-chk { display:flex; align-items:flex-start; gap:7px; font-size:12.5px; color:#334155; cursor:pointer; line-height:1.35; }
.pw-chk input { width:16px; height:16px; margin:1px 0 0; accent-color:var(--blue); flex:none; }

.pw-bus { border:1px solid #cfe0fb; background:#f7faff; border-radius:10px; padding:10px; }
.pw-bus + .pw-bus { margin-top:8px; }
.pw-bus-top { display:flex; justify-content:space-between; align-items:baseline; gap:10px; }
.pw-bus-name { font-size:14px; font-weight:800; overflow-wrap:anywhere; }
.pw-bus-sub { font-size:14px; font-weight:800; color:var(--blue); white-space:nowrap; }
.pw-chips { display:flex; flex-wrap:wrap; gap:4px; margin-top:6px; }
.pw-chip { padding:4px 8px; border-radius:999px; background:#eef2f7; color:#475569; font-size:11px; font-weight:600; line-height:1; white-space:nowrap; }
.pw-chip.on { background:#dbeafe; color:#1e40af; }
.pw-veh { margin-top:6px; font-size:12px; color:#334155; overflow-wrap:anywhere; }
.pw-sides { margin-top:8px; border:1px solid #dbe5f5; border-radius:8px; background:#fff; overflow:hidden; }
.pw-side { display:flex; align-items:center; gap:10px; padding:7px 9px; }
.pw-side + .pw-side { border-top:1px solid #eef2f9; }
.pw-thumb { flex:none; width:48px; height:36px; padding:0; border:1px solid #d5deec; border-radius:6px; background:#f3f4f6; overflow:hidden; display:block; }
.pw-thumb img { display:block; width:100%; height:100%; object-fit:cover; }
.pw-thumb.ph { border-style:dashed; background:#fafbff; }
.pw-side-name { flex:1; min-width:0; font-size:13px; font-weight:700; overflow-wrap:anywhere; }
.pw-side-name small { display:block; margin-top:1px; font-size:11.5px; font-weight:500; color:var(--mut); }
.pw-view, .pw-link { padding:5px 10px; border:1px solid #bfdbfe; border-radius:6px; background:#eff6ff; color:#1d4ed8; font-size:11.5px; font-weight:700; line-height:1; white-space:nowrap; }
.pw-link { border:0; background:none; padding:0; text-decoration:underline; }
.pw-side-foot { display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap; padding:6px 9px; background:#f4f7fc; border-top:1px solid #e3eaf6; font-size:11.5px; font-weight:600; color:#475569; }

.pw-tiles { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:6px; margin-top:8px; }
.pw-tiles.three { grid-template-columns:repeat(3,minmax(0,1fr)); margin-top:0; }
.pw-tiles > div { min-width:0; padding:7px 9px; background:#fff; border:1px solid #dbe5f5; border-radius:8px; }
.pw-tiles span { display:block; font-size:11px; font-weight:600; color:var(--mut); }
.pw-tiles b { display:block; font-size:14px; font-weight:800; font-variant-numeric:tabular-nums; white-space:nowrap; }

.pw-total { display:flex; align-items:center; justify-content:space-between; gap:10px; margin-top:8px; padding:11px 14px; border-radius:10px; background:var(--navy); color:#fff; }
.pw-total span { font-size:15px; font-weight:700; }
.pw-total b { font-size:22px; font-weight:800; font-variant-numeric:tabular-nums; }

.pw-terms .pw-row { display:flex; gap:6px 10px; flex-wrap:wrap; font-size:13px; padding:2px 0; }
.pw-terms .pw-row b { color:var(--navy); }
.pw-terms details { margin-top:6px; font-size:13px; }
.pw-terms summary { cursor:pointer; font-weight:700; color:var(--blue); }
.pw-terms-body { margin:6px 0; max-height:220px; overflow:auto; white-space:pre-wrap; color:#334155; line-height:1.5; font-size:12.5px; }

.pw-seg { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); border:1px solid #cbd5e1; border-radius:10px; overflow:hidden; }
.pw-seg.two { grid-template-columns:repeat(2,minmax(0,1fr)); }
.pw-seg button { height:40px; border:0; background:#fff; font-size:14px; font-weight:700; color:#334155; }
.pw-seg button + button { border-left:1px solid #cbd5e1; }
.pw-seg button.on { background:var(--navy); color:#fff; }
.pw-pay { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px; margin-top:10px; }
.pw-pay .full { grid-column:1 / -1; }
.pw-info { padding:9px 11px; border-radius:8px; background:var(--sky); color:#1e3a8a; font-size:12.5px; line-height:1.4; }
.pw-hint { font-size:12px; color:var(--mut); line-height:1.4; }
.pw-same { padding:9px 11px; border-radius:8px; background:#f1f5f9; color:#475569; font-size:13px; overflow-wrap:anywhere; }

.pw-f { display:flex; flex-direction:column; gap:3px; min-width:0; margin:0; }
.pw-f > span { font-size:11.5px; font-weight:700; color:#334155; }
.pw input:not([type=checkbox]), .pw select { width:100%; min-width:0; height:40px; margin:0; padding:0 10px; border:1px solid #cbd5e1; border-radius:8px; background:#fff; color:var(--ink); font:inherit; font-size:16px; }
.pw input:focus, .pw select:focus { outline:none; border-color:var(--blue); box-shadow:0 0 0 3px rgba(29,78,216,.14); }
.pw input.err, .pw select.err { border-color:#ef4444; }

.pw-addr { display:grid; grid-template-columns:repeat(12,minmax(0,1fr)); gap:8px; }
.pw-addr .l1 { grid-column:span 12; } .pw-addr .l2 { grid-column:span 6; } .pw-addr .c { grid-column:span 6; }
.pw-addr .s { grid-column:span 6; } .pw-addr .z { grid-column:span 6; }

.pw-pwwrap { position:relative; display:block; }
.pw-pwwrap input { padding-right:56px; }
.pw-pwwrap .pw-link { position:absolute; right:12px; top:50%; transform:translateY(-50%); font-size:12px; }

.pw-signgrid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px; margin:10px 0 8px; }
.pw-date { display:flex; align-items:center; height:40px; padding:0 10px; border:1px solid #e2e8f0; border-radius:8px; background:#f1f5f9; font-size:14px; font-weight:600; }
.pw-sig { position:relative; margin-top:4px; background:#fff; border:1.5px dashed #93c5fd; border-radius:10px; }
.pw-sig.err { border-color:#ef4444; }
.pw-sig canvas { display:block; width:100%; height:110px; touch-action:none; }
.pw-sig-hint { position:absolute; inset:0; display:flex; align-items:center; justify-content:center; color:#94a3b8; font-size:13px; pointer-events:none; }
.pw-sig-clear { position:absolute; top:8px; right:10px; font-size:12px; }
.pw-sigimg { display:block; max-width:100%; height:90px; object-fit:contain; }

.pw-issues { margin-top:10px; padding:9px 11px; border-radius:8px; background:#fef2f2; border:1px solid #fecaca; color:#b91c1c; font-size:12.5px; line-height:1.4; }
.pw-submit { width:100%; margin-top:12px; padding:14px; border:0; border-radius:10px; background:linear-gradient(90deg,#15803d,#16a34a); color:#fff; font-size:16px; font-weight:800; }
.pw-submit:disabled { opacity:.55; cursor:not-allowed; }

.pw-lb { position:fixed; inset:0; z-index:1000; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:12px; padding:16px; background:rgba(15,23,42,.82); }
.pw-lb img { max-width:100%; max-height:78vh; object-fit:contain; border-radius:8px; background:#fff; }
.pw-lb-bar { display:flex; gap:10px; }
.pw-lb-bar a, .pw-lb-bar button { padding:8px 14px; border:0; border-radius:8px; background:#fff; color:#0f172a; font-size:13px; font-weight:700; text-decoration:none; }

@media (min-width:640px) {
  .pw { padding:20px 16px 40px; }
  .pw-card { padding:14px 18px; }
  .pw-brand { font-size:24px; }
  .pw-title { font-size:17px; padding:10px 18px; }
  .pw input:not([type=checkbox]), .pw select { font-size:14px; }
  .pw-addr .l1 { grid-column:span 8; } .pw-addr .l2 { grid-column:span 4; }
  .pw-addr .c { grid-column:span 5; } .pw-addr .s { grid-column:span 4; } .pw-addr .z { grid-column:span 3; }
  .pw-tiles b { font-size:15px; }
  .pw-total b { font-size:26px; }
  .pw-thumb { width:60px; height:44px; }
  .pw-submit { width:auto; min-width:320px; display:block; margin-left:auto; }
}
@media (max-width:359px) {
  .pw-tiles.three { grid-template-columns:1fr 1fr; }
  .pw-tiles.three > div:last-child { grid-column:1 / -1; }
  .pw-pay, .pw-signgrid { grid-template-columns:1fr; }
  .pw-total b { font-size:19px; }
}
`;

export default PublicWrapContract;