import React from 'react';
import './WrapCard.css';

const SWATCH = {
  blue: '#1d4ed8', navy: '#1e3a8a', black: '#111827', white: '#ffffff', red: '#e11d48',
  silver: '#c0c4cc', gray: '#6b7280', grey: '#6b7280', charcoal: '#4b5563', teal: '#5fd0d6',
  gold: '#d4b25a', green: '#16a34a', orange: '#f97316', yellow: '#facc15', purple: '#7c3aed', pink: '#ec4899',
};

// accepts "blue", "#1d4ed8" or { name, hex }
const toSwatch = (c) => {
  const raw = typeof c === 'string' ? c : (c && (c.hex || c.color || c.name)) || '';
  const label = typeof c === 'string' ? c : (c && (c.name || c.hex)) || '';
  const v = String(raw).trim();
  const color = /^(#|rgb|hsl)/i.test(v) ? v : SWATCH[v.toLowerCase()];
  return color ? { color, label } : null;
};

const Stars = ({ value }) => (
  <span className="wc-stars" aria-hidden="true">
    <span className="wc-stars-fill" style={{ width: `${Math.max(0, Math.min(100, (value / 5) * 100))}%` }}>★★★★★</span>
    ★★★★★
  </span>
);

const Heart = ({ filled }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z" />
  </svg>
);

const money = (n) => '$' + Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });

/**
 * product: { id, name, category, image, rating, reviewCount, price, priceUnit,
 *            coverage, coverageLabel, colors[] }
 */
const WrapCard = ({ product, wished, onToggleWish, onOpen }) => {
  const swatches = (product.colors || []).map(toSwatch).filter(Boolean);
  const shown = swatches.slice(0, 5);
  const extra = swatches.length - shown.length;
  const rating = Number(product.rating) || 0;
  const reviews = Number(product.reviewCount) || 0;

  return (
    <article className="wc">
      <button type="button" className="wc-media" onClick={() => onOpen(product.id)} aria-label={`View ${product.name}`}>
        <img src={product.image} alt="" loading="lazy" />
      </button>

      <div className="wc-body">
        <div className="wc-head">
          <h3 className="wc-title">{product.name}</h3>
          <button
            type="button" className={`wc-heart${wished ? ' on' : ''}`}
            onClick={() => onToggleWish(product.id)}
            aria-pressed={!!wished} aria-label={wished ? 'Remove from wishlist' : 'Add to wishlist'}
          >
            <Heart filled={wished} />
          </button>
        </div>

        <p className="wc-cat">{product.category}</p>

        {rating > 0 && (
          <div className="wc-rating">
            <Stars value={rating} />
            <b>{rating.toFixed(1)}</b>
            {reviews > 0 && <span>({reviews.toLocaleString('en-US')} reviews)</span>}
          </div>
        )}

        {product.coverage && (
          <p className="wc-line"><span>{product.coverageLabel || 'Coverage'}:</span> {product.coverage}</p>
        )}

        {shown.length > 0 && (
          <div className="wc-colors">
            <span>Colors:</span>
            <ul aria-label="Available colors">
              {shown.map((s, i) => (<li key={i} style={{ background: s.color }} title={s.label} />))}
              {extra > 0 && <li className="more">+{extra}</li>}
            </ul>
          </div>
        )}

        <div className="wc-foot">
          <p className="wc-price">From <b>{money(product.price)}</b> / {product.priceUnit || 'sq ft'}</p>
          <button type="button" className="wc-cta" onClick={() => onOpen(product.id)}>
            View / Order
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M12 5l7 7-7 7" /></svg>
          </button>
        </div>
      </div>
    </article>
  );
};

/* ── banner shown above the list on the Wraps tab ── */
export const WrapsPromo = ({
  leftTitle = 'Custom Vehicle Wraps', leftSub = 'Design • Print • Install',
  rightTitle = 'Premium Materials', rightSub = '3M / Avery • Long-Lasting',
}) => (
  <div className="wp">
    <div className="wp-item">
      <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M2 6h11v9H2zM13 9h4l3 3v3h-7" /><circle cx="6.5" cy="17" r="1.8" /><circle cx="16.5" cy="17" r="1.8" />
      </svg>
      <div><b>{leftTitle}</b><span>{leftSub}</span></div>
    </div>
    <div className="wp-item">
      <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="9" r="6" /><path d="M9 14l-1.5 7 4.5-2.5 4.5 2.5L15 14" /><path d="M10 9l1.5 1.5L14.5 7" />
      </svg>
      <div><b>{rightTitle}</b><span>{rightSub}</span></div>
    </div>
  </div>
);

export default WrapCard;