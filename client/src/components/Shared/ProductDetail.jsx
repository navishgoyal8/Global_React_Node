import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { HeartIcon, CartIcon } from './Icons';
import './ProductDetail.css';
import { SEAT_COLORS as COLORS, SEAT_PATTERNS as PATTERNS } from './seatCoverOptions';
import { toSafeHtml } from '../../utils/richText';
import ContactModal from './ContactModal';

/* ── small inline icons ── */
const Svg = ({ children, size = 22, sw = 1.8 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">{children}</svg>
);
const PlayIcon = ({ size = 18 }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor"><path d="M6 4l14 8-14 8z" /></svg>;
const Chev = ({ dir = 'down', size = 16 }) => (
  <Svg size={size} sw={2.4}>{dir === 'down' ? <path d="M6 9l6 6 6-6" /> : dir === 'right' ? <path d="M9 6l6 6-6 6" /> : dir === 'left' ? <path d="M15 6l-6 6 6 6" /> : <path d="M6 15l6-6 6 6" />}</Svg>
);
const BoxIcon = () => <Svg size={42} sw={1.5}><path d="M21 8l-9-5-9 5v8l9 5 9-5z" /><path d="M3 8l9 5 9-5M12 13v8" /></Svg>;
const WrenchIcon = () => <Svg size={40} sw={1.5}><path d="M14.7 6.3a4 4 0 005 5L21 13l-8 8a2.8 2.8 0 01-4-4l8-8z" /><path d="M14.7 6.3L17 4a4 4 0 00-4 1" /></Svg>;
const ShieldIcon = () => <Svg size={26}><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" /><path d="M9 12l2 2 4-4" /></Svg>;
const LinkIcon = () => <Svg size={26}><path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 00-5.7 0l-3 3A4 4 0 0011 18.7l1-1" /></Svg>;
const SparkIcon = () => <Svg size={26}><circle cx="12" cy="12" r="3.5" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2" /></Svg>;
const SunIcon = () => <Svg size={26}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M19 5l-1.5 1.5M6.5 17.5L5 19" /></Svg>;
const PhoneIcon = () => <Svg size={20}><path d="M22 16.9v3a2 2 0 01-2.2 2 19.8 19.8 0 01-8.6-3.1 19.5 19.5 0 01-6-6A19.8 19.8 0 012.1 4.2 2 2 0 014.1 2h3a2 2 0 012 1.7c.1 1 .4 1.9.7 2.8a2 2 0 01-.5 2.1L8.1 9.9a16 16 0 006 6l1.3-1.3a2 2 0 012.1-.4c.9.3 1.8.6 2.8.7a2 2 0 011.7 2z" /></Svg>;
const DocIcon = () => <Svg size={28}><path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z" /><path d="M14 3v5h5M9 13h6M9 17h6" /></Svg>;
const TagIcon = () => <Svg size={28}><path d="M20.6 13.4l-7.2 7.2a2 2 0 01-2.8 0L3 13V3h10l7.6 7.6a2 2 0 010 2.8z" /><circle cx="7.5" cy="7.5" r="1.2" /></Svg>;
const TruckIcon = () => <Svg size={28}><path d="M1 4h13v12H1zM14 8h4l4 4v4h-8" /><circle cx="6" cy="18" r="2" /><circle cx="18" cy="18" r="2" /></Svg>;
const CalIcon = () => <Svg size={30}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></Svg>;
const ParcelIcon = () => <Svg size={30}><path d="M21 8l-9-5-9 5v8l9 5 9-5z" /><path d="M3 8l9 5 9-5M12 13v8" /></Svg>;
const CheckCircle = () => <Svg size={30}><circle cx="12" cy="12" r="9" /><path d="M8 12l3 3 5-6" /></Svg>;
const SewIcon = () => <Svg size={44} sw={1.5}><path d="M4 21h16M6 21v-4h8l3-3V6a2 2 0 00-2-2h-5v3H9" /><path d="M9 7H7M17 8h-3" /><circle cx="12" cy="12" r="1" /></Svg>;
const UploadIcon = () => <Svg size={20} sw={2}><path d="M12 16V4M7 9l5-5 5 5M4 20h16" /></Svg>;

const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');

/* Horizontal row with ‹ › arrows; arrows only appear when the content overflows */
const ScrollRow = ({ children, itemCount }) => {
  const ref = useRef(null);
  const [st, setSt] = useState({ overflow: false, start: true, end: true });

  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const next = {
      overflow: el.scrollWidth > el.clientWidth + 2,
      start: el.scrollLeft <= 2,
      end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 2,
    };
    setSt(prev => (prev.overflow === next.overflow && prev.start === next.start && prev.end === next.end ? prev : next));
  }, []);

  useEffect(() => {
    measure();
    const el = ref.current;
    let ro;
    if (el && typeof ResizeObserver !== 'undefined') { ro = new ResizeObserver(measure); ro.observe(el); }
    window.addEventListener('resize', measure);
    return () => { if (ro) ro.disconnect(); window.removeEventListener('resize', measure); };
  }, [measure, itemCount]);

  const go = (dir) => {
    const el = ref.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.7, behavior: 'smooth' });
  };

  return (
    <div className="pdx-scroller">
      {st.overflow && (
        <button type="button" className="pdx-sarrow" disabled={st.start} onClick={() => go(-1)} aria-label="Scroll left"><Chev dir="left" size={18} /></button>
      )}
      <div className="pdx-strack" ref={ref} onScroll={measure}>{children}</div>
      {st.overflow && (
        <button type="button" className="pdx-sarrow" disabled={st.end} onClick={() => go(1)} aria-label="Scroll right"><Chev dir="right" size={18} /></button>
      )}
    </div>
  );
};

const Swatch = ({ c, active, onClick }) => (
  <button
    type="button"
    aria-label={c.name}
    aria-pressed={active}
    className={`pdx-swatch ${active ? 'is-active' : ''}`}
    onClick={onClick}
    style={{ '--sw': c.hex }}
  />
);

const ProductDetail = ({
  product,
  wishlist = {},
  toggleWishlist,
  color, setColor,
  stitching, setStitching,
  pattern, setPattern,
  imageIdx, setImageIdx,
  qty = 0,
  onAdd, onUpdateQty, onBuyNow, onBack, onWatchVideo,
  shippingPerCover = 27,
  colors = COLORS,
  patterns = PATTERNS,
  showBack = true,
  embroidery, setEmbroidery, embroideryFee = 20,embroideryEnabled, onCustomize
}) => {
  const [fitOpen, setFitOpen] = useState(false);
  const [descOpen, setDescOpen] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const [canExpand, setCanExpand] = useState(false);
  const descRef = useRef(null);




  const p = product;
  const so = p.storeOptions || {};
const leatherOpts = so.leather && so.leather.length ? so.leather : colors;
const stitchOpts  = so.stitch  && so.stitch.length  ? so.stitch  : colors;
const patternOpts = so.patterns && so.patterns.length ? so.patterns : patterns;
  const gallery = p.gallery || [p.image];
  const prev = () => setImageIdx(i => (i === 0 ? gallery.length - 1 : i - 1));
  const next = () => setImageIdx(i => (i === gallery.length - 1 ? 0 : i + 1));
  const save = p.originalPrice ? p.originalPrice - p.price : 0;
  const pct = p.originalPrice ? Math.round((save / p.originalPrice) * 100) : 0;

  const unitPrice = p.price + (embroidery ? embroidery.fee : 0);

  // one control, used at the top and at the bottom
  const cartControl = (compact) =>
    qty === 0 ? (
      <button className={`pdx-btn ghost ${compact ? 'sm' : ''}`} onClick={onAdd}><CartIcon size={compact ? 20 : 22} /> Add to Cart</button>
    ) : (
      <div className={`pdx-qty ${compact ? 'sm' : ''}`}>
        <button onClick={() => onUpdateQty(-1)} aria-label="Decrease">−</button>
        <span>{qty}</span>
        <button onClick={() => onUpdateQty(1)} aria-label="Increase">+</button>
      </div>
    );


  const desc = p.detailDescription || p.listDescription || p.description || '';
  const descHtml = useMemo(() => { try { return toSafeHtml(desc) || ''; } catch { return ''; } }, [desc]);

  // show "See More" only when the text really is longer than two lines
  useEffect(() => {
    const el = descRef.current;
    if (!el) return;
    const measure = () => { if (!descOpen) setCanExpand(el.scrollHeight > el.clientHeight + 1); };
    measure();
    let ro;
    if (typeof ResizeObserver !== 'undefined') { ro = new ResizeObserver(measure); ro.observe(el); }
    window.addEventListener('resize', measure);
    return () => { if (ro) ro.disconnect(); window.removeEventListener('resize', measure); };
  }, [descHtml, desc, descOpen]);
  const liked = !!wishlist[p.id];

  return (
    <div className="pdx">
      {showBack && <button className="pdx-back" onClick={onBack}><Chev dir="left" size={16} /> Back</button>}

      <div className="pdx-layout">
        {/* ── GALLERY ── */}
        <section className="pdx-gallery">
          <div className="pdx-hero">
            <img src={gallery[imageIdx]} alt={p.name} />
            {p.badge && <span className="pdx-badge">{p.badge.text}</span>}
            <button className={`pdx-heart ${liked ? 'on' : ''}`} onClick={() => toggleWishlist(p.id)} aria-label="Wishlist"><HeartIcon filled={liked} /></button>
            {gallery.length > 1 && (
              <>
                <button className="pdx-arrow left" onClick={prev} aria-label="Previous image"><Chev dir="left" size={20} /></button>
                <button className="pdx-arrow right" onClick={next} aria-label="Next image"><Chev dir="right" size={20} /></button>
              </>
            )}
          </div>
          {gallery.length > 1 && (
            <div className="pdx-dots">
              {gallery.map((_, i) => (
                <button key={i} aria-label={`Image ${i + 1}`} className={i === imageIdx ? 'on' : ''} onClick={() => setImageIdx(i)} />
              ))}
            </div>
          )}
        </section>

        {/* ── INFO ── */}
        <section className="pdx-info">
          {/* Title + Watch Video */}
          <div className="pdx-head">
            <div className="pdx-title">
              <h1>{p.name}</h1>
              <p>Seat Cover <i>•</i> Bus &amp; Coach</p>
            </div>
            <button className="pdx-watch" onClick={onWatchVideo}><PlayIcon size={18} /> Watch Video</button>
          </div>

          {/* Prices + top Add to Cart */}
          <div className="pdx-pricerow">
            <div className="pdx-prices">
              {p.originalPrice && <s>${p.originalPrice.toFixed(2)}</s>}
              {p.originalPrice && <span className="pdx-vr" />}
              <div className="pdx-pricecol">
                <strong>${unitPrice.toFixed(2)}</strong>
                {save > 0 && <span className="pdx-save">Save ${save.toFixed(0)} ({pct}%)</span>}
              </div>
            </div>
            <div className="pdx-topcart">{cartControl(true)}</div>
          </div>

          {/* Fitment */}
          <button className="pdx-fitrow" onClick={() => setFitOpen(o => !o)} aria-expanded={fitOpen}>
            <span className="pdx-fit-label">Fitment</span>
            <span className="pdx-fit-bar" />
            <span className={`pdx-fit-text ${fitOpen ? 'open' : ''}`}>{p.fitment}</span>
            <span className={`pdx-fit-chev ${fitOpen ? 'open' : ''}`}><Chev dir="right" size={20} /></span>
          </button>

          {/* Cover color */}
          <div className="pdx-opt">
            <div className="pdx-opt-head">
              <span className="pdx-opt-title">Cover Color</span>
              <span className="pdx-opt-val">{cap(color)} (Selected)</span>
            </div>
            <ScrollRow itemCount={leatherOpts.length}>
              {leatherOpts.map(c => <Swatch key={c.name} c={c} active={color === c.name} onClick={() => setColor(c.name)} />)}
            </ScrollRow>
          </div>

          {/* Stitch color */}
          <div className="pdx-opt">
            <div className="pdx-opt-head">
              <span className="pdx-opt-title">Stitch Color</span>
              <span className="pdx-opt-val">{cap(stitching)} (Selected)</span>
            </div>
            <ScrollRow itemCount={stitchOpts.length}>
              {stitchOpts.map(c => <Swatch key={c.name} c={c} active={stitching === c.name} onClick={() => setStitching(c.name)} />)}
            </ScrollRow>
          </div>

          {/* Pattern */}
          <div className="pdx-opt last">
            <div className="pdx-opt-head">
              <span className="pdx-opt-title">Pattern</span>
              <span className="pdx-opt-val">{pattern} (Selected)</span>
            </div>
            <ScrollRow itemCount={patternOpts.length}>
              {patternOpts.map(pt => (
                <button key={pt} type="button" className={`pdx-chip ${pattern === pt ? 'on' : ''}`} onClick={() => setPattern(pt)}>{pt}</button>
              ))}
            </ScrollRow>
          </div>

          {/* Price / shipping panel */}
          <div className="pdx-panel pdx-ship">
            <div className="pdx-ship-l">
              <div className="pdx-ship-price"><b>${unitPrice.toFixed(2)}</b> / cover</div>
              <div className="pdx-ship-sub">+ ${shippingPerCover} shipping per cover</div>
            </div>
            <span className="pdx-ship-vr" />
            <div className="pdx-ship-r">
              <BoxIcon />
              <div>
                <b>½" foam backing</b>
                <span>Requires a larger box.</span>
              </div>
            </div>
          </div>


                    {/* Custom embroidery */}
          <div className={`pdx-panel pdx-emb ${embroidery ? 'has-file' : ''}`}>
            <div className="pdx-emb-head">
              <SewIcon />
              <span className="pdx-emb-vr" />
              <div className="pdx-emb-text">
                <b>Custom Embroidery</b>
                <span>Customize your backrest with your company’s logo on backrest or headrest.</span>
              </div>
              <span className="pdx-emb-fee">+${embroideryFee} / seat cover for embroidery</span>
            </div>


            {embroidery ? (
              <div className="pdx-emb-file">
                {embroidery.placements.map((pl) => (
                  <img key={pl.id} src={pl.logoUrl} alt={pl.label} title={pl.label} />
                ))}
                <span>{embroidery.placements.map((pl) => pl.label).join(' + ')}</span>
                <button type="button" onClick={onCustomize}>Edit</button>
                <button type="button" className="rm" onClick={() => setEmbroidery(null)}>Remove</button>
              </div>
            ) : (
              <button type="button" className="pdx-upload" onClick={onCustomize}>
                <UploadIcon /> Upload Design
              </button>
            )}
            
          </div>

          {/* Install panel */}
          <div className="pdx-panel pdx-install">
            <WrenchIcon />
            <div>
              <b>Install yourself with our video instructions.</b>
              <span>Or, request a Nationwide install quote (additional to seat cover purchase).</span>
            </div>
          </div>

          {/* CTAs */}
          <div className="pdx-cta">
            {cartControl(false)}
            <button className="pdx-btn solid" onClick={onBuyNow}><PlayIcon size={20} /> Buy Now</button>
          </div>

          {/* Feature strip */}
          <div className="pdx-features">
            <div><ShieldIcon /><span>Premium<br />Faux Leather</span></div>
            <div><LinkIcon /><span>Durable &amp;<br />Long Lasting</span></div>
            <div><SparkIcon /><span>Easy to Clean<br />&amp; Maintain</span></div>
            <div><SunIcon /><span>UV &amp; Weather<br />Resistant</span></div>
          </div>

          <div className="pdx-contact">
            <button onClick={() => setContactOpen(true)}><PhoneIcon /> Contact Us</button>
          </div>

          {/* Description */}
          <div className="pdx-block">
            <div className="pdx-block-icon"><DocIcon /></div>
            <div className="pdx-block-body pdx-panel pdx-desc-panel">
              <h3>Description</h3>
              <div ref={descRef} className={`pdx-desc ${descOpen ? 'open' : ''}`}>
                {descHtml
                  ? <div className="pdx-rich" dangerouslySetInnerHTML={{ __html: descHtml }} />
                  : <p>{desc}</p>}
              </div>
              {(canExpand || descOpen) && (
                <button type="button" className="pdx-more" onClick={() => setDescOpen(o => !o)}>
                  {descOpen ? 'See Less' : 'See More'} <Chev dir={descOpen ? 'up' : 'down'} size={14} />
                </button>
              )}
            </div>
          </div>

          {/* How to install */}
          <div className="pdx-block">
            <div className="pdx-block-icon"><Svg size={28}><path d="M14.7 6.3a4 4 0 005 5L21 13l-8 8a2.8 2.8 0 01-4-4l8-8z" /></Svg></div>
            <div className="pdx-block-body">
              <h3>How to Install</h3>
              <div className="pdx-steps">
                {['Remove seat from frame.', 'Remove old cover.', 'Keep velcro intact and install new covers.'].map((t, i) => (
                  <div key={i} className="pdx-step"><span className="pdx-num">{i + 1}</span>{t}</div>
                ))}
              </div>
            </div>
          </div>

          {/* Pricing */}
          <div className="pdx-block">
            <div className="pdx-block-icon"><TagIcon /></div>
            <div className="pdx-block-body">
              <h3>Pricing</h3>
              <p className="pdx-plain">We offer better pricing than competitors — and of course better quality.</p>
            </div>
          </div>

          {/* Production & shipping */}
          <div className="pdx-block">
            <div className="pdx-block-icon"><TruckIcon /></div>
            <div className="pdx-block-body">
              <h3>Production &amp; Shipping</h3>
              <div className="pdx-steps ship">
                <div className="pdx-step col"><CalIcon /><b>1–2 Weeks</b>Production</div>
                <div className="pdx-step col"><ParcelIcon /><b>3–4 Days</b>Shipping</div>
                <div className="pdx-step col"><CheckCircle /><b>Within 3 Weeks</b>Delivered</div>
              </div>
            </div>
          </div>
        </section>
      </div>

      <ContactModal open={contactOpen} onClose={() => setContactOpen(false)} productName={p.name} />
    </div>
  );
};

export default ProductDetail;