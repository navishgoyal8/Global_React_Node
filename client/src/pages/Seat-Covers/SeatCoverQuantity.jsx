import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import DesignPreview from '../../components/Apparel/DesignPreview';
import { SEAT_COLORS, SEAT_PATTERNS } from '../../components/Shared/seatCoverOptions';

const CART_KEY = 'seatcover_cart';
const CART_ROUTE = '/sales/crm/cart';
const SHIPPING_PER_COVER = 27;   // shown as a note only; shipping is not added to the cart price

const THREADS = [
  { name: 'Gold', hex: '#c8902e' },
  { name: 'White', hex: '#ffffff' },
  { name: 'Black', hex: '#111111' },
  { name: 'Navy', hex: '#0b1d3a' },
  { name: 'Red', hex: '#d40000' },
  { name: 'Grey', hex: '#6b7280' },
];

const money = (n) => `$${(Number(n) || 0).toFixed(2)}`;
const cap = (s) => (s ? String(s).charAt(0).toUpperCase() + String(s).slice(1) : '');

const hashOf = (obj) => {
  const s = JSON.stringify(obj);
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return Math.abs(h).toString(36);
};

export default function SeatCoverQuantity() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { state } = useLocation();
  const { product, embroidery, returnTo, initial, editingCartItemId, initialQty } = state || {};
  const placements = (embroidery && embroidery.placements) || [];
  const missing = !product || !placements.length;

  const so = (product && product.storeOptions) || {};
  const leather = so.leather && so.leather.length ? so.leather : SEAT_COLORS;
  const stitch = so.stitch && so.stitch.length ? so.stitch : SEAT_COLORS;
  const patterns = so.patterns && so.patterns.length ? so.patterns : SEAT_PATTERNS;

  const [color, setColor] = useState((initial && initial.color) || (leather[0] && leather[0].name) || 'black');
  const [stitching, setStitching] = useState((initial && initial.stitching) || (stitch[0] && stitch[0].name) || 'black');
  const [pattern, setPattern] = useState((initial && initial.pattern) || (patterns[0]) || 'Diamond');
  const savedThread = embroidery && embroidery.threadColor;
  const savedIsPreset = THREADS.some((t) => t.name === savedThread);
  const [threadChoice, setThreadChoice] = useState(savedThread ? (savedIsPreset ? savedThread : 'other') : 'Gold');
  const [customThread, setCustomThread] = useState(savedThread && !savedIsPreset ? savedThread : '');
  const [qty, setQty] = useState(String(initialQty || 1));
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    if (missing) navigate(returnTo || '/sales/crm/seat-covers', { replace: true });
  }, [missing, returnTo, navigate]);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);

  if (missing) return null;

  const current = placements[Math.min(idx, placements.length - 1)];
  const stock = Number.isFinite(product.stockQty) ? product.stockQty : null;
  const n = Math.max(0, parseInt(qty, 10) || 0);
  const fee = Number(embroidery.fee) || 0;
  const unit = Number(product.price) + fee;
  const lineTotal = Math.round(unit * n * 100) / 100;

  const isOther = threadChoice === 'other';
  const threadName = isOther ? customThread.trim() : threadChoice;
  const threadHex = (THREADS.find((t) => t.name === threadChoice) || {}).hex || null;
  const canAdd = n >= 1 && !!threadName;

  const setQtyClamped = (raw) => {
    const digits = String(raw).replace(/\D/g, '').slice(0, 4);
    if (digits === '') { setQty(''); return; }
    let v = Number(digits);
    if (stock != null && v > stock) v = stock;
    setQty(String(v));
  };
  const step = (d) => setQtyClamped(String(Math.max(1, n + d)));

  const goEditor = () =>
    navigate(`/sales/crm/seat-covers/customize/${id}`, {
      state: { product, returnTo, saved: embroidery, initial: { color, stitching, pattern }, editingCartItemId, initialQty: n },
    });

  const handleAddToCart = () => {
    if (!canAdd) return;
    const emb = { ...embroidery, threadColor: threadName, threadHex };
    const cartItemId = `${product.id}-${color}-${stitching}-${pattern}-emb${hashOf([
      placements.map((p) => [p.id, p.logoUrl, p.design]), threadName,
    ])}`;

        try {
      const cart = JSON.parse(localStorage.getItem(CART_KEY) || '[]');
      const newItem = {
        ...product, cartItemId, price: unit,
        originalPrice: product.originalPrice ? product.originalPrice + fee : null,
        selectedColor: color, selectedStitching: stitching, selectedPattern: pattern,
        embroidery: emb, qty: n,
      };
      let next;
      if (editingCartItemId && cart.some((c) => c.cartItemId === editingCartItemId)) {
        next = cart.map((c) => (c.cartItemId === editingCartItemId ? newItem : c));   // replace the line being edited
      } else if (cart.some((c) => c.cartItemId === cartItemId)) {
        next = cart.map((c) => (c.cartItemId === cartItemId ? { ...c, qty: c.qty + n } : c));
      } else {
        next = [...cart, newItem];
      }
      localStorage.setItem(CART_KEY, JSON.stringify(next));
    } catch (err) {
      console.error('Failed to save cart item', err);
      alert('Could not add to cart. Please try again.');
      return;
    }
    try { localStorage.removeItem(`seatcover-draft:${id}`); } catch { /* ignore */ }
    navigate(CART_ROUTE);
  };

  const Swatches = ({ label, items, value, onChange }) => (
    <section className="sq-opt">
      <div className="sq-opt-head"><h3>{label}</h3><span>{cap(value)} (Selected)</span></div>
      <div className="sq-swatches" role="radiogroup" aria-label={label}>
        {items.map((c) => (
          <button key={c.name} type="button" role="radio" aria-checked={value === c.name} aria-label={c.name}
            className={`sq-sw ${value === c.name ? 'on' : ''}`} style={{ '--sw': c.hex }} onClick={() => onChange(c.name)} />
        ))}
      </div>
    </section>
  );

  return (
    <div className="sq-page">
      <style>{`
        .sq-page { position: fixed; inset: 0; z-index: 1000; overflow-y: auto; overscroll-behavior: contain; display: flex; flex-direction: column; background: #fff; color: #0f172a; font-family: 'Inter', sans-serif; }
        .sq-header { display: flex; justify-content: space-between; align-items: center; padding: 20px 56px; }
        .sq-back { background: none; border: none; display: flex; align-items: center; gap: 8px; padding: 10px 4px; font-size: 16px; font-weight: 600; color: #0f172a; cursor: pointer; }
        .sq-back:hover { text-decoration: underline; }
        .sq-main { flex: 1; width: 100%; max-width: 1360px; margin: 0 auto; padding: 0 56px 40px; box-sizing: border-box; }
        .sq-title { margin: 0 0 32px; font-size: clamp(28px, 4vw, 42px); font-weight: 800; line-height: 1.1; }
        .sq-grid { display: grid; grid-template-columns: minmax(260px, 400px) minmax(0, 1fr); gap: clamp(28px, 6vw, 100px); align-items: start; }
        .sq-tabs { display: flex; gap: 8px; margin-bottom: 12px; flex-wrap: wrap; }
        .sq-tab { padding: 7px 16px; border-radius: 999px; border: 2px solid #cbd5e1; background: #fff; font-weight: 600; font-size: 13px; cursor: pointer; }
        .sq-tab.on { border-color: #3a1fd8; color: #3a1fd8; background: #f3f0ff; }
        .sq-name { margin: 0; font-size: 24px; font-weight: 700; }
        .sq-sub { margin: 4px 0 0; font-size: 14px; color: #64748b; }
        .sq-price { margin: 20px 0 2px; font-size: 26px; font-weight: 700; }
        .sq-each { margin: 0; font-size: 15px; color: #64748b; }
        .sq-opt { padding: 18px 0 8px; border-bottom: 1px solid #e8eaf0; }
        .sq-opt-head { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
        .sq-opt-head h3 { margin: 0; font-size: 17px; font-weight: 700; }
        .sq-opt-head span { font-size: 13px; color: #64748b; }
        .sq-swatches { display: flex; flex-wrap: wrap; gap: 14px; padding: 12px 4px 10px; }
        .sq-sw { width: clamp(34px, 9vw, 42px); height: clamp(34px, 9vw, 42px); border-radius: 50%; padding: 0; background: var(--sw); border: 1px solid #d1d5db; outline: 2.5px solid transparent; outline-offset: 2px; cursor: pointer; }
        .sq-sw.on { outline-color: #3a1fd8; }
        .sq-chips { display: flex; flex-wrap: wrap; gap: 10px; padding: 12px 0 10px; }
        .sq-chip { padding: 10px 20px; border-radius: 12px; border: 1.5px solid #cbd5e1; background: #fff; font-size: 14px; cursor: pointer; }
        .sq-chip.on { border: 2px solid #3a1fd8; color: #3a1fd8; font-weight: 600; padding: 9.5px 19.5px; }
        .sq-other { width: 100%; max-width: 320px; height: 46px; padding: 0 14px; border: 1px solid #94a3b8; border-radius: 10px; font-size: 15px; font-family: inherit; margin-bottom: 8px; box-sizing: border-box; }
        .sq-other:focus { outline: none; border: 2px solid #3a1fd8; padding: 0 13px; }
        .sq-hint { margin: 0 0 10px; font-size: 13px; color: #64748b; }
        .sq-qty-label { margin: 22px 0 12px; font-size: 17px; font-weight: 700; }
        .sq-qty { display: inline-flex; align-items: center; border: 2px solid #3a1fd8; border-radius: 14px; overflow: hidden; }
        .sq-qty button { width: 52px; height: 52px; border: none; background: #f3f0ff; color: #3a1fd8; font-size: 24px; font-weight: 700; cursor: pointer; }
        .sq-qty input { width: 80px; height: 52px; text-align: center; border: none; font-size: 20px; font-weight: 700; font-family: inherit; outline: none; }
        .sq-stock { margin: 8px 0 0; font-size: 14px; color: #64748b; }
        .sq-footer { position: sticky; bottom: 0; display: flex; justify-content: flex-end; align-items: center; gap: 24px; padding: 20px 56px; background: #fff; border-top: 1px solid #e2e8f0; }
        .sq-sum { text-align: right; line-height: 1.35; }
        .sq-sum b { font-size: 18px; font-weight: 600; }
        .sq-sum span { display: block; font-size: 14px; color: #475569; }
        .sq-cart { min-width: 170px; height: 58px; padding: 0 24px; font-size: 17px; font-weight: 700; border: none; border-radius: 12px; background: #3a1fd8; color: #fff; cursor: pointer; }
        .sq-cart:disabled { background: #e5e7eb; color: #9ca3af; cursor: not-allowed; }
        @media (max-width: 1000px) {
          .sq-header { padding: 16px 24px; }
          .sq-main { padding: 0 24px 32px; }
          .sq-grid { grid-template-columns: 1fr; gap: 24px; }
          .sq-footer { padding: 16px 24px calc(16px + env(safe-area-inset-bottom, 0px)); }
          .sq-sum { margin-right: auto; text-align: left; }
        }
        @media (max-width: 480px) {
          .sq-header { padding: 12px 16px; }
          .sq-main { padding: 0 16px 24px; }
          .sq-footer { flex-direction: column; align-items: stretch; gap: 12px; padding-left: 16px; padding-right: 16px; }
          .sq-sum { margin-right: 0; }
          .sq-cart { width: 100%; }
        }
      `}</style>

      <div className="sq-header">
        <button className="sq-back" onClick={goEditor}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5" /><path d="M12 19l-7-7 7-7" /></svg>
          Edit design
        </button>
      </div>

      <div className="sq-main">
        <h1 className="sq-title">Choose options and quantity</h1>

        <div className="sq-grid">
          <div>
            {placements.length > 1 && (
              <div className="sq-tabs">
                {placements.map((p, i) => (
                  <button key={p.id} type="button" className={`sq-tab ${i === idx ? 'on' : ''}`} onClick={() => setIdx(i)}>{p.label}</button>
                ))}
              </div>
            )}
            <DesignPreview key={current.id} bgImage={current.bgImage} area={current.area} design={current.design} logoSrc={current.logoUrl} maxWidth={400} maxVh={50} />
          </div>

          <div>
            <h2 className="sq-name">{product.name}</h2>
            <p className="sq-sub">Seat Cover · {placements.map((p) => p.label).join(' + ')} embroidery</p>

            <p className="sq-price">{money(unit)} <span style={{ fontSize: 16, fontWeight: 500 }}>/ cover</span></p>
            <p className="sq-each">{money(product.price)} cover + {money(fee)} embroidery · + {money(SHIPPING_PER_COVER)} shipping per cover</p>

            <Swatches label="Cover Color" items={leather} value={color} onChange={setColor} />
            <Swatches label="Stitch Color" items={stitch} value={stitching} onChange={setStitching} />

            <section className="sq-opt">
              <div className="sq-opt-head"><h3>Pattern</h3><span>{pattern} (Selected)</span></div>
              <div className="sq-chips" role="radiogroup" aria-label="Pattern">
                {patterns.map((pt) => (
                  <button key={pt} type="button" role="radio" aria-checked={pattern === pt} className={`sq-chip ${pattern === pt ? 'on' : ''}`} onClick={() => setPattern(pt)}>{pt}</button>
                ))}
              </div>
            </section>

            <section className="sq-opt">
              <div className="sq-opt-head"><h3>Embroidery Color</h3><span>{threadName || 'Choose a color'} (Selected)</span></div>
              <div className="sq-swatches" role="radiogroup" aria-label="Embroidery color">
                {THREADS.map((t) => (
                  <button key={t.name} type="button" role="radio" aria-checked={threadChoice === t.name} aria-label={t.name}
                    className={`sq-sw ${threadChoice === t.name ? 'on' : ''}`} style={{ '--sw': t.hex }} onClick={() => setThreadChoice(t.name)} />
                ))}
                <button type="button" role="radio" aria-checked={isOther} className={`sq-chip ${isOther ? 'on' : ''}`} onClick={() => setThreadChoice('other')}>Other</button>
              </div>
              {isOther && (
                <>
                  <input className="sq-other" type="text" maxLength={60} value={customThread} onChange={(e) => setCustomThread(e.target.value)} placeholder="Type the thread color, e.g. Burgundy" aria-label="Custom embroidery color" />
                  <p className="sq-hint">Enter a color name or a Pantone / thread code.</p>
                </>
              )}
            </section>

            <h3 className="sq-qty-label">Quantity</h3>
            <div className="sq-qty">
              <button type="button" aria-label="Decrease quantity" onClick={() => step(-1)}>−</button>
              <input inputMode="numeric" autoComplete="off" value={qty} onChange={(e) => setQtyClamped(e.target.value)} onBlur={() => { if (!n) setQty('1'); }} aria-label="Quantity" />
              <button type="button" aria-label="Increase quantity" onClick={() => step(1)}>+</button>
            </div>
            {stock != null && stock < 20 && <p className="sq-stock">Only {stock} left</p>}
          </div>
        </div>
      </div>

      <div className="sq-footer">
        {n > 0 && (
          <div className="sq-sum">
            <b>{money(lineTotal)} for {n} cover{n === 1 ? '' : 's'}</b>
            <span>Discounts apply at checkout</span>
          </div>
        )}
        <button className="sq-cart" disabled={!canAdd} onClick={handleAddToCart}>{editingCartItemId ? 'Update Cart' : 'Add to Cart'}</button>
      </div>
    </div>
  );
}