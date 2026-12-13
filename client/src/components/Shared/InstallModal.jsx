import React, { useState } from 'react';
import './InstallModal.css';

export const INSTALL_TIERS = [[10, 150], [20, 115], [30, 105], [40, 100], [50, 80]];
export const installRate = (n) => (n >= 50 ? 80 : n >= 40 ? 100 : n >= 30 ? 105 : n >= 20 ? 115 : 150);
const tierOf = (n) => (n >= 50 ? 4 : n >= 40 ? 3 : n >= 30 ? 2 : n >= 20 ? 1 : 0);
const usd = (n) => '$' + Number(n || 0).toLocaleString('en-US');

/* Mount conditionally ({open && <InstallModal/>}) so state resets on every open.
   fixed = bundle package (cover count can't change). onApply gets { covers, perCover } or { large: true } */
const InstallModal = ({ startCount = 10, fixed = false, largeAvailable = false, largePrice = 0, onApply, onClose }) => {
  const t0 = tierOf(startCount);
  const [tier, setTier] = useState(t0);
  const [qtys, setQtys] = useState(() => INSTALL_TIERS.map(([min], i) => (i === t0 ? Math.max(startCount, min) : min)));
  const [large, setLarge] = useState(false);

  const n = large ? 57 : fixed ? startCount : qtys[tier];
  const cost = large ? largePrice : n * installRate(n);

  const adjust = (i, d) => {
    setTier(i); setLarge(false);
    setQtys((q) => {
      const lo = INSTALL_TIERS[i][0];
      const hi = i < 4 ? INSTALL_TIERS[i + 1][0] - 1 : 999;
      const c = [...q];
      c[i] = Math.max(lo, Math.min(hi, c[i] + d));
      return c;
    });
  };

  const apply = () => {
    onApply(large ? { large: true } : { covers: n, perCover: installRate(n) });
    onClose();
  };

  return (
    <div className="im-modal" onClick={onClose}>
      <div className="im-panel" onClick={(e) => e.stopPropagation()}>
        <div className="im-row im-between">
          <h2>⚒ Add Installation</h2>
          <button type="button" onClick={onClose} aria-label="Close">×</button>
        </div>
        <p>Our team comes to your doorstep and installs your covers for a tight OEM fit.</p>
        <div className="im-tint"><b>Available for 10+ seat covers only.</b></div>

        <h3>Choose Installation Option</h3>
        {INSTALL_TIERS.map(([min, rate], i) => (
          <div className="im-row im-line" key={min}>
            <input type="radio" name="im-tier" disabled={fixed} checked={!large && tier === i}
              onChange={() => { setTier(i); setLarge(false); }} />
            <b className="im-grow">{min}+ Covers</b>
            <b>${rate}/cover</b>
            <div className="im-step">
              <button type="button" disabled={fixed} onClick={() => adjust(i, -1)}>−</button>
              <b>{fixed ? (tier === i ? n : min) : qtys[i]}</b>
              <button type="button" disabled={fixed} onClick={() => adjust(i, 1)}>+</button>
            </div>
          </div>
        ))}

        {largeAvailable && (
          <label className="im-large">
            <input type="radio" name="im-tier" checked={large} onChange={() => setLarge(true)} />
            <div className="im-grow">
              <b>57-Cover + Install Package</b><br />
              <small>Includes entrance and bathroom panels with matching vinyl.</small>
            </div>
            <b>{usd(largePrice)}</b>
          </label>
        )}

        <div className="im-tint">
          <small>{large ? 'Covers + Installation' : 'Installation'} for {n} covers</small><br />
          <b className="im-money">{usd(cost)}</b>
        </div>
        <p><small>{large ? 'This replaces the existing package.' : 'Cover quantity will match your installation selection.'}</small></p>

        <div className="im-row">
          <button type="button" className="im-grow" onClick={onClose}>Cancel</button>
          <button type="button" className="im-grow im-primary" onClick={apply}>Add Installation &amp; Continue →</button>
        </div>
      </div>
    </div>
  );
};

export default InstallModal;