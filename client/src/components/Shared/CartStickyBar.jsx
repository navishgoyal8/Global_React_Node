import React, { useState } from 'react';
import { describeEmbroidery } from './embroidarySummary';
import './CartStickyBar.css';

const usd = (n) => '$' + Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });

const CartStickyBar = ({ cart, cartCount, cartTotal, membershipFee, onViewCart, onClose, onUploadLogo, onInstall, onJoin, onQty }) => {
  const [panel, setPanel] = useState(null); // 'emb' | 'install' | null
  const last = cart[cart.length - 1];
  if (!last) return null;

  const isCover = last.pkgPrice != null;
  const perItem = last.coversCount || 1;
  const covers = isCover ? perItem * last.qty : last.qty;
  const isPackage = perItem > 1;
  const emb = last.embroidery ? describeEmbroidery(last.embroidery) : null;

  const unit = isCover && last.member && last.pkgMemberPrice != null ? last.pkgMemberPrice : last.pkgPrice;
  const base = isCover ? unit * last.qty : 0;
  const installRate = last.installPerCover || 0;
  const install = installRate * covers;
  const embFee = last.embroidery?.fee || 0;
  const embTotal = embFee * covers;

  const savings = cart.reduce((t, i) =>
    i.pkgMemberPrice != null ? t + (i.pkgPrice - i.pkgMemberPrice) * i.qty : t, 0);
  const member = cart.some((i) => i.member);
  const toggle = (name) => setPanel((p) => (p === name ? null : name));

  const rows = [];
  if (isCover) {
    rows.push(['Base', base, !isPackage && `${usd(unit)} × ${covers}`]);
    if (install > 0) rows.push(['Install', install, `${usd(installRate)} × ${covers}`]);
    else if (last.installIncluded) rows.push(['Install', 'Included']);
    if (embTotal > 0) rows.push(['Embroidery', embTotal, `${usd(embFee)} × ${covers}`]);
  }

  return (
    <aside className="cbar" aria-label="Your cart">
      <div className="cbar-head">
        <h2>Your Cart ({cartCount} Item{cartCount === 1 ? '' : 's'}) · {usd(cartTotal)}</h2>
        <div className="cbar-qty" aria-label="Quantity of the last added item">
          <button type="button" onClick={() => onQty && onQty(last, -1)} disabled={last.qty <= 1} aria-label="Decrease quantity">−</button>
          <span>{last.qty}</span>
          <button type="button" onClick={() => onQty && onQty(last, 1)} aria-label="Increase quantity">+</button>
        </div>
        <button type="button" className="cbar-close" onClick={onClose} aria-label="Close cart bar">×</button>
      </div>

      <div className="cbar-body">
        <div className="cbar-product">
          <img src={last.image} alt="" />
          <div className="cbar-info">
            <b>{last.name}</b>
            <span>
              {covers} {isCover ? (covers === 1 ? 'cover' : 'covers') : (covers === 1 ? 'item' : 'items')}
              {isCover && ` · ${last.member ? 'Member' : 'Non-Member'} Price`}
            </span>
          </div>
          <div className="cbar-price">
            <strong>{usd(last.price * last.qty)}</strong>
            {rows.map(([label, value, math]) => (
              <span key={label}>
                {label}: <b>{typeof value === 'number' ? usd(value) : value}</b>
                {math ? ` (${math})` : ''}
              </span>
            ))}
          </div>
        </div>

        <div className={`cbar-actions ${isCover ? '' : 'single'}`}>
          {isCover && (emb ? (
            <div className="cbar-tile logo">
              <i className="cbar-check">✓</i>
              <div>
                <b><em>{covers} Embroidered {covers === 1 ? 'Logo' : 'Logos'} Added</em></b>
                <p>
                  <button type="button" onClick={() => toggle('emb')}>{panel === 'emb' ? 'Hide' : 'View'}</button>
                  <button type="button" onClick={() => onUploadLogo(last)}>Edit</button>
                </p>
              </div>
            </div>
          ) : (
            <button type="button" className="cbar-tile logo" onClick={() => onUploadLogo(last)}>
              <div>
                <b>Upload Your Logo</b>
                <small className="cbar-note">Not mandatory / continue to check out &amp; self install.</small>
              </div>
            </button>
          ))}

          {isCover && (last.installIncluded ? (
            <div className="cbar-tile install">
              <i className="cbar-check">✓</i>
              <div>
                <b>{covers} Seat Cover Installation Added</b>
                <p>
                  <button type="button" onClick={() => toggle('install')}>{panel === 'install' ? 'Hide' : 'View'}</button>
                  {installRate > 0 && <button type="button" onClick={() => onInstall(last)}>Edit</button>}
                </p>
              </div>
            </div>
          ) : (
            <button type="button" className="cbar-tile install" onClick={() => onInstall(last)}>
              <div>
                <b>+ Add Installation</b>
                <small>Not mandatory</small>
                <small className="cbar-note">Continue to check out &amp; self install.</small>
              </div>
            </button>
          ))}

          <button type="button" className="cbar-tile go" onClick={onViewCart}>
            <div><b>Continue to Cart</b><small>(Checkout) →</small></div>
          </button>
        </div>
      </div>

      {panel === 'emb' && emb && (
        <div className="cbar-panel">
          {emb.areas.map((a) => (
            <figure key={a.key}>
              {a.logoUrl && <img src={a.logoUrl} alt={`${a.label} logo`} />}
              {a.textUrl && <img src={a.textUrl} alt={`${a.label} text`} />}
              <figcaption>{a.label}</figcaption>
            </figure>
          ))}
        </div>
      )}
      {panel === 'install' && last.installIncluded && (
        <div className="cbar-panel">
          {install > 0
            ? `Installation for ${covers} covers at ${usd(installRate)} each: ${usd(install)}`
            : `Installation for ${covers} covers is included in your package.`}
        </div>
      )}

      {savings > 0 && (
        <div className="cbar-saving">
          {member ? (
            <div><b>✓ Membership savings: {usd(savings)}</b><span>{usd(membershipFee)} annual membership added</span></div>
          ) : (
            <>
              <b>♛ Save {usd(savings)} with membership</b>
              <button type="button" onClick={onJoin}>Join &amp; Save</button>
            </>
          )}
        </div>
      )}
    </aside>
  );
};

export default CartStickyBar;