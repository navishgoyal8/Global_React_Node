import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import DesignPreview from '../../components/Apparel/DesignPreview';

const CloseIcon = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M18 6L6 18" /><path d="M6 6l12 12" />
  </svg>
);

export default function SeatCoverReview() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { state } = useLocation();
  const { product, embroidery, returnTo, initial, editingCartItemId, initialQty } = state || {};
  const placements = (embroidery && embroidery.placements) || [];
  const [approved, setApproved] = useState(false);
  const [idx, setIdx] = useState(0);

  const missing = !product || !placements.length;
  useEffect(() => {
    if (missing) navigate(returnTo || '/sales/crm/seat-covers', { replace: true });
  }, [missing, returnTo, navigate]);
  if (missing) return null;

  const current = placements[Math.min(idx, placements.length - 1)];

  const goEditor = () =>
  navigate(`/sales/crm/seat-covers/customize/${id}`, {
    state: { product, returnTo, saved: embroidery, initial, editingCartItemId, initialQty },
  });
  
  const handleContinue = () =>
    navigate(`/sales/crm/seat-covers/options/${id}`, { state });

  return (
    <div className="rv-page">
      <style>{`
        .rv-page { min-height: 100vh; min-height: 100dvh; display: grid; grid-template-columns: 1fr minmax(360px, 480px); background: #f3f3f3; font-family: 'Inter', sans-serif; color: #0f172a; }
        .rv-left { display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 32px; gap: 16px; }
        .rv-tabs { display: flex; gap: 8px; flex-wrap: wrap; justify-content: center; }
        .rv-tab { padding: 8px 18px; border-radius: 999px; border: 2px solid #cbd5e1; background: #fff; font-weight: 600; font-size: 14px; cursor: pointer; color: #0f172a; }
        .rv-tab.on { border-color: #3a1fd8; color: #3a1fd8; background: #f3f0ff; }
        .rv-right { background: #fff; padding: 32px; display: flex; flex-direction: column; position: relative; }
        .rv-close { position: absolute; top: 16px; right: 16px; background: none; border: none; cursor: pointer; color: #0f172a; padding: 8px; display: flex; }
        .rv-title { margin: 24px 0 8px; font-size: 34px; font-weight: 800; line-height: 1.1; }
        .rv-sub { margin: 0 0 20px; font-size: 16px; }
        .rv-list { margin: 0 0 24px; padding-left: 20px; display: grid; gap: 12px; font-size: 16px; }
        .rv-note { background: #eef2f9; border-radius: 16px; padding: 20px; }
        .rv-note h3 { margin: 0 0 6px; font-size: 18px; font-weight: 800; }
        .rv-note p { margin: 0; font-size: 15px; line-height: 1.5; }
        .rv-actions { margin-top: auto; padding-top: 24px; display: grid; gap: 12px; background: #fff; }
        .rv-check { display: flex; gap: 12px; align-items: flex-start; font-size: 15px; cursor: pointer; line-height: 1.4; }
        .rv-check input { width: 22px; height: 22px; flex-shrink: 0; margin: 0; cursor: pointer; }
        .rv-btn { width: 100%; padding: 16px; border-radius: 8px; font-size: 16px; font-weight: 700; cursor: pointer; }
        .rv-primary { background: #3a1fd8; color: #fff; border: none; }
        .rv-primary:disabled { opacity: .5; cursor: not-allowed; }
        .rv-secondary { background: #fff; color: #0f172a; border: 1px solid #cbd5e1; }
        @media (max-width: 900px) {
          .rv-page { grid-template-columns: 1fr; }
          .rv-left { padding: 20px 16px 8px; }
          .rv-right { padding: 20px 20px 0; }
          .rv-title { font-size: 26px; margin-top: 8px; }
          .rv-actions { position: sticky; bottom: 0; padding: 16px 0 calc(16px + env(safe-area-inset-bottom, 0px)); box-shadow: 0 -8px 16px -12px rgba(0,0,0,.15); }
        }
      `}</style>

      <div className="rv-left">
        {placements.length > 1 && (
          <div className="rv-tabs">
            {placements.map((p, i) => (
              <button key={p.id} type="button" className={`rv-tab ${i === idx ? 'on' : ''}`} onClick={() => setIdx(i)}>{p.label}</button>
            ))}
          </div>
        )}
        <DesignPreview key={current.id} bgImage={current.bgImage} area={current.area} design={current.design} logoSrc={current.logoUrl} />
      </div>

      <div className="rv-right">
        <button className="rv-close" onClick={goEditor} aria-label="Close"><CloseIcon /></button>
        <h1 className="rv-title">Review your embroidery</h1>
        <p className="rv-sub">Double-check the following details before you continue.</p>
        <ul className="rv-list">
          <li>The logo is sharp and not blurry</li>
          <li>It sits exactly where you want it{placements.length > 1 ? ' on each placement' : ''}</li>
          <li>Any text in the logo is spelled correctly</li>
        </ul>

        <div className="rv-note">
          <h3>Getting the stitching right</h3>
          <p>Our team checks every logo to make sure it can be embroidered cleanly. Next you will choose your cover options and the thread color.</p>
        </div>

        <div className="rv-actions">
          <label className="rv-check">
            <input type="checkbox" checked={approved} onChange={(e) => setApproved(e.target.checked)} />
            <span>I have authorization to use this logo, and I have reviewed and approve its placement.</span>
          </label>
          <button className="rv-btn rv-primary" disabled={!approved} onClick={handleContinue}>Continue</button>
          <button className="rv-btn rv-secondary" onClick={goEditor}>Edit my design</button>
        </div>
      </div>
    </div>
  );
}