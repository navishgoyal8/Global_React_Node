import React, { useState, useEffect, useRef } from 'react';
import './WrapDesigner.css';

// Add URLs of BLANK vehicle photos (10:6 ratio looks best); otherwise a simple outline is drawn
const VEHICLE_IMAGES = { 'Left Side': '', 'Right Side': '', Front: '', Rear: '' };
const COLORS = ['#0b5cff', '#0a1172', '#b00000', '#ffc400', '#000000', '#ffffff'];
const TEXTS = [['text', 'Simple text'], ['box', 'Text in box'], ['circle', 'Text in circle'], ['oval', 'Text in oval']];
const SHAPES = ['line', 'rectangle', 'rounded', 'circle-shape', 'oval-shape', 'triangle', 'arrow', 'stripe', 'curve', 'star'];
const label = (s) => s.replace('-shape', '').replace('rounded', 'rounded rect');

const Shape = ({ type, w, h, c }) => {
  const x = -w / 2, y = -h / 2;
  const line = { stroke: c, strokeWidth: 8, fill: 'none', strokeLinecap: 'round' };
  switch (type) {
    case 'rectangle': case 'rounded': case 'box':
      return <rect x={x} y={y} width={w} height={h} rx={type === 'rectangle' ? 0 : 14} fill={c} />;
    case 'circle': case 'circle-shape': return <circle r={Math.min(w, h) / 2} fill={c} />;
    case 'oval': case 'oval-shape': return <ellipse rx={w / 2} ry={h / 2} fill={c} />;
    case 'triangle': return <path d={`M0 ${y}L${-x} ${-y}H${x}Z`} fill={c} />;
    case 'line': return <path d={`M${x} 0H${-x}`} {...line} />;
    case 'arrow': return <path d={`M${x} 0H${-x}M${-x - 30} -22L${-x} 0L${-x - 30} 22`} {...line} />;
    case 'stripe': return <path d={`M${x} ${y}h${w * 0.3}L${-x} ${-y}h${-w * 0.3}Z`} fill={c} />;
    case 'curve': return <path d={`M${x} 0Q${x / 2} ${y * 2} 0 0T${-x} 0`} {...line} />;
    case 'star': return <polygon fill={c} points={Array.from({ length: 10 }, (_, i) => {
      const a = (i * Math.PI) / 5, k = i % 2 ? 0.22 : 0.5;
      return `${Math.sin(a) * w * k},${-Math.cos(a) * h * k}`;
    }).join(' ')} />;
    default: return null;
  }
};

const Outline = ({ side }) => (
  side === 'Left Side' || side === 'Right Side' ? (
    <g transform={side === 'Right Side' ? 'translate(1000 0) scale(-1 1)' : undefined} stroke="#667" strokeWidth="4">
      <path d="M60 470V360L120 290L230 270L330 130H920Q945 135 945 170V470Z" fill="#e9ebf0" />
      <path d="M245 265L335 155H420V265Z" fill="#46556a" />
      {[220, 780].map((x) => <circle key={x} cx={x} cy="470" r="62" fill="#222" />)}
    </g>
  ) : (
    <g stroke="#667" strokeWidth="4">
      <rect x="290" y="110" width="420" height="390" rx="50" fill="#e9ebf0" />
      <rect x="330" y="150" width="340" height="120" rx="20" fill="#46556a" />
      {[320, 610].map((x) => <rect key={x} x={x} y="500" width="70" height="55" fill="#222" />)}
    </g>
  )
);

const WrapDesigner = ({ storageKey, vehicle, rows, initialSide, initial, onChange, total, rate, blocker, onAdd, onClose }) => {
  const [hist, setHist] = useState({ past: [], now: initial, next: [] });
  const [side, setSide] = useState(initialSide || 'Left Side');
  const [sel, setSel] = useState(null);
  const [mode, setMode] = useState('move');
  const [zoom, setZoom] = useState(100);
  const [textColor, setTextColor] = useState('#000000');
  const [color, setColor] = useState('#0b5cff');
  const [msg, setMsg] = useState('');
  const svg = useRef(null), stage = useRef(null), file = useRef(null), drag = useRef(null);

  const items = hist.now[side] || [];
  const item = items.find((i) => i.id === sel);
  const sides = [...new Set(['Left Side', 'Right Side', 'Front', 'Rear', ...rows.map((r) => r.side)])];
  const areaOf = (t) => rows.filter((r) => r.type === t).reduce((n, r) => n + r.w * r.h, 0);

  useEffect(() => onChange(hist.now), [hist.now]); // keeps the quote page in sync

  const commit = (now) => setHist((h) => ({ past: [...h.past, h.now].slice(-30), now, next: [] }));
  const setItems = (list) => commit({ ...hist.now, [side]: list });
  const patch = (p) => setItems(items.map((i) => (i.id === sel ? { ...i, ...p } : i)));
  const undo = () => setHist((h) => h.past.length ? { past: h.past.slice(0, -1), now: h.past[h.past.length - 1], next: [h.now, ...h.next] } : h);
  const redo = () => setHist((h) => h.next.length ? { past: [...h.past, h.now], now: h.next[0], next: h.next.slice(1) } : h);
  const add = (p) => {
    const id = Date.now();
    setItems([...items, { id, x: 500, y: 280, w: 240, h: 110, r: 0, ...p }]);
    setSel(id);
  };
  const addText = (type) => add({ type, isText: true, text: 'Your text', color: textColor, fill: color, ...(type === 'circle' && { h: 240 }) });
  const remove = () => { setItems(items.filter((i) => i.id !== sel)); setSel(null); };
  const arrange = (to) => {
    const i = items.indexOf(item);
    const list = items.filter((x) => x !== item);
    list.splice(to === 'front' ? list.length : to === 'back' ? 0 : Math.max(0, i + to), 0, item);
    setItems(list);
  };

  const point = (e) => new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current.getScreenCTM().inverse());
  const start = (e, it, kind) => {
    e.stopPropagation();
    setSel(it.id);
    svg.current.setPointerCapture(e.pointerId);
    drag.current = { it, kind, from: point(e), before: hist.now, moved: false };
  };
  const move = (e) => {
    const d = drag.current;
    if (!d) return;
    const p = point(e), { it } = d;
    const dx = p.x - it.x, dy = p.y - it.y, a = (-it.r * Math.PI) / 180;
    const next = d.kind === 'move' ? { x: it.x + p.x - d.from.x, y: it.y + p.y - d.from.y }
      : d.kind === 'rotate' ? { r: Math.round((Math.atan2(dy, dx) * 180) / Math.PI + 90) }
        : { w: Math.max(30, 2 * Math.abs(dx * Math.cos(a) - dy * Math.sin(a))), h: Math.max(20, 2 * Math.abs(dx * Math.sin(a) + dy * Math.cos(a))) };
    d.moved = true;
    setHist((h) => ({ ...h, now: { ...h.now, [side]: h.now[side].map((i) => (i.id === it.id ? { ...i, ...next } : i)) } }));
  };
  const end = () => {
    const d = drag.current;
    drag.current = null;
    if (d?.moved) setHist((h) => ({ past: [...h.past, d.before].slice(-30), now: h.now, next: [] }));
  };

  const upload = (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    if (!f.type.startsWith('image/') || f.size > 2 * 1024 * 1024) return setMsg('Choose a PNG, JPG or SVG under 2 MB.');
    const reader = new FileReader();
    reader.onload = () => add({ type: 'image', src: reader.result, w: 300, h: 200 });
    reader.readAsDataURL(f);
  };
  const save = () => {
    try { localStorage.setItem(storageKey, JSON.stringify(hist.now)); setMsg('Design saved on this device.'); }
    catch { setMsg('Could not save. The images are too large for browser storage.'); }
  };
  const load = () => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      if (!saved) return setMsg('No saved design yet.');
      commit(saved); setSel(null); setMsg('Saved design loaded.');
    } catch { setMsg('The saved design could not be read.'); }
  };

  const Btn = ({ icon, text, ...p }) => <button type="button" {...p}><i>{icon}</i>{text}</button>;

  return (
    <div className="ws" role="dialog" aria-label="Design your vehicle wrap">
      <header className="ws-top">
        <button type="button" onClick={onClose}>‹ Quote</button>
        <h2>Design your vehicle wrap</h2>
        <button type="button" onClick={save}>💾 Save design</button>
        <button type="button" onClick={load}>📂 Load design</button>
        <button type="button" onClick={() => { commit({}); setSel(null); }}>↺ Reset</button>
      </header>
      {msg && <p className="ws-msg" role="status" onClick={() => setMsg('')}>{msg} ✕</p>}

      <aside className="ws-left">
        <div className="ws-card">
          <h3>Vehicle selection</h3>
          <p>{vehicle || 'No vehicle selected'}</p>
          <button type="button" onClick={onClose}>⟳ Change vehicle</button>
        </div>
        <div className="ws-card">
          <button type="button" className="on">✏️ Design / edit</button>
          <button type="button" onClick={() => file.current.click()}>☁️ Upload design</button>
          <button type="button" onClick={load}>📂 Saved design</button>
          <input ref={file} type="file" accept="image/*" hidden onChange={upload} />
        </div>
      </aside>

      <main className="ws-main">
        <div className="ws-bar">
          {sides.map((s) => <button type="button" key={s} className={s === side ? 'on' : ''} onClick={() => { setSide(s); setSel(null); }}>{s}</button>)}
          <button type="button" onClick={undo} disabled={!hist.past.length}>↶ Undo</button>
          <button type="button" onClick={redo} disabled={!hist.next.length}>↷ Redo</button>
          <button type="button" aria-label="Zoom out" onClick={() => setZoom(Math.max(50, zoom - 25))}>−</button>
          <span>{zoom}%</span>
          <button type="button" aria-label="Zoom in" onClick={() => setZoom(Math.min(200, zoom + 25))}>+</button>
          <button type="button" aria-label="Full screen" onClick={() => stage.current.requestFullscreen?.()}>⛶</button>
        </div>
        <div className="ws-stage" ref={stage}>
          <svg ref={svg} viewBox="0 0 1000 600" style={{ width: `${zoom}%` }} onPointerDown={() => setSel(null)} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
            {VEHICLE_IMAGES[side] ? <image href={VEHICLE_IMAGES[side]} width="1000" height="600" /> : <Outline side={side} />}
            {items.map((i) => (
              <g key={i.id} transform={`translate(${i.x} ${i.y}) rotate(${i.r})`} onPointerDown={(e) => start(e, i, mode)} className="ws-item">
                <rect x={-i.w / 2} y={-i.h / 2} width={i.w} height={i.h} fill="transparent" />
                {i.src ? <image href={i.src} x={-i.w / 2} y={-i.h / 2} width={i.w} height={i.h} /> : i.type !== 'text' && <Shape type={i.type} w={i.w} h={i.h} c={i.isText ? i.fill : i.color} />}
                {i.isText && <text textAnchor="middle" dominantBaseline="central" fill={i.color} fontWeight="800" fontSize={Math.min(i.h * 0.6, (i.w * 1.5) / Math.max(1, i.text.length))}>{i.text}</text>}
                {i.id === sel && (
                  <g className="ws-sel">
                    <rect x={-i.w / 2} y={-i.h / 2} width={i.w} height={i.h} />
                    {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => <circle key={`${a}${b}`} cx={(a * i.w) / 2} cy={(b * i.h) / 2} r="12" onPointerDown={(e) => start(e, i, 'resize')} />)}
                    <circle cy={-i.h / 2 - 36} r="14" onPointerDown={(e) => start(e, i, 'rotate')} />
                  </g>
                )}
              </g>
            ))}
          </svg>
        </div>
        <div className="ws-tools">
          {[['move', '✥'], ['resize', '⛶'], ['rotate', '⟳']].map(([m, ic]) => <Btn key={m} icon={ic} text={m} className={mode === m ? 'on' : ''} onClick={() => setMode(m)} />)}
          <Btn icon="⧉" text="duplicate" disabled={!item} onClick={() => add({ ...item, id: Date.now(), x: item.x + 30, y: item.y + 30 })} />
          <Btn icon="🗑" text="delete" disabled={!item} onClick={remove} />
        </div>
      </main>

      <aside className="ws-right">
        <button type="button" className="ws-primary" onClick={() => addText('text')}>+ Add new text / graphics</button>
        <div className="ws-card">
          <h3>Text</h3>
          <div className="ws-grid four">{TEXTS.map(([t, n]) => <Btn key={t} icon={<span className={`ws-aa ${t}`}>Aa</span>} text={n} onClick={() => addText(t)} />)}</div>
          {item?.isText && <input type="text" aria-label="Edit text" maxLength="40" value={item.text} onChange={(e) => patch({ text: e.target.value })} />}
          <div className="ws-colors">
            <label>Text color <input type="color" value={item?.isText ? item.color : textColor} onChange={(e) => { setTextColor(e.target.value); if (item?.isText) patch({ color: e.target.value }); }} /></label>
          </div>
        </div>
        <div className="ws-card">
          <h3>Shapes</h3>
          <div className="ws-grid five">{SHAPES.map((s) => <Btn key={s} text={label(s)} icon={<svg viewBox="-35 -25 70 50"><Shape type={s} w={60} h={40} c="#0b1150" /></svg>} onClick={() => add({ type: s, color })} />)}</div>
          <div className="ws-colors">
            {[...COLORS, null].map((c) => {
              const pick = (v) => { setColor(v); if (item && !item.src) patch(item.isText ? { fill: v } : { color: v }); };
              return c ? <button type="button" key={c} aria-label={`Shape color ${c}`} style={{ background: c }} onClick={() => pick(c)} />
                : <input key="custom" type="color" aria-label="Custom shape color" value={color} onChange={(e) => pick(e.target.value)} />;
            })}
          </div>
        </div>
        <div className="ws-card">
          <h3>Arrange</h3>
          <div className="ws-grid four">
            {[['front', '⤒', 'Bring to front'], [1, '↑', 'Move up'], [-1, '↓', 'Move down'], ['back', '⤓', 'Send to back']].map(([to, ic, n]) => <Btn key={n} icon={ic} text={n} disabled={!item} onClick={() => arrange(to)} />)}
          </div>
        </div>
      </aside>

      <footer className="ws-quote">
        <div><h3>Quote summary</h3><span>Wrap: <b>{areaOf('Wrap')} sq ft</b></span><span>Decal: <b>{areaOf('Decal')} sq ft</b></span><span>Rate: <b>${rate} / sq ft</b></span></div>
        <p>Estimated total: <strong>${total.toLocaleString('en-US', { minimumFractionDigits: 2 })}</strong></p>
        <button type="button" className="ws-primary" onClick={() => { if (blocker) return setMsg(blocker); save(); onAdd(); setMsg('Added to cart.'); }}>🛒 Add to cart</button>
        <button type="button" onClick={() => setMsg('Quote requests are not connected yet.')}>⚡ Request quote</button>
      </footer>
    </div>
  );
};

export default WrapDesigner;