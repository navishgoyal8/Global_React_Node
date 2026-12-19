import React, { useState } from 'react';
import './CartCoverItem.css';

const COLORS = { White: '#ffffff', Black: '#000000', Blue: '#0f8bff', Red: '#f5121f', Green: '#1fbf3a', Yellow: '#ffe326' };
const FONTS = { sans: 'Italic Sans', block: 'Block', serif: 'Serif', script: 'Script', mono: 'Typewriter' };
const usd = (n) => '$' + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// price of one cart line unit (same formula as the storefront)
export const linePrice = (i) => {
  const n = i.coversCount || 1;
  const unit = i.member && i.pkgMemberPrice != null ? i.pkgMemberPrice : i.pkgPrice;
  return unit + ((i.embroidery?.fee || 0) + (i.installPerCover || 0)) * n;
};

// one entry per placement area, holding its logo and/or text
const groupByArea = (emb) => {
  const map = new Map();
  (emb?.placements || []).forEach((p) => {
    const key = p.areaId ?? p.id;
    if (!map.has(key)) map.set(key, { key, label: p.label, bg: p.bgImage, layers: [] });
    map.get(key).layers.push(p);
  });
  return [...map.values()];
};

// the first placement carries the base fee, the others their own extra fee
const areaCosts = (item, groups) => {
  const extra = (g) => Number(item.printAreas?.find((a) => a.id === g.key)?.extraFee) || 0;
  const rest = groups.slice(1).reduce((s, g) => s + extra(g), 0);
  return groups.map((g, i) => (i === 0 ? (Number(item.embroidery.fee) || 0) - rest : extra(g)));
};

// seat photo with logo and text drawn on top
const Picture = ({ group }) => (
  <span className="cc-pic">
    <img src={group.bg} alt={group.label} />
    {group.layers.map((l) => {
      const a = l.area || {};
      const d = l.design || { left: 0, top: 0, width: 100, height: 100 };
      return (
        <span key={l.id} style={{ position: 'absolute', left: `${a.x}%`, top: `${a.y}%`, width: `${a.w}%`, height: `${a.h}%` }}>
          <span style={{ position: 'absolute', overflow: 'hidden', left: `${d.left}%`, top: `${d.top}%`, width: `${d.width}%`, height: `${d.height}%`, transform: `rotate(${d.rot || 0}deg)` }}>
            <img src={l.logoUrl} alt="" style={{ position: 'absolute', maxWidth: 'none', left: `${d.imgLeft || 0}%`, top: `${d.imgTop || 0}%`, width: `${d.imgW ?? 100}%`, height: `${d.imgH ?? 100}%` }} />
          </span>
        </span>
      );
    })}
  </span>
);

const TextRows = ({ layer }) => [1, 2].filter((n) => layer[`row${n}`]?.trim()).map((n) => {
  const st = layer.styles?.[n] || {};
  const color = st.color || layer.color || 'White';
  return (
    <div className="cc-text" key={n}>
      <b>“{layer[`row${n}`]}”</b>
      <span><i style={{ background: COLORS[color] || color }} />{color}</span>
      <span>{FONTS[st.font] || FONTS.sans}</span>
      <span>Size {st.size || 100}%</span>
    </div>
  );
});

export default function CartCoverItem({ item, onQty, onRemove, onEdit, onOpen = () => {}, readOnly = false }) {
  const [view, setView] = useState(null);
  const groups = groupByArea(item.embroidery);
  const costs = groups.length ? areaCosts(item, groups) : [];
  const n = item.coversCount || 1;
  const covers = n * item.qty;
  const fee = Number(item.embroidery?.fee) || 0;
  const install = Number(item.installPerCover) || 0;
  const coverUnit = item.pkgPrice != null
    ? (item.member && item.pkgMemberPrice != null ? item.pkgMemberPrice : item.pkgPrice)
    : item.price - (fee + install) * n;
  const attrs = [['Leather', item.selectedColor], ['Stitch', item.selectedStitching], ['Pattern', item.selectedPattern], ['Vehicle', item.selectedFitment]].filter(([, v]) => v);

  return (
    <div className="cc">
      <div className="cc-head">
        <button type="button" className="cc-thumb" onClick={() => (groups.length ? setView(groups[0]) : onOpen())} aria-label="Preview">
          {groups.length ? <Picture group={groups[0]} /> : <img src={item.image} alt={item.name} />}
        </button>
        <div className="cc-title">
          <h3 onClick={onOpen}>{item.name}</h3>
          <p>{item.packageTitle || 'Seat Cover'}<em className={item.member ? 'mem' : ''}>{item.member ? 'Member price' : 'Non-member price'}</em></p>
          <ul>{attrs.map(([k, v]) => <li key={k}>{k}: <b>{v}</b></li>)}</ul>
        </div>
      </div>

      {groups.map((g, i) => (
        <div className="cc-emb" key={g.key}>
          <div className="cc-emb-head">
            <b>Embroidery: {g.label}</b>
            <span>{usd(costs[i])}/cover</span>
            <button type="button" onClick={() => setView(g)}>Preview</button>
          </div>
          {g.layers.map((l) => (l.type === 'text'
            ? <TextRows key={l.id} layer={l} />
            : <div className="cc-logo" key={l.id}><img src={l.logoUrl} alt="Your logo" /><span>Custom logo</span></div>))}
        </div>
      ))}

      <dl className="cc-costs">
        <div><dt>Seat cover{n > 1 ? ' package' : ''} <small>{usd(coverUnit)} × {item.qty}</small></dt><dd>{usd(coverUnit * item.qty)}</dd></div>
        {fee > 0 && <div><dt>Embroidery <small>{usd(fee)} × {covers}</small></dt><dd>{usd(fee * covers)}</dd></div>}
        {install > 0 && <div><dt>Installation <small>{usd(install)} × {covers}</small></dt><dd>{usd(install * covers)}</dd></div>}
        {install === 0 && item.installIncluded && <div><dt>Installation</dt><dd>Included</dd></div>}
        <div className="cc-total"><dt>Item total</dt><dd>{usd(item.price * item.qty)}</dd></div>
      </dl>

      {!readOnly && (
        <div className="cc-actions">
          <div className="cart-qty-control">
            <button className="qty-btn" onClick={() => onQty(-1)} aria-label="Decrease">−</button>
            <span className="qty-value">{item.qty}</span>
            <button className="qty-btn" onClick={() => onQty(1)} aria-label="Increase">+</button>
          </div>
          <button type="button" className="action-btn" onClick={onEdit}>{groups.length ? 'Edit design' : 'Edit options'}</button>
          <button type="button" className="action-btn delete" onClick={onRemove}>Delete</button>
        </div>
      )}

      {view && (
        <div className="cc-modal" role="dialog" aria-modal="true" onClick={() => setView(null)}>
          <div onClick={(e) => e.stopPropagation()}>
            <header><b>{view.label}</b><button type="button" onClick={() => setView(null)} aria-label="Close">✕</button></header>
            <Picture group={view} />
          </div>
        </div>
      )}
    </div>
  );
}

export function MembershipRow({ fee, onRemove }) {
  return (
    <div className="cart-item-row cc-member">
      <span className="cc-crown" aria-hidden="true">♛</span>
      <div><b>Annual membership</b><p>Member pricing applied to your seat covers</p></div>
      <strong>{usd(fee)}<small>per year</small></strong>
      <button type="button" className="action-btn delete" onClick={onRemove}>Remove</button>
    </div>
  );
}