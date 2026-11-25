import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { primaryImageUrl } from '../../utils/productImages';
import { compressImage } from '../../utils/compressImage';
import { uploadLogo } from '../../utils/uploadLogo';
import { InteractableLogo, UploadModal, clamp } from './ApparelEditor';

const MAX_LOGO_MB = 25;
const MAX_UPLOAD_MB = 8;
const WORLD_H = 800;
const MAX_ZOOM = 4;

const readDraft = (key) => {
  try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; }
};

export default function SeatCoverEditor() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();

  const product = location.state?.product;
  const returnTo = location.state?.returnTo || '/sales/crm/seat-covers';
  const saved = location.state?.saved;               // embroidery already attached to the product page
  const areas = useMemo(() => (product && product.printAreas) || [], [product]);

  const draftKey = `seatcover-draft:${id}`;
  const [activeId, setActiveId] = useState(areas[0] ? areas[0].id : null);

  // items[areaId] = { logo: { url, preview }, design }
  const [items, setItems] = useState(() => {
    const init = {};
    const src = (saved && saved.placements) ? saved.placements : null;
    if (src) {
      src.forEach((p) => { init[p.id] = { logo: { url: p.logoUrl }, design: p.design }; });
    } else {
      const d = readDraft(draftKey);
      Object.keys(d).forEach((k) => { init[k] = { logo: { url: d[k].url }, design: d[k].design }; });
    }
    return init;
  });
  const setItem = (aid, patch) => setItems((prev) => ({ ...prev, [aid]: { ...prev[aid], ...patch } }));

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState('');
  const printAreaRef = useRef(null);
  const stageRef = useRef(null);
  const [stage, setStage] = useState({ w: 0, h: 0 });
  const [bgAspect, setBgAspect] = useState(4 / 3);
  const [zoom, setZoom] = useState(1);

  useEffect(() => { if (!product) navigate(returnTo, { replace: true }); }, [product, navigate, returnTo]);

  // keep a draft (server URLs only, never blobs)
  useEffect(() => {
    try {
      const out = {};
      Object.keys(items).forEach((k) => {
        const it = items[k];
        if (it && it.logo && it.design) out[k] = { url: it.logo.url, design: it.design };
      });
      if (Object.keys(out).length) localStorage.setItem(draftKey, JSON.stringify(out));
      else localStorage.removeItem(draftKey);
    } catch { /* storage full or blocked */ }
  }, [items, draftKey]);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return undefined;
    const measure = () => setStage({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // each placement has its own photo: reset the zoom when switching
  useEffect(() => { setZoom(1); }, [activeId]);

  const activeArea = areas.find((a) => String(a.id) === String(activeId)) || null;
  const current = (activeArea && items[activeArea.id]) || {};
  const logo = current.logo || null;
  const logoSrc = logo ? (logo.preview || logo.url) : null;
  const bgImage = activeArea && activeArea.image ? primaryImageUrl(activeArea.image) : '';

  // ── price: base embroidery fee once + extra fee for each additional placement ──
  const placed = areas.filter((a) => items[a.id] && items[a.id].logo && items[a.id].design);
  const fee = placed.length
    ? (product ? product.customFee || 0 : 0) + placed.slice(1).reduce((s, a) => s + (a.extraFee || 0), 0)
    : 0;

  // ── zoom maths (same idea as the apparel editor) ──
  const A = activeArea || { x: 0, y: 0, w: 10, h: 10 };
  const WORLD_W = WORLD_H * bgAspect;
  const paW = (A.w / 100) * WORLD_W;
  const paH = (A.h / 100) * WORLD_H;
  const paCx = (A.x / 100) * WORLD_W + paW / 2;
  const paCy = (A.y / 100) * WORLD_H + paH / 2;
  const fitAll = stage.w ? Math.min((stage.w * 0.95) / WORLD_W, (stage.h * 0.95) / WORLD_H) : 1;
  const fitPrint = stage.w ? Math.min((stage.w * 0.7) / paW, (stage.h * 0.6) / paH) : 1;
  const baseScale = Math.max(fitAll, Math.min(fitPrint, fitAll * 3));
  const minZoom = fitAll / baseScale;
  const z = clamp(zoom, minZoom, MAX_ZOOM);
  const scale = baseScale * z;
  const blend = baseScale > fitAll && scale < baseScale ? (baseScale - scale) / (baseScale - fitAll) : 0;
  const focusX = paCx + (WORLD_W / 2 - paCx) * blend;
  const focusY = paCy + (WORLD_H / 2 - paCy) * blend;
  const k = 1 / scale;
  const zoomBtn = { border: 'none', background: 'transparent', fontSize: 18, fontWeight: 700, width: 32, height: 32, cursor: 'pointer', color: '#0f172a' };

  const handleUploadFile = async (file) => {
    if (!file || uploading || !activeArea) return;
    if (file.size > MAX_LOGO_MB * 1024 * 1024) {
      alert(`Logo must be under ${MAX_LOGO_MB}MB. Yours is ${(file.size / 1024 / 1024).toFixed(1)}MB.`);
      return;
    }
    setUploading(true);
    setUploadStatus('Optimizing image…');
    let preview = null;
    try {
      const small = await compressImage(file);
      if (small.size > MAX_UPLOAD_MB * 1024 * 1024) {
        alert(`This image is still ${(small.size / 1024 / 1024).toFixed(1)}MB after optimizing. Please use a lower-resolution file.`);
        return;
      }
      preview = URL.createObjectURL(small);
      setUploadStatus('Uploading… 0%');
      const url = await uploadLogo(small, (p) => setUploadStatus(`Uploading… ${p}%`), 'seatcover');
      setItem(activeArea.id, { logo: { url, preview, name: file.name }, design: null });
      setIsModalOpen(false);
    } catch (err) {
      if (preview) URL.revokeObjectURL(preview);
      alert((err && err.message) || 'Upload failed. Please check your connection and try again.');
    } finally {
      setUploading(false);
      setUploadStatus('');
    }
  };

  const handleSave = () => {
    if (!placed.length) { alert('Upload a logo in at least one placement first.'); return; }
    const embroidery = {
      fee,
      placements: placed.map((a) => ({
        id: a.id, label: a.label, view: a.view,
        area: { x: a.x, y: a.y, w: a.w, h: a.h },
        bgImage: primaryImageUrl(a.image),            // full URL, so Review and Quantity can show it directly
        logoUrl: items[a.id].logo.url,
        design: items[a.id].design,
      })),
    };
    navigate(`/sales/crm/seat-covers/review/${id}`, {
      state: {
        product, embroidery, returnTo,
        initial: location.state && location.state.initial,
        editingCartItemId: location.state && location.state.editingCartItemId,
        initialQty: location.state && location.state.initialQty,
      },
    });
  };

  if (!product) return null;

  if (!areas.length) {
    return (
      <div style={{ padding: 40, textAlign: 'center', fontFamily: "'Inter', sans-serif" }}>
        <p>No embroidery placements have been set up for this product yet.</p>
        <button onClick={() => navigate(returnTo)} style={{ padding: '10px 20px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}>Back</button>
      </div>
    );
  }

  const sizeHint = activeArea && activeArea.maxW && activeArea.maxH
    ? `Up to ${activeArea.maxW} in wide and ${activeArea.maxH} in high` : '';

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 1000, display: 'flex', flexDirection: 'column', height: '100dvh', background: '#f1f5f9', fontFamily: "'Inter', sans-serif" }}>
      <style>{`
        .sce-nav { height: 64px; background: #fff; border-bottom: 1px solid #e2e8f0; display: flex; align-items: center; justify-content: space-between; padding: 0 16px; gap: 8px; z-index: 10; }
        .sce-title { min-width: 0; display: flex; flex-direction: column; }
        .sce-title b { font-size: 15px; color: #0f172a; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .sce-title span { font-size: 11px; color: #64748b; font-weight: 600; }
        .sce-actions { display: flex; align-items: center; gap: 10px; flex-shrink: 0; }
        .sce-actions .fee { font-weight: 800; font-size: 15px; color: #0f172a; white-space: nowrap; }
        .sce-save { background: #3a1fd8; color: #fff; border: none; padding: 10px 20px; border-radius: 10px; font-weight: 700; font-size: 14px; cursor: pointer; white-space: nowrap; }
        .sce-save:disabled { opacity: .6; cursor: wait; }
        .sce-tabs { display: flex; gap: 8px; padding: 10px 16px; background: #fff; border-bottom: 1px solid #e2e8f0; overflow-x: auto; align-items: center; }
        .sce-tab { flex: 0 0 auto; padding: 9px 20px; border-radius: 12px; border: 2px solid #d1d5db; background: #fff; font-weight: 600; font-size: 14px; color: #1f2937; cursor: pointer; display: inline-flex; gap: 8px; align-items: center; }
        .sce-tab.on { border-color: #3a1fd8; color: #3a1fd8; background: #f3f0ff; }
        .sce-tab i { width: 8px; height: 8px; border-radius: 50%; background: #22c55e; display: inline-block; }
        .sce-hint { margin-left: auto; font-size: 12px; color: #64748b; white-space: nowrap; padding-left: 12px; }
        .sce-main { flex: 1; position: relative; min-height: 0; }
        .sce-bar { position: absolute; left: 12px; bottom: 16px; z-index: 50; }
        .sce-up { border: none; background: #fff; border-radius: 12px; box-shadow: 0 4px 16px rgba(0,0,0,.12); padding: 10px 16px; font-weight: 700; font-size: 13px; color: #3a1fd8; cursor: pointer; }
        .lum-body { display: grid; grid-template-columns: 1fr 1fr; min-height: 420px; }
        .lum-dropzone { padding: 40px 24px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 16px; border-right: 1px dashed #cbd5e1; background: #fff; transition: background .2s; }
        .lum-dropzone.dragging { background: #f0f9ff; border: 2px dashed #38bdf8; }
        .lum-info { padding: 40px; display: flex; flex-direction: column; background: #f8fafc; }
        .lum-btn-primary { width: 100%; max-width: 280px; display: flex; align-items: center; justify-content: center; gap: 8px; background: #7dd3fc; color: #0c4a6e; border: none; border-radius: 8px; padding: 14px 16px; font-size: 15px; font-weight: 700; cursor: pointer; }
        .lum-btn-primary:disabled { opacity: .7; cursor: wait; }
        .lum-btn-secondary { width: 100%; max-width: 280px; display: flex; align-items: center; justify-content: center; gap: 8px; background: #fff; color: #0f172a; border: 1px solid #cbd5e1; border-radius: 8px; padding: 14px 16px; font-size: 15px; font-weight: 700; cursor: pointer; }
        @media (max-width: 640px) {
          .sce-nav { padding: 0 10px; }
          .sce-save { padding: 9px 14px; font-size: 13px; }
          .sce-hint { display: none; }
          .lum-body { grid-template-columns: 1fr; min-height: auto; }
          .lum-dropzone { border-right: none; border-bottom: 1px solid #e2e8f0; padding: 32px 20px; }
          .lum-info { padding: 20px; }
        }
      `}</style>

      <div className="sce-nav">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
          <button onClick={() => navigate(returnTo, { replace: true })} aria-label="Back" style={{ background: '#f1f5f9', border: 'none', borderRadius: '50%', width: 36, height: 36, cursor: 'pointer', fontSize: 18, flexShrink: 0 }}>←</button>
          <div className="sce-title">
            <b>{product.name}</b>
            <span>Editing {activeArea ? activeArea.label : ''}</span>
          </div>
        </div>
        <div className="sce-actions">
          <span className="fee">{fee > 0 ? `+$${fee.toFixed(2)}` : '$0.00'}</span>
          <button className="sce-save" onClick={handleSave} disabled={uploading}>Review & Next</button>
        </div>
      </div>

      <div className="sce-tabs">
        {areas.map((a) => (
          <button key={a.id} type="button" className={`sce-tab ${String(a.id) === String(activeId) ? 'on' : ''}`} onClick={() => setActiveId(a.id)}>
            {a.label}{items[a.id] && items[a.id].logo ? <i /> : null}
          </button>
        ))}
        {sizeHint && <span className="sce-hint">{sizeHint}</span>}
      </div>

      <div className="sce-main">
        <div ref={stageRef} style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: '#e2e8f0' }}>
          <div style={{ position: 'absolute', left: '50%', top: '50%', width: WORLD_W, height: WORLD_H, transformOrigin: '0 0', transform: `scale(${scale}) translate(${-focusX}px, ${-focusY}px)`, transition: 'transform .25s ease' }}>
            <img
              key={bgImage}
              src={bgImage}
              alt={activeArea ? activeArea.label : 'Seat cover'}
              draggable={false}
              onLoad={(e) => setBgAspect(e.target.naturalWidth / e.target.naturalHeight || 4 / 3)}
              style={{ width: WORLD_W, height: WORLD_H, display: 'block', maxWidth: 'none' }}
            />

            <div
              ref={printAreaRef}
              onClick={() => !logo && setIsModalOpen(true)}
              style={{
                position: 'absolute', left: `${A.x}%`, top: `${A.y}%`, width: `${A.w}%`, height: `${A.h}%`,
                boxSizing: 'border-box', border: `${2 * k}px dashed #3a1fd8`,
                background: logo ? 'rgba(58,31,216,0.06)' : 'rgba(255,255,255,0.8)',
                display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                cursor: logo ? 'default' : 'pointer', zIndex: 10,
              }}
            >
              {logo ? (
                <InteractableLogo
                  key={`${activeId}-${logoSrc}`}
                  logoSrc={logoSrc}
                  initialDesign={current.design || null}
                  parentRef={printAreaRef}
                  scale={scale}
                  onChange={(d) => setItem(activeArea.id, { design: d })}
                  onRemove={() => { setItem(activeArea.id, { logo: null, design: null }); setIsModalOpen(true); }}
                />
              ) : (
                <div style={{ transform: `scale(${k})`, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                  <span style={{ fontSize: 22 }}>⬆</span>
                  <span style={{ fontSize: 12, fontWeight: 700, color: '#0f172a', marginTop: 4, textAlign: 'center' }}>Upload design</span>
                </div>
              )}
              <div style={{ position: 'absolute', left: 0, top: '100%', marginTop: 6 * k, transform: `scale(${k})`, transformOrigin: 'left top', background: '#0f172a', color: '#fff', fontSize: 11, padding: '4px 10px', borderRadius: 99, fontWeight: 700, pointerEvents: 'none', whiteSpace: 'nowrap' }}>
                {activeArea ? activeArea.label : ''}
              </div>
            </div>
          </div>

          <div className="sce-bar">
            <button className="sce-up" onClick={() => setIsModalOpen(true)}>{logo ? 'Replace logo' : 'Upload logo'}</button>
          </div>

          <div style={{ position: 'absolute', left: '50%', bottom: 16, transform: 'translateX(-50%)', display: 'flex', alignItems: 'center', gap: 4, background: '#fff', borderRadius: 12, padding: '4px 8px', boxShadow: '0 4px 16px rgba(0,0,0,.12)', zIndex: 50 }}>
            <button style={zoomBtn} onClick={() => setZoom(Math.max(minZoom, z / 1.25))}>−</button>
            <button style={{ ...zoomBtn, width: 60, fontSize: 13 }} onClick={() => setZoom(1)} title="Reset zoom">{Math.round(z * 100)}%</button>
            <button style={zoomBtn} onClick={() => setZoom(Math.min(MAX_ZOOM, z * 1.25))}>+</button>
          </div>
        </div>
      </div>

      <UploadModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onUpload={handleUploadFile}
        uploading={uploading}
        status={uploadStatus}
      />
    </div>
  );
}