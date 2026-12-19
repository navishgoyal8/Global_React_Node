import React from 'react';
import { compressImage } from '../../utils/compressImage';
import { uploadLogo } from '../../utils/uploadLogo';

// TODO: replace these lists with your real vendor / brand data (API or DB).
const VEHICLE_TYPES = ['Bus', 'Van', 'Sprinter', 'Truck', 'Trailer', 'Limo', 'SUV', 'Sedan'];
const BRANDS = ['3M 2080', '3M IJ180', 'Avery Dennison SW900', 'Avery Dennison MPI 1105', 'ORAFOL 3551'];
const WARRANTIES = ['1 Year', '2 Years', '3 Years', '5 Years'];
const PRINT_VENDORS = ['Global Prints', 'Metro Graphics', 'Other'];
const INSTALL_VENDORS = ['Global Customs', 'Pro Wrap Installers', 'Other'];
const TAX_PCT = 9.5; // applied to the print/material cost only

// which charges each option includes
const SERVICES = {
  print: { label: 'Print Only', print: true, install: false },
  wrap: { label: 'Wrap Only', print: false, install: true },
  both: { label: 'Wrap + Install', print: true, install: true },
};

const n = (v) => parseFloat(v) || 0;
const r2 = (v) => Math.round(v * 100) / 100;
const money = (v) => `$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const svcOf = (w) => SERVICES[w.service] || SERVICES.both;
// older wraps saved a single w / h: show it as one side
const getSides = (w) => (w.sides?.length ? w.sides : [{ id: 1, name: 'Left Side', w: w.w || '', h: w.h || '', imageUrl: '' }]);

export const calcWrap = (w = {}) => {
  const svc = svcOf(w);
  const sqftEach = getSides(w).reduce((sum, s) => sum + n(s.w) * n(s.h), 0);
  const qty = Math.max(1, parseInt(w.qty, 10) || 1);
  const totalSqft = sqftEach * qty;
  const print = svc.print ? totalSqft * n(w.printRate) : 0;
  const install = svc.install ? totalSqft * n(w.installRate) : 0;
  const cost = print + install;
  const profit = w.marginMode === 'amount' ? n(w.profitAmt) : cost * (n(w.profitPct) / 100);
  const tax = print * (n(w.taxPct ?? TAX_PCT) / 100);
  return {
    sqftEach: r2(sqftEach), totalSqft: r2(totalSqft),
    print: r2(print), install: r2(install), cost: r2(cost),
    profit: r2(profit), tax: r2(tax), total: r2(cost + profit + tax),
  };
};

const DEFAULT_WRAP = {
  service: 'both', vehicle: 'Bus', label: '', qty: 1,
  sides: [{ id: 1, name: 'Left Side', w: '', h: '', imageUrl: '' }],
  brand: BRANDS[0], warranty: '2 Years',
  printVendor: PRINT_VENDORS[0], printRate: '',
  installVendor: INSTALL_VENDORS[0], installRate: '',
  marginMode: 'percent', profitPct: '35', profitAmt: '',
  taxPct: TAX_PCT, imageUrl: '',
};

// the item thumbnail = full-vehicle design if set, otherwise the first side design
const coverImage = (wrap) => wrap.imageUrl || getSides(wrap).find((s) => s.imageUrl)?.imageUrl || null;

const buildItem = (wrap, id) => ({
  id,
  itemId: id,
  type: 'B',
  name: `${wrap.vehicle} Wrap${wrap.label ? ` – ${wrap.label}` : ''}${wrap.service && wrap.service !== 'both' ? ` (${svcOf(wrap).label})` : ''}`,
  price: calcWrap(wrap).total, // whole line (all vehicles, profit and tax included)
  quantity: 1,
  img: coverImage(wrap),
  wrap,
});

const Trash = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v5M14 11v5" />
  </svg>
);

const Field = ({ label, className = '', children }) => (
  <label className={`vw-f ${className}`}><span>{label}</span>{children}</label>
);

const Options = ({ list }) => list.map((o) => <option key={o}>{o}</option>);

const VehicleWrapPicker = ({ cartItems, onChange, locked, lockReason }) => {
  const [open, setOpen] = React.useState(true);
  const [uploading, setUploading] = React.useState(null); // `${itemId}:${sideId}` | `${itemId}:full`
  const [status, setStatus] = React.useState('');
  const wraps = cartItems.filter((i) => i.type === 'B');

  // always read the latest cart after an async upload finishes
  const cartRef = React.useRef(cartItems);
  cartRef.current = cartItems;

  const addWrap = () => {
    if (locked) return;
    onChange([...cartItems, buildItem({ ...DEFAULT_WRAP }, `wrap-${Date.now()}`)]);
  };
  const removeWrap = (id) => onChange(cartItems.filter((i) => i.id !== id));
  const update = (id, patch) => onChange(cartRef.current.map((i) => (i.id === id ? buildItem({ ...i.wrap, ...patch }, i.id) : i)));


  // sideId = null -> full-vehicle design, otherwise the design for that side
  const pickImage = async (itemId, sideId, file) => {
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) { alert('❌ Image must be under 25MB.'); return; }
    const key = `${itemId}:${sideId ?? 'full'}`;
    setUploading(key);
    setStatus('Preparing…');
    try {
      const small = await compressImage(file);   // shrinks big images in the browser first
      if (small.size > 8 * 1024 * 1024) throw new Error('Image is still over 8MB. Please use a smaller file.');
      setStatus('Uploading… 0%');
      const url = await uploadLogo(small, (p) => setStatus(`Uploading… ${p}%`), 'wrap');
      if (sideId == null) {
        update(itemId, { imageUrl: url });
      } else {
        const item = cartRef.current.find((i) => i.id === itemId);
        if (!item) return;
        update(itemId, { sides: getSides(item.wrap).map((s) => (s.id === sideId ? { ...s, imageUrl: url } : s)) });
      }
    } catch (e) {
      alert(`❌ ${e.message}`);
    } finally {
      setUploading(null);
      setStatus('');
    }
  };

  return (
    <div className="crm-panel vw">
      <style>{CSS}</style>
      <div className="panel-header" onClick={() => setOpen((o) => !o)}>
        <h3>🚌 Vehicle Wrap <span className="vw-muted">(Bus / Fleet)</span></h3>
        <span className="collapse-icon" style={{ transform: open ? 'rotate(0deg)' : 'rotate(180deg)' }}>^</span>
      </div>

      <div className="panel-body" style={{ display: open ? 'block' : 'none' }}>
        {locked && <div className="vw-lock">⚠ {lockReason}</div>}

        {wraps.map((item, idx) => {
          const w = item.wrap || DEFAULT_WRAP;
          const t = calcWrap(w);
          const svc = svcOf(w);
          const sides = getSides(w);
          const set = (key) => (e) => update(item.id, { [key]: e.target.value });
          const setSides = (next) => update(item.id, { sides: next });
          const editSide = (id, patch) => setSides(sides.map((s) => (s.id === id ? { ...s, ...patch } : s)));
          const amount = w.marginMode === 'amount';

          return (
            <div className="vw-card" key={item.id}>
              <div className="vw-row">
                <strong className="vw-title">Wrap #{idx + 1}</strong>
                <button type="button" className="vw-btn red" onClick={() => removeWrap(item.id)}><Trash /> Remove</button>
              </div>

              <div className="vw-service" role="radiogroup" aria-label="Service type">
                {Object.entries(SERVICES).map(([key, s]) => (
                  <label key={key} className={(w.service || 'both') === key ? 'on' : ''}>
                    <input type="radio" name={`svc-${item.id}`} checked={(w.service || 'both') === key} onChange={() => update(item.id, { service: key })} />
                    {s.label}
                  </label>
                ))}
              </div>

              <div className="vw-grid">
                <Field label="Vehicle" className="s3">
                  <select value={w.vehicle} onChange={set('vehicle')}><Options list={VEHICLE_TYPES} /></select>
                </Field>
                <Field label="Qty" className="s3">
                  <input type="number" min="1" inputMode="numeric" value={w.qty} onChange={set('qty')} />
                </Field>
                <Field label="# / Name" className="s6">
                  <input placeholder="Bus 1" value={w.label} onChange={set('label')} />
                </Field>
              </div>

              <div className="vw-sides">
                <div className="vw-row">
                  <strong>Sides</strong>
                  <button type="button" className="vw-add" onClick={() => setSides([...sides, { id: Date.now(), name: '', w: '', h: '', imageUrl: '' }])}>+ Add Side</button>
                </div>
                <div className="vw-side vw-side-head"><span>Side Name</span><span>Width (ft)</span><span>Height (ft)</span></div>
                {sides.map((s) => {
                  const busy = uploading === `${item.id}:${s.id}`;
                  return (
                    <div className="vw-sideblock" key={s.id}>
                      <div className="vw-side">
                        <input aria-label="Side name" placeholder="Side name" value={s.name} onChange={(e) => editSide(s.id, { name: e.target.value })} />
                        <input className="c" aria-label="Width in feet" type="number" min="0" step="0.1" inputMode="decimal" value={s.w} onChange={(e) => editSide(s.id, { w: e.target.value })} />
                        <input className="c" aria-label="Height in feet" type="number" min="0" step="0.1" inputMode="decimal" value={s.h} onChange={(e) => editSide(s.id, { h: e.target.value })} />
                        <button type="button" className="vw-btn red icon" aria-label="Remove side" disabled={sides.length === 1} onClick={() => setSides(sides.filter((x) => x.id !== s.id))}><Trash /></button>
                      </div>
                      <div className="vw-sdesign">
                        {s.imageUrl ? (
                          <a href={s.imageUrl} target="_blank" rel="noreferrer" className="vw-thumb" title="Open full size">
                            <img src={s.imageUrl} alt={`${s.name || 'Side'} design`} />
                          </a>
                        ) : (
                          <span className="vw-muted">{busy ? status : `No design for ${s.name || 'this side'}`}</span>
                        )}
                        {s.imageUrl && (
                          <a className="vw-btn blue" href={s.imageUrl} target="_blank" rel="noreferrer">👁 View</a>
                        )}
                        <label className={`vw-btn blue push${busy ? ' is-busy' : ''}`}>
                          {busy ? status : s.imageUrl ? 'Change design' : 'Upload design'}
                          <input
                            type="file"
                            accept="image/*"
                            hidden
                            disabled={uploading !== null}
                            onChange={(e) => { pickImage(item.id, s.id, e.target.files[0]); e.target.value = ''; }}
                          />
                        </label>
                        {s.imageUrl && (
                          <button type="button" className="vw-btn red" onClick={() => editSide(s.id, { imageUrl: '' })}><Trash /> Remove</button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="vw-grid">
                <div className="vw-f s3"><span>Sq Ft/Vehicle</span><output>{t.sqftEach.toFixed(1)}</output></div>
                <div className="vw-f s3"><span>Total Sq Ft</span><output>{t.totalSqft.toFixed(1)}</output></div>
                <Field label="Wrap Brand & Model" className="s6 half">
                  <select value={w.brand} onChange={set('brand')}><Options list={BRANDS} /></select>
                </Field>
                <Field label="Warranty" className="s6 half">
                  <select value={w.warranty} onChange={set('warranty')}><Options list={WARRANTIES} /></select>
                </Field>
                {(
                  <>
                    <Field label="Print Vendor" className={`s3${svc.print ? '' : ' off'}`}>
                      <select disabled={!svc.print} value={w.printVendor} onChange={set('printVendor')}><Options list={PRINT_VENDORS} /></select>
                    </Field>
                    <Field label="Print $/Sq Ft" className={`s3${svc.print ? '' : ' off'}`}>
                      <input type="number" min="0" step="0.01" inputMode="decimal" placeholder="3.50" disabled={!svc.print} value={w.printRate} onChange={set('printRate')} />
                    </Field>
                  </>
                )}
                {(
                  <>
                    <Field label="Install Vendor" className={`s3${svc.install ? '' : ' off'}`}>
                      <select disabled={!svc.install} value={w.installVendor} onChange={set('installVendor')}><Options list={INSTALL_VENDORS} /></select>
                    </Field>
                    <Field label="Install $/Sq Ft" className={`s3${svc.install ? '' : ' off'}`}>
                      <input type="number" min="0" step="0.01" inputMode="decimal" placeholder="6.00" disabled={!svc.install} value={w.installRate} onChange={set('installRate')} />
                    </Field>
                  </>
                )}
              </div>

              <div className="vw-profit">
                <div className="vw-f">
                  <span>Cost &amp; Profit</span>
                  <div className="vw-seg">
                    {[['percent', 'Profit %'], ['amount', 'Profit $']].map(([mode, label]) => (
                      <button type="button" key={mode} className={w.marginMode === mode ? 'on' : ''} onClick={() => update(item.id, { marginMode: mode })}>{label}</button>
                    ))}
                  </div>
                </div>
                <Field label={amount ? 'Profit $' : 'Profit %'} className="vw-pin">
                  <input type="number" min="0" step="0.01" inputMode="decimal" value={amount ? w.profitAmt : w.profitPct} onChange={set(amount ? 'profitAmt' : 'profitPct')} />
                </Field>
                <div className="vw-earn"><span>You earn</span><b>{money(t.profit)}</b></div>
              </div>

              <div className="vw-sum">
                {svc.print && <div><span>Print</span><b>{money(t.print)}</b></div>}
                {svc.install && <div><span>Install</span><b>{money(t.install)}</b></div>}
                <div><span>Tax ({w.taxPct ?? TAX_PCT}%)</span><b>{money(t.tax)}</b></div>
                <div className="total"><span>Total</span><b>{money(t.total)}</b></div>
              </div>

              {/* optional overall mock-up (also keeps older saved wraps working) */}
              <div className="vw-img">
                {w.imageUrl ? <img src={w.imageUrl} alt="Full vehicle design" /> : <span className="vw-muted">No full-vehicle design (optional)</span>}
                {w.imageUrl && (
                  <a className="vw-btn blue" href={w.imageUrl} target="_blank" rel="noreferrer">👁 View</a>
                )}
                <label className={`vw-btn blue push${uploading === `${item.id}:full` ? ' is-busy' : ''}`}>
                  {uploading === `${item.id}:full` ? status : w.imageUrl ? 'Change full design' : 'Upload full design'}
                  <input type="file" accept="image/*" hidden disabled={uploading !== null} onChange={(e) => { pickImage(item.id, null, e.target.files[0]); e.target.value = ''; }} />
                </label>
                {w.imageUrl && <button type="button" className="vw-btn red" onClick={() => update(item.id, { imageUrl: '' })}><Trash /> Remove</button>}
              </div>
            </div>
          );
        })}

        <button type="button" className="vw-more" onClick={addWrap} disabled={locked}>
          + {wraps.length ? 'Add Another Vehicle Wrap' : 'Add Vehicle Wrap'}
        </button>
      </div>
    </div>
  );
};

const CSS = `
.vw { container-type: inline-size; }
.vw *, .vw *::before, .vw *::after { box-sizing: border-box; }
.vw button { font-family: inherit; cursor: pointer; }
.vw button:disabled { opacity: .45; cursor: not-allowed; }
.vw .panel-body { padding: 10px; }
.vw-muted { color: #6b7280; font-weight: 500; font-size: 13px; }
.vw-lock { font-size: 12px; font-weight: 600; color: #dc2626; background: #fef2f2; border: 1px solid #fecaca; border-radius: 8px; padding: 8px 10px; margin-bottom: 10px; }
.vw-card { border: 1px solid #e3e6ee; border-radius: 12px; padding: 10px; margin-bottom: 10px; background: #fff; }
.vw-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 8px; font-size: 14px; color: #0f172a; }
.vw-title { font-size: 15px; font-weight: 800; }
.vw-btn { display: inline-flex; align-items: center; justify-content: center; gap: 5px; height: 30px; padding: 0 12px; border-radius: 8px; border: 1px solid; font-size: 12.5px; font-weight: 700; cursor: pointer; }
.vw-btn.red { background: #fef2f2; border-color: #fecaca; color: #dc2626; }
.vw-btn.blue { background: #eff6ff; border-color: #bfdbfe; color: #1d4ed8; }
.vw-btn.is-busy { opacity: .6; pointer-events: none; min-width: 112px; }
.vw a.vw-btn { text-decoration: none; }
.vw input:not([type=radio]):not([type=file]):disabled, .vw select:disabled { background: #f3f4f6; color: #9ca3af; border-color: #e5e7eb; cursor: not-allowed; }
.vw-f.off > span { color: #9ca3af; }
.vw-btn.icon { width: 34px; height: 34px; padding: 0; }
.vw-service { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); border: 1px solid #d8dce6; border-radius: 12px; overflow: hidden; margin-bottom: 10px; }
.vw-service label { display: flex; align-items: center; justify-content: center; gap: 5px; min-height: 36px; padding: 4px; margin: 0; font-size: 12.5px; font-weight: 700; color: #374151; text-align: center; cursor: pointer; }
.vw-service label + label { border-left: 1px solid #d8dce6; }
.vw-service label.on { background: #eef2ff; color: #0a3fe0; }
.vw-service input { flex: none; margin: 0; accent-color: #0a3fe0; }
.vw-grid { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 8px; margin-bottom: 8px; }
.vw-grid .s3 { grid-column: span 3; }
.vw-grid .s6 { grid-column: span 6; }
.vw-f { display: flex; flex-direction: column; gap: 3px; min-width: 0; margin: 0; }
.vw-f > span, .vw-side-head span { font-size: 11.5px; font-weight: 700; color: #374151; }
.vw input:not([type=radio]):not([type=file]), .vw select, .vw output { width: 100%; min-width: 0; height: 36px; margin: 0; padding: 0 10px; border: 1px solid #cfd4df; border-radius: 9px; background: #fff; color: #0f172a; font-family: inherit; font-size: 16px; outline: none; }
.vw input:focus, .vw select:focus { border-color: #0a3fe0 !important; box-shadow: 0 0 0 2px rgba(10,63,224,.12); }
.vw input.c { text-align: center; padding: 0 4px; }
.vw output { display: flex; align-items: center; justify-content: center; background: #eff4ff; color: #0a3fe0; font-weight: 800; }
.vw-sides { border: 1px solid #e3e6ee; border-radius: 12px; padding: 8px; margin-bottom: 8px; background: #fafbff; }
.vw-add { height: 28px; padding: 0 12px; border: 1px solid #5b3df5; border-radius: 999px; background: #fff; color: #3b1fd8; font-size: 12px; font-weight: 700; }
.vw-side { display: grid; grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr) minmax(0, 1fr) 34px; gap: 6px; align-items: center; margin-top: 5px; }
.vw-side-head { margin-top: 0; }

/* per-side design */
.vw-sideblock { margin-top: 8px; padding-top: 2px; border-top: 1px dashed #dfe3ee; }
.vw-sideblock:first-of-type { border-top: 0; }
.vw-sdesign { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 6px; }
.vw-thumb { display: block; line-height: 0; border-radius: 8px; overflow: hidden; border: 1px solid #dfe3ee; background: #f3f4f6; }
.vw-thumb img { display: block; height: 56px; max-width: 160px; object-fit: contain; }
.vw-sdesign .push { margin-left: auto; }

.vw-profit { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 10px; border-top: 1px solid #e8eaf0; padding-top: 8px; }
.vw-seg { display: flex; height: 36px; border: 1px solid #cfd4df; border-radius: 999px; overflow: hidden; }
.vw-seg button { border: 0; background: #fff; padding: 0 14px; font-size: 12.5px; font-weight: 700; color: #0f172a; }
.vw-seg button.on { background: #0a3fe0; color: #fff; }
.vw-pin { width: 90px; }
.vw-earn { margin-left: auto; text-align: right; }
.vw-earn span { display: block; font-size: 11.5px; color: #6b7280; }
.vw-earn b { font-size: 16px; color: #0a3fe0; }
.vw-sum { display: flex; flex-wrap: wrap; gap: 6px 14px; align-items: center; margin-top: 10px; padding: 8px 10px; background: #f6f7fb; border-radius: 10px; }
.vw-sum span { display: block; font-size: 11px; color: #6b7280; }
.vw-sum b { font-size: 13.5px; color: #0f172a; }
.vw-sum .total { margin-left: auto; text-align: right; }
.vw-sum .total b { font-size: 18px; color: #0a3fe0; }
.vw-img { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 8px; }
.vw-img img { height: 48px; max-width: 45%; object-fit: contain; border-radius: 6px; background: #f3f4f6; }
.vw-img .push { margin: 0 0 0 auto; }
.vw-more { width: 100%; height: 38px; border: 1.5px solid #0a3fe0; border-radius: 9px; background: #fff; color: #0a3fe0; font-weight: 700; }

/* wider panel (tablet / desktop) */
@container (min-width: 600px) {
  .vw-grid { grid-template-columns: repeat(12, minmax(0, 1fr)); }
  .vw-grid .half { grid-column: span 3; }
  .vw input:not([type=radio]):not([type=file]), .vw select { font-size: 14px; }
}
/* very narrow phones */
@container (max-width: 340px) {
  .vw-service label { flex-direction: column; gap: 2px; font-size: 11px; }
  .vw-side { grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr) minmax(0, 1fr) 34px; gap: 4px; }
}
`;

export default VehicleWrapPicker;