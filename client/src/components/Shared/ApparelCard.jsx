import React, { useState } from 'react';
import './SeatCoverCard.css';

const MAX_SWATCHES = 7;

export default function ApparelCard({ product, media, wished, onToggleWish, onOpen }) {
  const [expanded, setExpanded] = useState(false);
  const colors = product.colorList || [];
  const rating = Number(product.rating) || 0;
  const description = String(product.listDescription || '')
    .replace(/<br\s*\/?>|<\/(p|li|div)>/gi, '\n').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim();

  return (
    <article className="scc">
      <header className="scc-head">
        <h3>{product.name}</h3>
        <button type="button" className={`scc-heart ${wished ? 'on' : ''}`} onClick={() => onToggleWish(product.id)} aria-label="Wishlist" aria-pressed={wished}>
          <svg viewBox="0 0 24 24"><path d="M12 20.5 4.2 12.9a5 5 0 0 1 7.1-7.1l.7.7.7-.7a5 5 0 0 1 7.1 7.1Z" /></svg>
        </button>
        <p>Apparel</p>
        {product.brand && <p>{product.brand}</p>}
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

      <button type="button" className="scc-photo apc-photo" onClick={onOpen} aria-label={`View ${product.name}`}>
        {media}
      </button>

      {colors.length > 0 && (
        <div className="scc-colors">
          <span>Colors</span>
          <div>
            {colors.slice(0, MAX_SWATCHES).map((c, i) => (
              <span key={`${c.name}-${i}`} className="scc-dot" style={{ '--dot': c.hex }} title={c.name} />
            ))}
            <button type="button" className="scc-dot scc-more" onClick={onOpen} aria-label="More options">+</button>
          </div>
        </div>
      )}

      <p className="scc-text">Choose color, size &amp; your logo.</p>
      {description && (
        <>
          {expanded && <p className="scc-text scc-desc">{description}</p>}
          <button type="button" className="scc-link" onClick={() => setExpanded((v) => !v)} aria-expanded={expanded}>
            {expanded ? 'See Less' : 'See More'} <span aria-hidden="true">{expanded ? '↑' : '→'}</span>
          </button>
        </>
      )}

      <div className="apc-price">
        <b>${product.price.toFixed(2)}</b>
        {product.originalPrice && <s>${product.originalPrice.toFixed(2)}</s>}
      </div>
      <button type="button" className="scc-cta" onClick={onOpen}>View / Order <span aria-hidden="true">→</span></button>
    </article>
  );
}