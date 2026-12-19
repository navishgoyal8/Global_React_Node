import React, { useState } from 'react';
import './InstallModal.css';

export const INSTALL_TIERS = [[10, 150], [20, 115], [30, 105], [40, 100], [50, 80]];
export const installRate = (n) => (n >= 50 ? 80 : n >= 40 ? 100 : n >= 30 ? 105 : n >= 20 ? 115 : 150);
const tierOf = (n) => (n >= 50 ? 4 : n >= 40 ? 3 : n >= 30 ? 2 : n >= 20 ? 1 : 0);
const usd = (n) => '$' + Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });
// shown on every installation modal; a product's own video (onWatchVideo) takes priority
const INSTALL_VIDEO_URL = 'https://www.youtube.com/watch?v=YOUR_VIDEO_ID';
const rangeLabel = (i) => (i < 4 ? `${INSTALL_TIERS[i][0]}-${INSTALL_TIERS[i + 1][0] - 1}` : `${INSTALL_TIERS[i][0]}+`);

const SeatIcon = () => (
  <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M8 3h8a2 2 0 0 1 2 2v7H6V5a2 2 0 0 1 2-2z" /><path d="M4 13h16v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-4z" /><path d="M9 19v2M15 19v2" />
  </svg>
);

/* Mount conditionally ({open && <InstallModal/>}) so state resets on every open.
   fixed = bundle package (cover count can't change).
   onApply gets { covers, perCover } or { large: true }; onRemove() is called for "No installation needed" / "Cancel Install".
   Optional: coverPrice (per cover), originalQty, embroideryFee, embroideryLabel, hasInstall, onWatchVideo */
const InstallModal = ({
  startCount = 10, fixed = false, largeAvailable = false, largePrice = 0,
  coverPrice = 0, originalQty = 1, embroideryFee = 0, embroideryLabel = '',
  hasInstall = false, onRemove, onWatchVideo, onApply, onClose,
}) => {
  const t0 = tierOf(startCount);
  const [sel, setSel] = useState(t0); // 0-4 = tier, 'large', 'none'
  const [qtys, setQtys] = useState(() => INSTALL_TIERS.map(([min], i) => (i === t0 ? Math.max(startCount, min) : min)));

  const none = sel === 'none';
  const large = sel === 'large';
  const tier = typeof sel === 'number' ? sel : t0;
  const n = large ? 57 : fixed ? startCount : qtys[tier];
  const rate = installRate(n);

  const installCost = large ? largePrice : n * rate;
  const seatCost = coverPrice * n;
  const embCost = embroideryFee * n;
  const total = large ? largePrice + embCost : seatCost + installCost + embCost;
  const showOrig = !fixed && !large && coverPrice > 0;

  const adjust = (i, d) => {
    setSel(i);
    setQtys((q) => {
      const lo = INSTALL_TIERS[i][0];
      const hi = i < 4 ? INSTALL_TIERS[i + 1][0] - 1 : 999;
      const c = [...q];
      c[i] = Math.max(lo, Math.min(hi, c[i] + d));
      return c;
    });
  };

  const cancelInstall = () => { if (onRemove) onRemove(); onClose(); };
  const apply = () => {
    if (none) { if (onRemove) onRemove(); onClose(); return; }
    onApply(large ? { large: true } : { covers: n, perCover: rate });
    onClose();
  };

    const watchVideo = () => {
    if (onWatchVideo) onWatchVideo();
    else if (INSTALL_VIDEO_URL) window.open(INSTALL_VIDEO_URL, '_blank', 'noopener');
  };

  return (
    <div className="im-modal" role="dialog" aria-modal="true" aria-label="Add installation" onClick={onClose}>
      <div className="im-panel" onClick={(e) => e.stopPropagation()}>
        <div className="im-head">
          <h2><span aria-hidden="true">⚒</span> Add Installation</h2>
          <button type="button" className="im-x" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <p className="im-lead">Our team comes to your doorstep and installs your covers for a tight OEM fit.</p>

        <div className="im-info">
          <span className="im-info-ic"><SeatIcon /></span>
          <div className="im-info-text">
            <b>Optional installation — buy with or without it.</b>
            <small>Adding installation also increases seat cover quantity.</small>
          </div>
            <button type="button" className="im-video" onClick={watchVideo}>▶ Watch Video</button>
        </div>

        <div className="im-avail">Available for 10+ seat covers only.</div>

        <h3 className="im-h3">Choose Installation Option</h3>

        <label className={`im-opt im-none${none ? ' on' : ''}`}>
          <input type="radio" name="im-tier" checked={none} onChange={() => setSel('none')} />
          <span className="im-opt-text"><b>No installation needed</b><small>(Can also select to cancel any added installation)</small></span>
        </label>

        {INSTALL_TIERS.map(([min, r], i) => (
          <label className={`im-opt im-tier${sel === i ? ' on' : ''}`} key={min}>
            <input type="radio" name="im-tier" disabled={fixed} checked={sel === i} onChange={() => setSel(i)} />
            <span className="im-opt-text"><b>{rangeLabel(i)} Covers</b><small>Min. quantity is {min}</small></span>
            <b className="im-rate">${r}/cover</b>
            <span className="im-step">
              <button type="button" disabled={fixed} onClick={(e) => { e.preventDefault(); adjust(i, -1); }} aria-label={`Fewer covers, ${rangeLabel(i)} tier`}>−</button>
              <b>{fixed ? (tier === i ? n : min) : qtys[i]}</b>
              <button type="button" disabled={fixed} onClick={(e) => { e.preventDefault(); adjust(i, 1); }} aria-label={`More covers, ${rangeLabel(i)} tier`}>+</button>
            </span>
          </label>
        ))}

        {largeAvailable && (
          <label className={`im-large${large ? ' on' : ''}`}>
            <input type="radio" name="im-tier" checked={large} onChange={() => setSel('large')} />
            <span className="im-opt-text">
              <b>57-Cover + Install Package</b>
              <small>Includes entrance and bathroom panels with matching vinyl.</small>
            </span>
            <b className="im-large-price">{usd(largePrice)}</b>
          </label>
        )}

        {!none && (
          <div className="im-sum">
            {(showOrig || hasInstall) && (
              <div className="im-sum-top">
                {showOrig ? <p className="im-orig">Original order: {originalQty} × {usd(coverPrice)}: {usd(originalQty * coverPrice)}</p> : <span />}
                {hasInstall && <button type="button" className="im-cancel" onClick={cancelInstall}>✕ Cancel Install</button>}
              </div>
            )}
            {!fixed && !large && coverPrice > 0 && (
              <>
                <p className="im-after">Seat cover qty after install: {n} × {usd(coverPrice)}: {usd(seatCost)}</p>
                <p className="im-note">Ordering {n} cover installation also changed seat cover quantity to {n}.</p>
              </>
            )}
            <div className="im-lines">
              {embroideryFee > 0 && (
                <div><span>Embroidered Logos{embroideryLabel ? ` (${embroideryLabel})` : ''}</span><span>{usd(embroideryFee)} × {n}: <b>{usd(embCost)}</b></span></div>
              )}
              {fixed && coverPrice > 0 && (
                <div><span>Seat Covers</span><span>{usd(coverPrice)} × {n}: <b>{usd(seatCost)}</b></span></div>
              )}
              <div>
                <span>{large ? '57-Cover + Install Package' : 'Seat Covers with Installation'}</span>
                <span>{large ? <b>{usd(largePrice)}</b> : <>{usd(rate)} × {n}: <b>{usd(installCost)}</b></>}</span>
              </div>
            </div>
            <div className="im-total"><span>Total with Installation ({n} Covers)</span><strong>{usd(total)}</strong></div>
          </div>
        )}

        <p className="im-foot">
          {none ? 'No installation will be added to this order.' : large ? 'This replaces the existing package.' : 'Cover quantity will match your installation selection.'}
        </p>

        <div className="im-actions">
          <button type="button" className="im-btn" onClick={onClose}>Cancel</button>
          <button type="button" className="im-btn im-primary" onClick={apply}>Choose &amp; Continue →</button>
        </div>
      </div>
    </div>
  );
};

export default InstallModal;