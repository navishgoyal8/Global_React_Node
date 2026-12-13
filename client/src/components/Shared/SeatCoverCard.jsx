import React, { useState } from 'react';
import './SeatCoverCard.css';

// Fallback swatch colors by name. Add your own leather names here.
const HEX = {
  black: '#050505', grey: '#cfd0d2', gray: '#cfd0d2', blue: '#1d52bd', red: '#d62236',
  white: '#ffffff', brown: '#91582a', tan: '#c8a477', beige: '#e3d3b4', navy: '#232a5c',
};
const MAX_SWATCHES = 7;
const norm = (s) => String(s || '').trim().toLowerCase();

const getColors = (product) => {
  const leather = product.storeOptions?.leather || [];
  const source = leather.length ? leather : (product.variants || []).map((v) => ({ name: v.materialColor }));
  const seen = new Map();
  source.forEach((c) => {
    const name = typeof c === 'string' ? c : c?.name;
    const key = norm(name);
    if (!key || seen.has(key)) return;
    const word = Object.keys(HEX).find((w) => key.includes(w));
    seen.set(key, { name, hex: c.hex || c.color_code || HEX[word] || '#9ca3af' });
  });
  return [...seen.values()];
};

const fitsLine = (product) => {
  const models = [...new Set((product.fitments || []).map((f) => f.model_name).filter(Boolean))];
  if (!models.length) return product.shortFitment;
  return `Fits ${models.slice(0, 3).join(', ')}${models.length > 3 ? ', & more' : ''}`;
};

export default function SeatCoverCard({ product, wished, onToggleWish, onOpen }) {
  const colors = getColors(product);
  const [picked, setPicked] = useState(null);
  const [expanded, setExpanded] = useState(false);
  const description = String(product.listDescription || '')
    .replace(/<br\s*\/?>|<\/(p|li|div)>/gi, '\n').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim();
  const selected = picked || colors[0]?.name;
  const variant = (product.variants || []).find((v) => norm(v.materialColor) === norm(selected));
  const image = variant?.image || product.image;
  const rating = Number(product.rating) || 0;
  const open = () => onOpen(product.id, selected);

  return (
    <article className="scc">
      <header className="scc-head">
        <h3>{product.name}</h3>
        <button type="button" className={`scc-heart ${wished ? 'on' : ''}`} onClick={() => onToggleWish(product.id)} aria-label="Wishlist" aria-pressed={!!wished}>
          <svg viewBox="0 0 24 24"><path d="M12 20.5 4.2 12.9a5 5 0 0 1 7.1-7.1l.7.7.7-.7a5 5 0 0 1 7.1 7.1Z" /></svg>
        </button>
        <p>Seat Cover</p>
        <p>{fitsLine(product)}</p>
        {rating > 0 && (
        <div className="scc-rating">
          <span className="scc-stars" aria-hidden="true">
            ★★★★★<span style={{ width: `${(rating / 5) * 100}%` }}>★★★★★</span>
          </span>
          <b>{rating.toFixed(1)}</b>
          <small>({product.reviewCount} Reviews)</small>
        </div>
        )}
      </header>

      <button type="button" className="scc-photo" onClick={open} aria-label={`View ${product.name}`}>
        <img src={image} alt={product.name} loading="lazy" />
      </button>

      {colors.length > 0 && (
        <div className="scc-colors">
          <span>Colors</span>
          <div>
            {colors.slice(0, MAX_SWATCHES).map((c) => (
              <button key={c.name} type="button" className={`scc-dot ${c.name === selected ? 'on' : ''}`} style={{ '--dot': c.hex }} onClick={() => setPicked(c.name)} aria-label={c.name} aria-pressed={c.name === selected} title={c.name} />
            ))}
            <button type="button" className="scc-dot scc-more" onClick={open} aria-label="More options">+</button>
          </div>
        </div>
      )}

      <p className="scc-text">Choose thread color, pattern, embroidery &amp; install.</p>
      {description && (
        <>
          {expanded && <p className="scc-text scc-desc">{description}</p>}
          <button type="button" className="scc-link" onClick={() => setExpanded((v) => !v)} aria-expanded={expanded}>
            {expanded ? 'See Less' : 'See More'} <span aria-hidden="true">{expanded ? '↑' : '→'}</span>
          </button>
        </>
      )}
      <button type="button" className="scc-cta" onClick={open}>View / Order <span aria-hidden="true">→</span></button>
    </article>
  );
}