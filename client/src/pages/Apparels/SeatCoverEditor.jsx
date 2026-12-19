import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { primaryImageUrl } from '../../utils/productImages';
import { compressImage } from '../../utils/compressImage';
import { uploadLogo } from '../../utils/uploadLogo';
import { InteractableLogo, UploadModal, clamp } from './ApparelEditor';

const WORLD_H = 800;
const MEMBERSHIP_FEE = 345;
const COLORS = { White: '#ffffff', Black: '#000000', Blue: '#0f8bff', Red: '#f5121f', Green: '#1fbf3a', Yellow: '#ffe326' };

// Fonts offered for each text row. "sans" is the original look.
const FONTS = {
  sans: { label: 'Italic Sans', style: 'italic', weight: 800, family: 'Inter, Arial, sans-serif' },
  block: { label: 'Block', style: 'normal', weight: 900, family: 'Impact, "Arial Black", Arial, sans-serif' },
  serif: { label: 'Serif', style: 'normal', weight: 700, family: 'Georgia, "Times New Roman", serif' },
  script: { label: 'Script', style: 'italic', weight: 700, family: '"Brush Script MT", "Segoe Script", "Snell Roundhand", cursive' },
  mono: { label: 'Typewriter', style: 'normal', weight: 700, family: '"Courier New", Courier, monospace' },
};
const SIZE_MIN = 40;
const SIZE_MAX = 100;

// dx / dy = how far the text is moved inside its box, as a fraction of the box width / height
const DEF_STYLE = { color: 'White', font: 'sans', size: 100, dx: 0, dy: 0 };
const BLANK = { mode: 'logo', row1: '', row2: '', s1: DEF_STYLE, s2: DEF_STYLE, logo: null, design: null };
const FULL = { left: 0, top: 0, width: 100, height: 100, rot: 0, imgW: 100, imgH: 100, imgLeft: 0, imgTop: 0 };

const hexOf = (c) => COLORS[c] || c || '#ffffff';
const fontCss = (font, px) => {
  const f = FONTS[font] || FONTS.sans;
  return `${f.style} ${f.weight} ${px}px ${f.family}`;
};

const read = (store, key, fallback) => {
  try { return JSON.parse(store.getItem(key)) || fallback; } catch { return fallback; }
};
const hasText = (it) => !!it && !!`${it.row1 || ''}${it.row2 || ''}`.trim();
const hasLogo = (it) => !!it && !!(it.logo && it.design);
const hasDesign = (it) => hasText(it) || hasLogo(it);
const ratioFor = (a, asp) => ((a.w / 100) * asp) / (a.h / 100);

// older drafts / cart items only had one shared "color": carry it over to both rows
const withStyles = (v, color) => ({
  ...v,
  s1: { ...DEF_STYLE, color: color || 'White', ...(v.s1 || {}) },
  s2: { ...DEF_STYLE, color: color || 'White', ...(v.s2 || {}) },
});

// area covered by the text: all the admin's text boxes together, or the logo box if none are set
const textRegion = (a) => {
  const b = a.textBoxes || [];
  if (!b.length) return a;
  const x = Math.min(...b.map((t) => t.x)), y = Math.min(...b.map((t) => t.y));
  return { x, y, w: Math.max(...b.map((t) => t.x + t.w)) - x, h: Math.max(...b.map((t) => t.y + t.h)) - y };
};

// picks the font size (shrinks the letters, never squashes them) so the text fits its box
const fitText = (g, text, st, boxW, base) => {
  let px = base * clamp(Number(st.size) || 100, SIZE_MIN, SIZE_MAX) / 100;
  g.font = fontCss(st.font, px);
  const tw = g.measureText(text).width;
  if (tw > boxW) { px *= boxW / tw; g.font = fontCss(st.font, px); }
  return { px, tw: Math.min(tw, boxW) };
};

// how far (fraction of the box) the text can move before it would leave the box
let scratchCtx;
const slackFrac = (it, b, R, ratio) => {
  const text = String(it[`row${b.row}`] || '').trim().slice(0, b.max);
  if (!text) return { x: 0.5, y: 0.5 };
  scratchCtx = scratchCtx || document.createElement('canvas').getContext('2d');
  const boxW = (b.w / R.w) * 1000, boxH = (b.h / R.h) * (1000 / ratio);
  const f = fitText(scratchCtx, text, { ...DEF_STYLE, ...it[`s${b.row}`] }, boxW, boxH * 0.82);
  return { x: Math.max(0, (boxW - f.tw) / 2) / boxW, y: Math.max(0, (boxH - f.px) / 2) / boxH };
};

const drawLine = (g, text, st, cx, cy, boxW, boxH, base) => {
  if (!text) return;
  const f = fitText(g, text, st, boxW, base);
  const sx = Math.max(0, (boxW - f.tw) / 2), sy = Math.max(0, (boxH - f.px) / 2);
  g.fillStyle = hexOf(st.color);
  g.fillText(text, cx + clamp((st.dx || 0) * boxW, -sx, sx), cy + clamp((st.dy || 0) * boxH, -sy, sy));
};

// the same drawing is used for the live preview and the uploaded file
const drawText = (it, area, ratio) => {
  const c = document.createElement('canvas');
  c.width = 1000;
  c.height = Math.max(1, Math.round(1000 / ratio));
  const g = c.getContext('2d');
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  if (area.textBoxes?.length) {
    const R = textRegion(area);
    area.textBoxes.forEach((b) => {
      const text = String(it[`row${b.row}`] || '').trim().slice(0, b.max);
      const w = (b.w / R.w) * c.width, h = (b.h / R.h) * c.height;
      drawLine(g, text, it[`s${b.row}`] || DEF_STYLE, ((b.x - R.x) / R.w) * c.width + w / 2, ((b.y - R.y) / R.h) * c.height + h / 2, w, h, h * 0.82);
    });
    return c;
  }
  const rows = [1, 2].map((n) => ({ t: String(it[`row${n}`] || '').trim(), st: it[`s${n}`] || DEF_STYLE })).filter((r) => r.t);
  const slot = c.height / (rows.length * 1.15 || 1);
  rows.forEach((r, i) => drawLine(g, r.t, r.st, 500, c.height / 2 + (i - (rows.length - 1) / 2) * slot * 1.05, 960, slot, Math.min(slot, 260)));
  return c;
};

// text image; only redrawn when this placement's text / style / size actually changes
function TextImg({ it, area, ratio, ...rest }) {
  const sig = [it.row1, it.row2, JSON.stringify(it.s1), JSON.stringify(it.s2), ratio.toFixed(3), JSON.stringify(area.textBoxes)].join('|');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const url = useMemo(() => drawText(it, area, ratio).toDataURL(), [sig]);
  return <img src={url} alt="Embroidery text" draggable={false} {...rest} />;
}

// small read-only picture of one placement: seat photo + logo + text
function Mini({ a, it, aspect, onAspect, big }) {
  const R = textRegion(a);
  const d = it.design || FULL;
  return (
    <div className={`mini${big ? ' big' : ''}`}>
      <img src={primaryImageUrl(a.image)} alt="" draggable={false} onLoad={(e) => onAspect(e.target.naturalWidth / e.target.naturalHeight || 1)} />
      {hasLogo(it) && (
        <div className="mini-box" style={{ left: `${a.x}%`, top: `${a.y}%`, width: `${a.w}%`, height: `${a.h}%` }}>
          <div className="mini-box" style={{ left: `${d.left}%`, top: `${d.top}%`, width: `${d.width}%`, height: `${d.height}%`, transform: `rotate(${d.rot || 0}deg)`, overflow: 'hidden' }}>
            <img src={it.logo.preview || it.logo.url} alt="" draggable={false} style={{ position: 'absolute', left: `${d.imgLeft || 0}%`, top: `${d.imgTop || 0}%`, width: `${d.imgW ?? 100}%`, height: `${d.imgH ?? 100}%`, maxWidth: 'none' }} />
          </div>
        </div>
      )}
      {hasText(it) && (
        <div className="mini-box" style={{ left: `${R.x}%`, top: `${R.y}%`, width: `${R.w}%`, height: `${R.h}%` }}>
          <TextImg it={it} area={a} ratio={ratioFor(R, aspect)} style={{ width: '100%', height: '100%', display: 'block' }} />
        </div>
      )}
    </div>
  );
}

// one text row: its own text, color, font and size
function RowEditor({ row, max, value, style, onText, onStyle }) {
  const custom = String(style.color).startsWith('#');
  const moved = !!(style.dx || style.dy);
  return (
    <div className="rowcard">
      <div className="rc-head">
        <b>Row {row}</b>
        <span>
          {moved && <button type="button" className="center" onClick={() => onStyle({ dx: 0, dy: 0 })}>Re-center</button>}
          {value.length}/{max}
        </span>
      </div>
      <input className="rc-input" value={value} maxLength={max} placeholder={`Row ${row} text`} aria-label={`Row ${row} text`} onChange={(e) => onText(e.target.value)} />
      <div className="rc-tools">
        <div className="grp">
          <span className="lbl">Color</span>
          <div className="swatches">
            {Object.entries(COLORS).map(([name, hex]) => (
              <button key={name} type="button" className={`sw${style.color === name ? ' on' : ''}`} style={{ background: hex }} onClick={() => onStyle({ color: name })} aria-label={`${name} (row ${row})`} aria-pressed={style.color === name} />
            ))}
            <label className={`sw custom${custom ? ' on' : ''}`} title="Custom color" style={custom ? { background: style.color } : undefined}>
              <input type="color" value={hexOf(style.color)} onChange={(e) => onStyle({ color: e.target.value })} aria-label={`Custom color (row ${row})`} />
            </label>
          </div>
        </div>
        <div className="grp">
          <span className="lbl">Font</span>
          <div className="fonts">
            {Object.entries(FONTS).map(([key, f]) => (
              <button key={key} type="button" className={`ft${style.font === key ? ' on' : ''}`} title={f.label} aria-label={`${f.label} font (row ${row})`} aria-pressed={style.font === key}
                style={{ fontFamily: f.family, fontStyle: f.style, fontWeight: f.weight }} onClick={() => onStyle({ font: key })}>Aa</button>
            ))}
          </div>
        </div>
        <div className="grp size">
          <span className="lbl">Size</span>
          <input type="range" min={SIZE_MIN} max={SIZE_MAX} step="5" value={style.size} aria-label={`Row ${row} size`} onChange={(e) => onStyle({ size: Number(e.target.value) })} />
          <em>{style.size}%</em>
        </div>
      </div>
    </div>
  );
}

export default function SeatCoverEditor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const state = useLocation().state || {};
  const { product, saved, editingCartItemId } = state;
  const returnTo = state.returnTo || '/sales/crm/seat-covers';
  const areas = useMemo(() => product?.printAreas || [], [product]);
  const draftKey = `seatcover-draft:${id}`;

  const [activeId, setActiveId] = useState(areas[0]?.id);
  const [items, setItems] = useState(() => {
    if (saved?.placements) {
      // a placement can hold both a logo and text (saved as two entries sharing areaId)
      const out = {};
      saved.placements.forEach((p) => {
        const key = p.areaId ?? p.id;
        const cur = out[key] || { ...BLANK };
        out[key] = p.type === 'text'
          ? withStyles({ ...cur, row1: p.row1, row2: p.row2, s1: p.styles?.[1], s2: p.styles?.[2] }, p.color)
          : { ...cur, logo: { url: p.logoUrl }, design: p.design };
      });
      Object.values(out).forEach((v) => { v.mode = v.logo ? 'logo' : 'text'; });
      return out;
    }
    const draft = read(localStorage, draftKey, {});
    return Object.fromEntries(Object.entries(draft).map(([k, v]) => [k, withStyles({ ...BLANK, mode: v.logo || v.url ? 'logo' : 'text', ...v, logo: v.logo || (v.url ? { url: v.url } : null) }, v.color)]));
  });
  const [qty, setQty] = useState(state.initialQty || 1);
  const [modal, setModal] = useState(false);
  const [busy, setBusy] = useState('');
  const [pvOpen, setPvOpen] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [aspects, setAspects] = useState({});
  const setAspectOf = (aid, v) => setAspects((pr) => (pr[aid] === v ? pr : { ...pr, [aid]: v }));
  const [stage, setStage] = useState({ w: 0, h: 0 });
  const stageRef = useRef(null);
  const areaRef = useRef(null);

  useEffect(() => { if (!product) navigate(returnTo, { replace: true }); }, [product, navigate, returnTo]);
  useEffect(() => { setZoom(1); }, [activeId]);
  useEffect(() => {
    if (!pvOpen) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setPvOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pvOpen]);
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(() => setStage({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    const out = Object.fromEntries(Object.entries(items).map(([k, v]) => [k, { ...v, logo: v.logo && { url: v.logo.url } }]));
    try { localStorage.setItem(draftKey, JSON.stringify(out)); } catch { /* storage blocked */ }
  }, [items, draftKey]);

  if (!product) return null;
  const area = areas.find((a) => String(a.id) === String(activeId));
  if (!area) return <p style={{ padding: 40, textAlign: 'center' }}>No embroidery placements are set up for this product. <button onClick={() => navigate(returnTo)}>Back</button></p>;

  const aspect = aspects[area.id] || 1;
  const item = items[area.id] || BLANK;
  const showDrop = item.mode === 'logo' && !item.logo && !hasText(item);
  const update = (patch) => setItems((prev) => ({ ...prev, [area.id]: { ...BLANK, ...prev[area.id], ...patch } }));
  const updateRow = (row, patch) => setItems((prev) => {
    const cur = { ...BLANK, ...prev[area.id] };
    return { ...prev, [area.id]: { ...cur, [`s${row}`]: { ...DEF_STYLE, ...cur[`s${row}`], ...patch } } };
  });

  // drag a row's text around inside its own box
  const startMove = (e, b) => {
    e.preventDefault();
    e.stopPropagation();
    const st = { ...DEF_STYLE, ...item[`s${b.row}`] };
    const lim = slackFrac(item, b, region, ratioOf(region));
    const bw = (b.w / 100) * W * scale, bh = (b.h / 100) * WORLD_H * scale; // box size on screen
    const sx = e.clientX, sy = e.clientY, ox = st.dx || 0, oy = st.dy || 0;
    const move = (ev) => updateRow(b.row, {
      dx: clamp(ox + (ev.clientX - sx) / bw, -lim.x, lim.x),
      dy: clamp(oy + (ev.clientY - sy) / bh, -lim.y, lim.y),
    });
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  const ratioOf = (a) => ratioFor(a, aspect);
  const region = textRegion(area);
  const rowFields = area.textBoxes?.length
    ? [...area.textBoxes].sort((a, b) => a.row - b.row)
    : [{ row: 1, max: 10 }, { row: 2, max: 10 }];

  // price per cover: base fee, plus extra fee for each additional placement
  const placed = areas.filter((a) => hasDesign(items[a.id]));
  const base = product.customFee || 25;
  const fee = base + placed.slice(1).reduce((s, a) => s + (a.extraFee || 0), 0);

  const cart = read(localStorage, 'seatcover_cart', []);
  const editing = cart.find((i) => i.cartItemId === editingCartItemId);
  const packCount = editing?.coversCount > 1 ? editing.coversCount : 0;
  const count = packCount ? packCount * editing.qty : qty;

  // ---- price summary (shown at the top) ----
  const isMember = editing ? !!editing.member : !!read(sessionStorage, `pd_sel_${product.id}`, {}).member;
  const singlePkg = product.packages?.find((p) => p.id === 'single');
  const listPrice = singlePkg?.price ?? product.price;
  const listMember = singlePkg?.memberPrice ?? Math.max(0, listPrice - 6);
  const pkgUnit = editing ? (editing.member && editing.pkgMemberPrice != null ? editing.pkgMemberPrice : editing.pkgPrice) : 0;
  const coverEach = editing ? pkgUnit / (editing.coversCount || 1) : (isMember ? listMember : listPrice);
  const seatTotal = coverEach * count;
  const installTotal = (editing?.installPerCover || 0) * count;
  const embTotal = fee * count;
  const grandTotal = seatTotal + installTotal + embTotal;
  const money = (v) => `$${(Math.round(v * 100) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;

  // zoom: fill the stage like a photo, while keeping the print area visible
  const W = WORLD_H * aspect;
  const view = item.mode === 'text' ? region : area;
  const paW = (view.w / 100) * W;
  const paH = (view.h / 100) * WORLD_H;
  const fill = Math.max(stage.w / W, stage.h / WORLD_H);
  const scale = (Math.min(fill, (stage.w * 0.9) / paW, (stage.h * 0.7) / paH) || 1) * zoom;
  const focus = (c, view, size) => (view >= size ? size / 2 : clamp(c, view / 2, size - view / 2));
  const fx = focus((view.x / 100) * W + paW / 2, stage.w / scale, W);
  const fy = focus((view.y / 100) * WORLD_H + paH / 2, stage.h / scale, WORLD_H);
  const k = 1 / scale;

  const upload = async (file) => {
    if (!file || busy) return;
    if (file.size > 25 * 1024 * 1024) { alert('Logo must be under 25MB.'); return; }
    setBusy('Uploading…');
    try {
      const small = await compressImage(file);
      if (small.size > 8 * 1024 * 1024) throw new Error('Image is still over 8MB. Please use a smaller file.');
      const url = await uploadLogo(small, (p) => setBusy(`Uploading… ${p}%`), 'seatcover');
      update({ mode: 'logo', logo: { url, preview: URL.createObjectURL(small) }, design: null });
      setModal(false);
    } catch (err) {
      alert(err?.message || 'Upload failed. Please try again.');
    } finally {
      setBusy('');
    }
  };

  const add = async () => {
    if (!placed.length) { alert('Add your text or upload a logo first.'); return; }
    setBusy('Adding…');
    try {
      const placements = [];
      for (const a of placed) {
        const it = items[a.id];
        const common = { areaId: a.id, label: a.label, view: a.view, bgImage: primaryImageUrl(a.image) };
        if (hasLogo(it)) {
          placements.push({ ...common, id: a.id, area: { x: a.x, y: a.y, w: a.w, h: a.h }, type: 'logo', logoUrl: it.logo.url, design: it.design });
        }
        if (hasText(it)) {
          const r = textRegion(a);
          const blob = await new Promise((res) => drawText(it, a, ratioFor(r, aspects[a.id] || 1)).toBlob(res, 'image/png'));
          const logoUrl = await uploadLogo(new File([blob], 'text.png', { type: 'image/png' }), () => { }, 'seatcover');
          placements.push({
            ...common, id: hasLogo(it) ? `${a.id}:text` : a.id, area: { x: r.x, y: r.y, w: r.w, h: r.h }, type: 'text',
            row1: it.row1, row2: it.row2, color: it.s1.color, styles: { 1: it.s1, 2: it.s2 },
            logoUrl, design: FULL,
          });
        }
      }
      const embroidery = { fee, placements };
      const latest = read(localStorage, 'seatcover_cart', []);
      let next;
      if (editing) {
        next = latest.map((i) => {
          if (i.cartItemId !== editingCartItemId) return i;
          const n = i.coversCount || 1;
          const unit = i.member && i.pkgMemberPrice != null ? i.pkgMemberPrice : i.pkgPrice;
          return { ...i, embroidery, qty: packCount ? i.qty : qty, price: unit + (fee + (i.installPerCover || 0)) * n };
        });
      } else {
        const init = state.initial || {};
        const color = init.color || 'black', stitching = init.stitching || 'black', pattern = init.pattern || 'Diamond';
        const single = product.packages?.find((p) => p.id === 'single');
        const price = single?.price ?? product.price;
        const memberPrice = single?.memberPrice ?? Math.max(0, price - 6);
        const member = !!read(sessionStorage, `pd_sel_${product.id}`, {}).member;
        next = [...latest, {
          ...product, cartItemId: `${product.id}-${color}-${stitching}-${pattern}-emb${Date.now().toString(36)}`,
          price: (member ? memberPrice : price) + fee, qty, embroidery,
          selectedColor: color, selectedStitching: stitching, selectedPattern: pattern,
          pkgPrice: price, pkgMemberPrice: memberPrice, installPerCover: 0,
          packageId: 'single', packageTitle: 'Individual Cover', coversCount: 1, installIncluded: false,
          member, membershipFee: member ? MEMBERSHIP_FEE : 0,
          shippingPerCover: product.shippingPerCover ?? 27, selectedFitment: '',
        }];
      }
      localStorage.setItem('seatcover_cart', JSON.stringify(next));
      localStorage.removeItem(draftKey);
      const cartItemId = editing ? editingCartItemId : next[next.length - 1].cartItemId;
      const target = state.returnTo || (editing ? '/sales/crm/cart' : returnTo);
      setBusy('');
      navigate(target, { replace: true, state: { cartItemId } });
    } catch (err) {
      alert(err?.message || 'Could not add to cart. Please try again.');
      setBusy('');
    }
  };

  const close = () => navigate(returnTo, { replace: true });

  return (
    <div className="sce">
      <style>{CSS}</style>
           <header>
        <button className="back" onClick={close} aria-label="Back">←</button>
        <div className="title"><b>{product.name}</b><span>Editing {area.label}</span></div>
        <button className="x" onClick={close} aria-label="Close">✕</button>
      </header>

      <div className="buybar">
        <div className="sum" aria-label="Price summary">
          <svg className="sum-ic" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 4h2l2.4 11h10.2L20 7H6.2" /><circle cx="9" cy="19.5" r="1.4" /><circle cx="17" cy="19.5" r="1.4" />
          </svg>
          <dl>
            <div><dt>Seat Covers</dt><dd>{money(coverEach)} × {count} = <b>{money(seatTotal)}</b></dd></div>
            {installTotal > 0 && <div><dt>Installation</dt><dd><b>{money(installTotal)}</b></dd></div>}
            <div><dt>Embroidery</dt><dd>{money(fee)} × {count} = <b>{money(embTotal)}</b></dd></div>
          </dl>
          <div className="sum-total"><span>Total</span><strong>{money(grandTotal)}</strong></div>
        </div>

        <div className="buy">
          <div className="rate">Embroidery <em>${fee}/{area.label.toLowerCase()}</em></div>
          <div className="sce-qty">
            <button onClick={() => setQty(Math.max(1, qty - 1))} disabled={!!packCount} aria-label="Less">−</button>
            <input value={count} inputMode="numeric" disabled={!!packCount} aria-label="Quantity" onChange={(e) => setQty(clamp(parseInt(e.target.value, 10) || 1, 1, 999))} />
            <button onClick={() => setQty(Math.min(999, qty + 1))} disabled={!!packCount} aria-label="More">+</button>
          </div>
          <button className="add" onClick={add} disabled={!!busy}>{busy ? '…' : editing ? 'Save' : 'Add'}</button>
        </div>

        <p className="incl">
          <i aria-hidden="true">i</i>
          <span>Increasing embroidery quantity automatically adds more seat covers as well.</span>
        </p>
      </div>

      <main ref={stageRef}>
        <div style={{ position: 'absolute', left: '50%', top: '50%', width: W, height: WORLD_H, transformOrigin: '0 0', transform: `scale(${scale}) translate(${-fx}px, ${-fy}px)` }}>
          <img src={primaryImageUrl(area.image)} alt={area.label} draggable={false} onLoad={(e) => setAspectOf(area.id, e.target.naturalWidth / e.target.naturalHeight || 1)} style={{ width: W, height: WORLD_H, maxWidth: 'none', display: 'block' }} />
          <div ref={areaRef} className={item.mode === 'logo' ? undefined : 'locked'} style={{ position: 'absolute', left: `${area.x}%`, top: `${area.y}%`, width: `${area.w}%`, height: `${area.h}%`, display: item.mode === 'logo' || item.logo ? 'block' : 'none', pointerEvents: item.mode === 'logo' ? 'auto' : 'none', border: `${2 * k}px dashed ${item.mode === 'logo' && !showDrop ? '#fff' : 'transparent'}`, boxSizing: 'border-box' }}>

            {showDrop && (
              <>
                <button type="button" className="drop" onClick={() => setModal(true)}
                  style={{ fontSize: 13 * k, gap: 5 * k, borderWidth: `${2 * k}px 0` }}>
                  <i style={{ width: 22 * k, height: 22 * k, borderRadius: 5 * k }}>↑</i>
                  Upload logo
                </button>
                <span className="drop-tag" style={{ marginTop: 5 * k, fontSize: 11 * k, padding: `${3 * k}px ${9 * k}px` }}>
                  {area.label}
                </span>
              </>
            )}

            {item.logo && (
              <InteractableLogo key={`${area.id}-${item.logo.url}-${aspect}`} logoSrc={item.logo.preview || item.logo.url} initialDesign={item.design} parentRef={areaRef} scale={scale}
                onChange={(design) => update({ design })} onRemove={() => update({ logo: null, design: null })} />
            )}
          </div>
          {(item.mode === 'text' || hasText(item)) && (
            <div style={{ position: 'absolute', left: `${region.x}%`, top: `${region.y}%`, width: `${region.w}%`, height: `${region.h}%`, pointerEvents: item.mode === 'text' ? 'auto' : 'none', border: item.mode === 'text' && !hasText(item) ? `${2 * k}px dashed #fff` : 0, boxSizing: 'border-box' }}>
              {hasText(item) && <TextImg it={item} area={area} ratio={ratioOf(region)} style={{ width: '100%', height: '100%', display: 'block', pointerEvents: 'none' }} />}
              {item.mode === 'text' && area.textBoxes?.map((b) => (
                <div key={b.row} className="mv" onPointerDown={(e) => startMove(e, b)}
                  style={{ left: `${((b.x - region.x) / region.w) * 100}%`, top: `${((b.y - region.y) / region.h) * 100}%`, width: `${(b.w / region.w) * 100}%`, height: `${(b.h / region.h) * 100}%`, border: `${1.5 * k}px dashed rgba(255,255,255,.6)` }}>
                  <span style={{ fontSize: 10 * k, padding: `${1 * k}px ${5 * k}px`, borderRadius: 4 * k }}>Row {b.row}</span>
                </div>
              ))}
            </div>
          )}
        </div>
        <button type="button" className="pvbtn" onClick={() => setPvOpen(true)}>👁 Preview</button>
        <div className="tools">
          {!showDrop && <button className="up" onClick={() => { update({ mode: 'logo' }); setModal(true); }}>{item.logo ? 'Replace logo' : 'Upload logo'}</button>}
          <div className="zoom">
            <button onClick={() => setZoom(Math.max(0.5, zoom / 1.25))} aria-label="Zoom out">−</button>
            <button onClick={() => setZoom(1)}>{Math.round(zoom * 100)}%</button>
            <button onClick={() => setZoom(Math.min(4, zoom * 1.25))} aria-label="Zoom in">+</button>
          </div>
        </div>
      </main>

      <section>
        <div className="row1">
          <h2>Embroidery Design</h2>
        </div>
        {areas.length > 1 && (
          <div className="tabs">{areas.map((a) => <button key={a.id} className={a.id === area.id ? 'on' : ''} onClick={() => setActiveId(a.id)}>{a.label}{hasDesign(items[a.id]) ? ' ✓' : ''}</button>)}</div>
        )}
        <div className="modes">
          {[['logo', '🖼 Custom Logo', !!item.logo], ['text', '✎ Text', hasText(item)]].map(([mode, label, done]) => (
            <label key={mode} className={item.mode === mode ? 'on' : ''}>
              <input type="radio" name="mode" checked={item.mode === mode} onChange={() => { update({ mode }); if (mode === 'logo' && !item.logo) setModal(true); }} />
              <span>{label}</span>
              {done && <i className="done" aria-label="added">✓</i>}
            </label>
          ))}
        </div>
        {item.mode === 'logo' && (
          <div className="logocard">
            {item.logo ? (
              <>
                <img src={item.logo.preview || item.logo.url} alt="Your logo" />
                <p><b>Your logo</b><span>Drag, resize or rotate it on the photo.</span></p>
                <button type="button" onClick={() => setModal(true)}>Replace</button>
                <button type="button" className="del" onClick={() => update({ logo: null, design: null })}>Remove</button>
              </>
            ) : (
              <>
                <p><b>No logo yet</b><span>You can add a logo and text on the same placement.</span></p>
                <button type="button" className="go" onClick={() => setModal(true)}>Upload logo</button>
              </>
            )}
          </div>
        )}
        {item.mode === 'text' && area.textBoxes?.length > 0 && <p className="hint">Drag a row on the photo to move its text inside its box.</p>}
        {item.mode === 'text' && rowFields.map(({ row, max }) => (
          <RowEditor key={row} row={row} max={max} value={item[`row${row}`] || ''} style={{ ...DEF_STYLE, ...item[`s${row}`] }}
            onText={(v) => update({ [`row${row}`]: v })} onStyle={(patch) => updateRow(row, patch)} />
        ))}
      </section>

      {pvOpen && (
        <div className="pvm" role="dialog" aria-modal="true" aria-label="Seat cover preview" onClick={() => setPvOpen(false)}>
          <div className="pvm-panel" onClick={(e) => e.stopPropagation()}>
            <div className="pvm-head">
              <p><b>Preview</b><span>{placed.length ? 'How your seat cover will look' : 'Add a logo or text to see it here'}</span></p>
              <button type="button" onClick={() => setPvOpen(false)} aria-label="Close preview">✕</button>
            </div>
            <div className={`pvm-body${areas.length > 1 ? ' multi' : ''}`}>
              {areas.map((a) => (
                <figure key={a.id}>
                  <Mini big a={a} it={items[a.id] || BLANK} aspect={aspects[a.id] || 1} onAspect={(v) => setAspectOf(a.id, v)} />
                  <figcaption>
                    <span>{a.label}{hasDesign(items[a.id]) ? ' ✓' : ''}</span>
                    {areas.length > 1 && <button type="button" onClick={() => { setActiveId(a.id); setPvOpen(false); }}>Edit</button>}
                  </figcaption>
                </figure>
              ))}
            </div>
            <div className="pvm-foot"><button type="button" onClick={() => setPvOpen(false)}>Keep editing</button></div>
          </div>
        </div>
      )}

      <UploadModal isOpen={modal} onClose={() => setModal(false)} onUpload={upload} uploading={!!busy} status={busy} />
    </div>
  );
}

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Inter:ital,wght@0,400;0,500;0,600;0,700;0,800;1,800&display=swap');
.sce { position: fixed; inset: 0; z-index: 1000; height: 100dvh; overflow-y: auto; display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: auto auto minmax(260px, 1fr) auto; background: #fff; color: #0b1230; font-family: Inter, system-ui, sans-serif; }
.sce * { box-sizing: border-box; }
.sce button, .sce input { font-family: inherit; }
.sce button { cursor: pointer; }
.sce button:disabled { opacity: .5; cursor: default; }
.sce header { display: flex; align-items: center; gap: 10px; padding: 8px 12px; border-bottom: 1px solid #e8e8ee; }
.sce .back { width: 36px; height: 36px; flex: none; border: 0; border-radius: 50%; background: #eef2fb; color: #1673e6; font-size: 20px; }
.sce .title { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.sce .title b { font-size: 16px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sce .title span { font-size: 12px; color: #6b7280; }
.sce .x { border: 0; border-left: 1px solid #e2e8f0; background: none; color: #e11d2e; font-size: 22px; padding: 4px 2px 4px 10px; }
.sce .buy > * { height: 42px; border-radius: 12px; }
.sce .rate { flex: 1; min-width: 0; display: flex; align-items: center; justify-content: center; gap: 4px; border: 1px solid #d5d7e0; font-size: 13px; font-weight: 700; white-space: nowrap; overflow: hidden; }
.sce .rate em { font-style: normal; color: #3a1fd8; }
.sce .sce-qty { display: flex; flex-direction: row; flex-wrap: nowrap; align-items: center; flex: none; width: 118px; margin: 0; padding: 0; border: 1px solid #d5d7e0; overflow: hidden; }
.sce .sce-qty button { display: flex; align-items: center; justify-content: center; flex: none; width: 36px; min-width: 0; height: 100%; margin: 0; padding: 0; border: 0; background: none; box-shadow: none; color: #3a1fd8; font-size: 20px; font-weight: 500; line-height: 1; }
.sce .sce-qty input { flex: 1; width: 100%; min-width: 0; height: 100%; margin: 0; padding: 0; border: 0; background: none; box-shadow: none; text-align: center; font-size: 16px; font-weight: 600; color: #0b1230; }
.sce .add { min-width: 72px; border: 0; background: #1fbf3a; color: #fff; font-size: 16px; font-weight: 700; }
.sce main { position: relative; overflow: hidden; background: #15161a; min-height: 0; }
.sce .tools { position: absolute; left: 12px; bottom: 10px; display: flex; gap: 12px; z-index: 50; }
.sce .up, .sce .zoom { background: #fff; border: 0; border-radius: 14px; height: 40px; box-shadow: 0 4px 14px rgba(0,0,0,.2); }
.sce .up { padding: 0 16px; color: #3a1fd8; font-weight: 700; }
.sce .zoom { display: flex; align-items: center; }
.sce .zoom button { min-width: 40px; height: 100%; border: 0; background: none; font-size: 15px; font-weight: 700; color: #0b1230; }
.sce section { padding: 8px 12px calc(12px + env(safe-area-inset-bottom, 0px)); background: #f8f9fc; }
.sce .row1 { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
.sce h2 { margin: 0; font-size: 19px; font-weight: 800; }
.sce .tabs { display: flex; gap: 6px; margin-top: 8px; overflow-x: auto; }
.sce .tabs button { flex: none; padding: 6px 12px; border: 1px solid #d5d7e0; border-radius: 8px; background: #fff; }
.sce .tabs button.on, .sce .modes label.on { border-color: #3a1fd8; background: #ebe7ff; }
.sce .modes { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 8px; }
.sce .modes label { display: flex; align-items: center; gap: 8px; height: 40px; padding: 0 10px; border: 1.5px solid #d5d7e0; border-radius: 12px; background: #fff; font-size: 14px; font-weight: 700; cursor: pointer; white-space: nowrap; }
.sce .modes input { accent-color: #3a1fd8; margin: 0; }
.sce .modes .done { margin-left: auto; font-style: normal; font-size: 12px; font-weight: 700; color: #1fbf3a; }

.sce .pvbtn { position: absolute; right: 12px; top: 10px; z-index: 50; height: 40px; padding: 0 16px; border: 0; border-radius: 14px; background: #fff; color: #3a1fd8; font-size: 14px; font-weight: 600; box-shadow: 0 4px 14px rgba(0,0,0,.2); }

/* ----- read-only seat cover picture (used by the preview window) ----- */
.sce .mini { position: relative; display: inline-block; max-width: 100%; line-height: 0; border-radius: 8px; overflow: hidden; background: #15161a; }
.sce .mini > img { display: block; width: auto; height: auto; max-width: 100%; max-height: 58vh; }
.sce .mini-box { position: absolute; }

/* ----- preview window ----- */
.sce .pvm { position: fixed; inset: 0; z-index: 300; display: flex; align-items: center; justify-content: center; padding: 12px; background: rgba(11,18,48,.6); }
.sce .pvm-panel { display: flex; flex-direction: column; width: min(760px, 100%); max-height: 100%; border-radius: 16px; background: #fff; overflow: hidden; box-shadow: 0 20px 50px rgba(0,0,0,.35); }
.sce .pvm-head { display: flex; align-items: center; gap: 10px; padding: 10px 14px; border-bottom: 1px solid #e8e8ee; }
.sce .pvm-head p { flex: 1; min-width: 0; margin: 0; display: flex; flex-direction: column; }
.sce .pvm-head b { font-size: 16px; font-weight: 600; }
.sce .pvm-head p span { font-size: 12px; color: #6b7280; }
.sce .pvm-head button { flex: none; width: 34px; height: 34px; border: 0; border-radius: 50%; background: #f1f3f9; color: #0b1230; font-size: 15px; }
.sce .pvm-body { flex: 1; min-height: 0; overflow-y: auto; display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; padding: 12px; background: #f8f9fc; }
.sce .pvm-body figure { margin: 0; padding: 8px; border: 1px solid #dfe2ec; border-radius: 12px; background: #fff; text-align: center; min-width: 0; }
.sce .pvm-body figcaption { display: flex; align-items: center; justify-content: center; gap: 10px; margin-top: 8px; font-size: 13px; font-weight: 600; }
.sce .pvm-body figcaption button { height: 28px; padding: 0 12px; border: 1px solid #d5d7e0; border-radius: 8px; background: #fff; color: #3a1fd8; font-size: 12px; font-weight: 600; }
.sce .pvm-foot { padding: 10px 14px calc(10px + env(safe-area-inset-bottom, 0px)); border-top: 1px solid #e8e8ee; }
.sce .pvm-foot button { width: 100%; height: 42px; border: 0; border-radius: 12px; background: #3a1fd8; color: #fff; font-size: 15px; font-weight: 600; }
@media (min-width: 640px) { .sce .pvm-body.multi { grid-template-columns: repeat(2, minmax(0, 1fr)); } }

/* ----- logo card ----- */
.sce .logocard { display: flex; align-items: center; gap: 10px; margin-top: 8px; padding: 8px 10px; border: 1px solid #dfe2ec; border-radius: 12px; background: #fff; }
.sce .logocard > img { flex: none; width: 40px; height: 40px; object-fit: contain; border-radius: 8px; background: #f1f3f9; }
.sce .logocard p { flex: 1; min-width: 0; margin: 0; display: flex; flex-direction: column; gap: 1px; }
.sce .logocard b { font-size: 13px; font-weight: 600; }
.sce .logocard p span { font-size: 12px; color: #6b7280; }
.sce .logocard button { flex: none; height: 32px; padding: 0 12px; border: 1px solid #d5d7e0; border-radius: 8px; background: #fff; color: #3a1fd8; font-size: 12.5px; font-weight: 600; }
.sce .logocard .del { color: #e11d2e; }
.sce .logocard .go { border: 0; background: #3a1fd8; color: #fff; }
@media (max-width: 480px) { .sce .logocard { flex-wrap: wrap; } .sce .logocard p { flex-basis: calc(100% - 60px); } }

/* ----- per-row text editor ----- */
.sce .rowcard { margin-top: 8px; padding: 10px; border: 1px solid #dfe2ec; border-radius: 12px; background: #fff; }
.sce .rc-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px; font-size: 13px; }
.sce .rc-head b { font-weight: 600; color: #0b1230; }
.sce .rc-head span { font-size: 12px; font-weight: 500; color: #6b7280; font-variant-numeric: tabular-nums; }
.sce .hint { margin: 8px 0 0; font-size: 12px; color: #6b7280; }
.sce .locked, .sce .locked * { pointer-events: none !important; }
.sce .locked * { visibility: hidden !important; }
.sce .locked img { visibility: visible !important; }
.sce .mv { position: absolute; box-sizing: border-box; cursor: move; touch-action: none; user-select: none; -webkit-user-select: none; }
.sce .mv:hover { background: rgba(255,255,255,.12); }
.sce .mv span { position: absolute; left: 0; top: 0; transform: translateY(-100%); background: rgba(15,17,26,.75); color: #fff; font-weight: 600; line-height: 1.2; pointer-events: none; white-space: nowrap; }
.sce .rc-head span { display: inline-flex; align-items: center; gap: 8px; }
.sce .center { height: 22px; padding: 0 8px; border: 1px solid #d5d7e0; border-radius: 6px; background: #fff; color: #3a1fd8; font-size: 11px; font-weight: 600; }
.sce .rc-input { display: block; width: 100%; height: 38px; padding: 0 12px; border: 1.5px solid #c9ccd6; border-radius: 10px; font-size: 16px; color: #0b1230; background: #fff; }
.sce .rc-input:focus { outline: none; border-color: #3a1fd8; box-shadow: 0 0 0 3px rgba(58,31,216,.12); }
.sce .rc-tools { display: flex; flex-wrap: wrap; gap: 8px 16px; margin-top: 10px; }
.sce .grp { display: flex; align-items: center; gap: 8px; min-width: 0; }
.sce .grp .lbl { flex: none; width: 34px; font-size: 12px; font-weight: 500; color: #6b7280; }
.sce .swatches, .sce .fonts { display: flex; flex-wrap: wrap; gap: 6px; }
.sce .sw { position: relative; display: block; flex: none; width: 24px; height: 24px; padding: 0; border: 1px solid #cbd0da; border-radius: 7px; }
.sce .sw.on { outline: 2px solid #3a1fd8; outline-offset: 1px; }
.sce .sw.custom { overflow: hidden; background: conic-gradient(#f5121f, #ffe326, #1fbf3a, #0f8bff, #a855f7, #f5121f); cursor: pointer; }
.sce .sw.custom input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; border: 0; padding: 0; }
.sce .ft { width: 32px; height: 28px; padding: 0; border: 1px solid #d5d7e0; border-radius: 8px; background: #fff; color: #0b1230; font-size: 15px; line-height: 1; }
.sce .ft.on { border-color: #3a1fd8; background: #ebe7ff; color: #3a1fd8; }
.sce .grp.size { flex: 1 1 200px; }
.sce .grp.size input[type="range"] { flex: 1; min-width: 80px; height: 24px; margin: 0; accent-color: #3a1fd8; cursor: pointer; }
.sce .grp.size em { flex: none; width: 40px; text-align: right; font-style: normal; font-size: 12px; font-weight: 600; color: #3a1fd8; font-variant-numeric: tabular-nums; }
.sce button:focus-visible, .sce .sw.custom:focus-within { outline: 2px solid #3a1fd8; outline-offset: 2px; }

.sce .drop { display: flex; flex-direction: column; align-items: center; justify-content: center; width: 100%; height: 100%; padding: 0; border: 0 dashed #3a1fd8; background: rgba(232,233,238,.82); color: #0b1230; font-weight: 700; }
.sce .drop i { display: grid; place-items: center; background: #3a86e8; color: #fff; font-style: normal; }
.sce .drop-tag { position: absolute; left: 0; top: 100%; border-radius: 999px; background: #15182b; color: #fff; font-weight: 600; white-space: nowrap; }

.sce, .sce button, .sce input { font-family: 'Inter', system-ui, -apple-system, 'Segoe UI', sans-serif; }
.sce { -webkit-font-smoothing: antialiased; }
.sce .title b { font-weight: 600; font-size: 15px; }
.sce header strong { font-weight: 600; font-size: 14px; }
.sce h2 { font-family: inherit; font-size: 17px; font-weight: 600; letter-spacing: -0.01em; line-height: 1.3; }
.sce .rate { font-weight: 500; }
.sce .rate em { font-weight: 600; }
.sce .add { font-size: 15px; font-weight: 600; }
.sce .up, .sce .zoom button { font-size: 14px; font-weight: 600; }
.sce .modes label { font-size: 13.5px; font-weight: 500; }
.sce .ft { font-family: inherit; }

.sce .incl i { flex: none; display: grid; place-items: center; width: 16px; height: 16px; margin-top: 1px; border-radius: 50%; background: #3a1fd8; color: #fff; font-size: 11px; font-style: normal; font-weight: 700; }
.sce .incl span { min-width: 0; }

/* ----- compact top area: price summary + buy row ----- */
.sce .buybar { display: grid; gap: 8px; padding: 8px 12px 10px; border-bottom: 1px solid #e8e8ee; background: #fff; }
.sce .sum { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; column-gap: 10px; padding: 8px 12px; border: 1px solid #e3e5ee; border-radius: 14px; background: #fff; box-shadow: 0 2px 10px rgba(20,24,60,.06); }
.sce .sum-ic { color: #3a1fd8; padding-right: 10px; border-right: 1px solid #e3e5ee; box-sizing: content-box; }
.sce .sum dl { margin: 0; display: grid; gap: 2px; min-width: 0; }
.sce .sum dl > div { display: flex; justify-content: space-between; gap: 8px; font-size: 12.5px; line-height: 1.4; }
.sce .sum dt { color: #4b5170; font-weight: 500; white-space: nowrap; }
.sce .sum dd { margin: 0; color: #0b1230; font-weight: 500; font-variant-numeric: tabular-nums; text-align: right; white-space: nowrap; }
.sce .sum dd b { color: #3a1fd8; font-weight: 700; }
.sce .sum-total { grid-column: 1 / -1; display: flex; align-items: center; justify-content: space-between; margin-top: 6px; padding-top: 6px; border-top: 1px dashed #d5d7e0; font-size: 13px; font-weight: 600; }
.sce .sum-total strong { padding: 3px 12px; border-radius: 999px; background: #ebe7ff; color: #3a1fd8; font-size: 16px; font-weight: 700; font-variant-numeric: tabular-nums; }

.sce .buy { display: flex; gap: 6px; padding: 0; }
.sce .buy > * { height: 40px; border-radius: 12px; }
.sce .rate { font-size: 12.5px; padding: 0 6px; }
.sce .sce-qty { width: 108px; }
.sce .sce-qty button { width: 32px; }
.sce .add { min-width: 68px; }

.sce .incl { display: flex; align-items: center; gap: 8px; margin: 0; padding: 6px 10px; border-radius: 10px; background: #f3f1ff; color: #4b5170; font-size: 11.5px; line-height: 1.35; }
.sce .incl i { flex: none; display: grid; place-items: center; width: 15px; height: 15px; border-radius: 50%; background: #3a1fd8; color: #fff; font-size: 10px; font-style: normal; font-weight: 700; }

/* short screens (landscape phones, small laptops): give the photo more room */
@media (max-height: 700px) {
  .sce .buybar { gap: 6px; padding: 6px 12px 8px; }
  .sce .sum { padding: 6px 10px; }
  .sce .sum dl > div { font-size: 12px; }
  .sce .sum-total { margin-top: 4px; padding-top: 4px; }
  .sce .sum-total strong { font-size: 14px; padding: 2px 10px; }
  .sce .incl { display: none; }
}
/* very narrow phones */
@media (max-width: 370px) {
  .sce .sum dl > div { font-size: 11.5px; }
  .sce .sum-ic { display: none; }
  .sce .sum { grid-template-columns: minmax(0, 1fr); }
}
@media (min-width: 900px) {
  .sce .buybar { border-bottom: 0; padding: 12px 16px 8px; }
  .sce .sum dl > div { font-size: 13px; }
}

@media (max-width: 370px) {
  .sce .rate { font-size: 11px; }
  .sce header strong { font-size: 12px; padding: 6px 8px; }
  .sce .modes label { font-size: 12px; }
  .sce .grp .lbl { width: 30px; }
  .sce .sw { width: 22px; height: 22px; }
  .sce .ft { width: 30px; }
}
@media (min-width: 900px) {
  .sce { grid-template-columns: minmax(0, 1fr) 400px; grid-template-rows: auto auto minmax(0, 1fr); }
  .sce header { grid-column: 1 / -1; }
  .sce main { grid-column: 1; grid-row: 2 / 4; }
  .sce .buybar { grid-column: 2; grid-row: 2; }
  .sce section { grid-column: 2; grid-row: 3; overflow-y: auto; }
}
`;