import React, { useState } from 'react';
import WrapDesigner from './WrapDesigner';
import './WrapDetail.css';

// Edit prices and vehicle lists here
const MIN_AREA = 200;
const GRAPHICS = [
  { id: 'wrap', title: 'Vehicle Wrap', sub: 'Printed + Installed', rate: 16 },
  { id: 'combo', title: 'Wrap + Decals', sub: 'Save by Combining', rate: 16, badge: 'Save $' },
  { id: 'decal', title: 'Decals & Lettering', sub: 'Logos, Text & Graphics', rate: 11 },
];
const DESIGN_TIERS = [[20, '10–20 ft', 400], [30, '21–30 ft', 750], [40, '31–40 ft', 1000], [50, '41–50 ft', 1250]];
const VEHICLES = {
  Vans: ['Mercedes Sprinter', 'Ford Transit', 'Ram ProMaster'],
  'Cut-Away': ['Ford E-450', 'Ford F-550', 'Chevy 4500'],
  'Charter Bus': ['MCI J4500', 'Prevost H3-45', 'Van Hool CX45'],
  'Box Truck': ['Isuzu NPR', 'Freightliner M2', 'Hino 195'],
  'Semi Trailer': ['48 ft Dry Van', '53 ft Dry Van'],
};
const SIDES = ['Left Side', 'Right Side', 'Rear', 'Front', 'Hood', 'Roof'];
const range = (max) => Array.from({ length: max * 2 }, (_, i) => (i + 1) / 2);
const usd = (n) => '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2 });
const row = (id, side, type, w, h) => ({ id, side, type, w, h });

const Select = ({ label, value, onChange, options, placeholder }) => (
  <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
    {placeholder && <option value="">{placeholder}</option>}
    {options.map((o) => <option key={o} value={o}>{o}</option>)}
  </select>
);

const WrapDetail = ({ product, onAdd, onBuyNow, onBack }) => {
  const images = [...new Set(product.gallery?.length ? product.gallery : [product.image])];
  const [img, setImg] = useState(0);
  const [type, setType] = useState('Passenger Vehicles');
  const [sub, setSub] = useState('');
  const [model, setModel] = useState('');
  const [graphic, setGraphic] = useState('combo');
  const [design, setDesign] = useState('own');
  const [rows, setRows] = useState([
    row(1, 'Left Side', 'Wrap', 20, 8), row(2, 'Right Side', 'Wrap', 20, 8), row(3, 'Rear', 'Decal', 8, 5),
  ]);
  const [error, setError] = useState('');
  const [studio, setStudio] = useState(null); // side being designed
  const [designs, setDesigns] = useState({});

  const rate = GRAPHICS.find((g) => g.id === graphic).rate;
  const area = rows.reduce((t, r) => t + r.w * r.h, 0);
  const billable = Math.max(area, MIN_AREA);
  const sideRows = rows.filter((r) => r.side.includes('Side'));
  const length = Math.max(0, ...(sideRows.length ? sideRows : rows).map((r) => r.w));
  const tier = DESIGN_TIERS.find((t) => length <= t[0]) || DESIGN_TIERS[3];
  const designFee = design === 'us' ? tier[2] : 0;
  const total = billable * rate + designFee;

  const patch = (id, p) => setRows((all) => all.map((r) => (r.id === id ? { ...r, ...p } : r)));
  const move = (d) => setImg((i) => (i + d + images.length) % images.length);
  const submit = (action) => {
    if (!sub || !model) return setError('Choose a vehicle sub-type and model first.');
    if (!rows.length) return setError('Add at least one side or area.');
    setError('');
    action({
      vehicleType: type, subType: sub, model, graphic: GRAPHICS.find((g) => g.id === graphic).title,
      design: design === 'us' ? 'Designed by us' : 'Own design', area, total,
      sides: rows.map(({ side, type: t, w, h }) => ({ side, type: t, w, h, designItems: designs[side]?.length || 0 })),
    });
  };

  return (
    <div className="wd">
      <button type="button" className="wd-back" onClick={onBack}>‹ Back to wraps</button>

      <header className="wd-hero" style={{ backgroundImage: `url("${images[0]}")` }}>
        <div>
          <h1>Business Vehicle Wraps &amp; Decals</h1>
          <p>Custom wraps, decals and lettering for commercial fleets</p>
          <ul><li>💎 Premium materials</li><li>🛡️ Long-lasting</li><li>🔧 Expert installation</li></ul>
        </div>
      </header>

      <div className="wd-grid">
        <aside className="wd-side">
          <div className="wd-photo">
            <img src={images[img]} alt={product.name} />
            {images.length > 1 && <>
              <button type="button" onClick={() => move(-1)} aria-label="Previous photo">‹</button>
              <button type="button" onClick={() => move(1)} aria-label="Next photo">›</button>
            </>}
          </div>
          {images.length > 1 && (
            <div className="wd-thumbs">
              {images.map((s, i) => (
                <button type="button" key={s} className={i === img ? 'on' : ''} onClick={() => setImg(i)} aria-label={`Photo ${i + 1}`}>
                  <img src={s} alt="" />
                </button>
              ))}
            </div>
          )}
          {product.videoUrl && (
            <a className="wd-video" href={product.videoUrl} target="_blank" rel="noreferrer">▶ Watch installation video</a>
          )}
          <div className="wd-card">
            <h3>Why choose us</h3>
            <ul className="wd-checks">
              {['Full & partial wraps', 'Custom design & branding', 'Premium 3M / Avery vinyl', 'UV, weather & fade resistant', 'Professional installation']
                .map((t) => <li key={t}>{t}</li>)}
            </ul>
          </div>
          <div className="wd-card">
            <h3>Ideal for</h3>
            <p>Service vans, box trucks, fleets, buses, trailers and company vehicles</p>
          </div>
        </aside>

        <section className="wd-quote">
          <h2>Build your wrap quote</h2>
          <label className="wd-field">🚚 Vehicle type
            <Select label="Vehicle type" value={type} onChange={setType} options={['Passenger Vehicles', 'Commercial Vehicles']} />
          </label>
          <label className="wd-field">🚐 Vehicle sub-type
            <Select label="Vehicle sub-type" value={sub} onChange={(v) => { setSub(v); setModel(''); }} options={Object.keys(VEHICLES)} placeholder="Select vehicle sub-type" />
          </label>
          <label className="wd-field">🚙 Vehicle model
            <Select label="Vehicle model" value={model} onChange={setModel} options={VEHICLES[sub] || []} placeholder="Select vehicle model" />
          </label>

          <h4>Graphics type <small>(select one)</small></h4>
          <div className="wd-options three">
            {GRAPHICS.map((g) => (
              <label key={g.id} className={`wd-opt${graphic === g.id ? ' on' : ''}`}>
                <input type="radio" name="graphic" checked={graphic === g.id} onChange={() => setGraphic(g.id)} />
                {g.badge && <em>{g.badge}</em>}
                <b>{g.title}</b><span>{g.sub}</span><strong>${g.rate} / sq ft</strong>
              </label>
            ))}
          </div>
          <p className="wd-note"><b>Minimum order: {MIN_AREA} sq ft</b> · Wrap / Wrap + Decals $16 · Decals $11</p>

          <h4>Design <small>(select one)</small></h4>
          <div className="wd-options two">
            <label className={`wd-opt${design === 'own' ? ' on' : ''}`}>
              <input type="radio" name="design" checked={design === 'own'} onChange={() => setDesign('own')} />
              <b>☁️ Your own design</b><span>Upload your design files</span>
            </label>
            <label className={`wd-opt${design === 'us' ? ' on' : ''}`}>
              <input type="radio" name="design" checked={design === 'us'} onChange={() => setDesign('us')} />
              <b>✏️ Have us design your wrap</b><span>Professional design, branding &amp; mockup</span>
              <div className="wd-tiers">{DESIGN_TIERS.map(([, l, p]) => <span key={l}>{l}<strong>${p.toLocaleString('en-US')}</strong></span>)}</div>
              <span>Based on bus / van length</span>
            </label>
          </div>

          <button type="button" className="wd-add" onClick={() => setStudio('Left Side')}>Upload or create your design</button>

          <div className="wd-title"><h4>Vehicle sides &amp; dimensions</h4><span>Total area: <b>{area} sq ft</b></span></div>
          <div className="wd-row wd-head"><span>Side / area</span><span>Type</span><span>Width (ft)</span><span>Height (ft)</span><span>Sq ft</span><span>Design</span></div>
          {rows.map((r) => (
            <div className="wd-row" key={r.id}>
              <Select label="Side" value={r.side} onChange={(v) => patch(r.id, { side: v })} options={SIDES} />
              <Select label="Type" value={r.type} onChange={(v) => patch(r.id, { type: v })} options={['Wrap', 'Decal']} />
              <Select label="Width in feet" value={r.w} onChange={(v) => patch(r.id, { w: +v })} options={range(50)} />
              <Select label="Height in feet" value={r.h} onChange={(v) => patch(r.id, { h: +v })} options={range(14)} />
              <b>{(r.w * r.h).toFixed(1)}</b>
              <div className="wd-files">
                <button type="button" disabled={!designs[r.side]?.length} onClick={() => setStudio(r.side)}>View</button>
                <button type="button" onClick={() => setStudio(r.side)}>Upload</button>
                <button type="button" aria-label={`Remove ${r.side}`} onClick={() => setRows(rows.filter((x) => x.id !== r.id))}>🗑</button>
              </div>
            </div>
          ))}
          <button type="button" className="wd-add" onClick={() => setRows([...rows, row(Date.now(), 'Front', 'Wrap', 6, 4)])}>+ Add side / area</button>

          <p className="wd-note">🗑 <b>Old wrap removal</b> (custom quote)</p>

          <div className="wd-card wd-price" aria-live="polite">
            <h3>Estimated price</h3>
            <p><span>Total square footage</span><span>{area} sq ft</span></p>
            {area < MIN_AREA && <p><span>Billed at minimum</span><span>{MIN_AREA} sq ft</span></p>}
            <p><span>Rate</span><span>{usd(rate)} / sq ft</span></p>
            {designFee > 0 && <p><span>Design fee ({tier[1]})</span><span>{usd(designFee)}</span></p>}
            <p className="total"><span>Estimated total</span><span>{usd(total)}</span></p>
          </div>
        </section>
      </div>

      {studio && (
        <WrapDesigner
          storageKey={`wrap_design_${product.id}`}
          vehicle={model} rows={rows} initialSide={studio}
          initial={designs} onChange={setDesigns}
          total={total} rate={rate}
          blocker={!sub || !model ? 'Go back to the quote and choose a vehicle sub-type and model.' : !rows.length ? 'Add at least one side or area.' : ''}
          onAdd={() => submit(onAdd)}
          onClose={() => setStudio(null)}
        />
      )}

      <div className="wd-bar">
        {error && <p role="alert">{error}</p>}
        <button type="button" className="primary" onClick={() => submit(onAdd)}>🛒 Add to cart | {usd(total)}</button>
        <button type="button" onClick={() => submit(onBuyNow)}>⚡ Buy now</button>
      </div>
    </div>
  );
};

export default WrapDetail;