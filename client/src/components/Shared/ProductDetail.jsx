import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { HeartIcon, CartIcon } from './Icons';
import './ProductDetailMock.css'; // the only stylesheet this component needs
import { SEAT_COLORS as COLORS, SEAT_PATTERNS as PATTERNS } from './seatCoverOptions';
import { toSafeHtml } from '../../utils/richText';
import ContactModal from './ContactModal';
import InstallModal from './InstallModal';
import { describeEmbroidery } from './embroidarySummary';

/* ── helpers ── */
const Chev = ({ dir = 'down', size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
    {dir === 'down' ? <path d="M6 9l6 6 6-6" /> : dir === 'right' ? <path d="M9 6l6 6-6 6" /> : dir === 'left' ? <path d="M15 6l-6 6 6 6" /> : <path d="M6 15l6-6 6 6" />}
  </svg>
);

const LayersIcon = () => (
  <svg className="pdm-layers" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 3l9 5-9 5-9-5 9-5zM3 12l9 5 9-5M3 16l9 5 9-5" />
  </svg>
);

const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');
const money = (n) => '$' + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const patName = (pt) => (typeof pt === 'string' ? pt : (pt && pt.name) || '');
const PACK_ICON = { single: '♧', without: '▤', with: '⚒' };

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
    <div className="pdm-scroller">
      {st.overflow && (
        <button type="button" className="pdm-arrow" disabled={st.start} onClick={() => go(-1)} aria-label="Scroll left"><Chev dir="left" size={14} /></button>
      )}
      <div className="pdm-track" ref={ref} onScroll={measure}>{children}</div>
      {st.overflow && (
        <button type="button" className="pdm-arrow" disabled={st.end} onClick={() => go(1)} aria-label="Scroll right"><Chev dir="right" size={14} /></button>
      )}
    </div>
  );
};

const Swatch = ({ c, active, onClick }) => (
  <button type="button" aria-label={c.name} title={c.name} aria-pressed={active}
    className={`pdm-dot ${active ? 'selected' : ''}`} style={{ background: c.hex }} onClick={onClick} />
);

const Stars = ({ value = 0 }) => (
  <span className="pdm-stars" style={{ '--fill': `${Math.max(0, Math.min(5, value)) / 5 * 100}%` }} aria-label={`${value} out of 5`}>★★★★★</span>
);

/*
  Optional props (anything not passed is simply hidden):
    fitments[]  fitmentIndex  onFitmentChange(i)
    packages    [{ id, title, sub, price, memberPrice, badge }]   packageId  onPackageChange(id)
    member  onMemberChange(bool)  membershipFee  onOpenBenefits
    associations[]   onInstall()   onWatchVideo()
  Cover-only sections (features, associations, delivery, customize, installation) show only when `packages` is passed,
  which Storefront does for seat covers only.
*/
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
  productionDays = 10, shippingDays = 5,
  colors = COLORS,
  patterns = PATTERNS,
  showBack = true,
  embroidery, setEmbroidery, embroideryFee = 25, embroideryEnabled, onCustomize,
  fitments = [], fitmentIndex = 0, onFitmentChange,
  packages = [], packageId, onPackageChange,
  member = false, onMemberChange, membershipFee = 345, onOpenBenefits,
  associations = [],
  install = null,
  onApplyInstall
}) => {
  const [fitOpen, setFitOpen] = useState(false);
  const [descOpen, setDescOpen] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const [installOpen, setInstallOpen] = useState(false);
  const [canExpand, setCanExpand] = useState(false);
  const [assocIdx, setAssocIdx] = useState(0);
  const descRef = useRef(null);

  const p = product;
  const so = p.storeOptions || {};
  const leatherOpts = so.leather && so.leather.length ? so.leather : colors;
  const stitchOpts = so.stitch && so.stitch.length ? so.stitch : colors;
  const patternOpts = (so.patterns && so.patterns.length ? so.patterns : patterns).map(patName).filter(Boolean);
  const gallery = p.gallery && p.gallery.length ? p.gallery : [p.image];
  const prev = () => setImageIdx(i => (i === 0 ? gallery.length - 1 : i - 1));
  const next = () => setImageIdx(i => (i === gallery.length - 1 ? 0 : i + 1));
  const save = p.originalPrice ? p.originalPrice - p.price : 0;
  const pct = p.originalPrice ? Math.round((save / p.originalPrice) * 100) : 0;
  const liked = !!wishlist[p.id];

  const hasPackages = packages.length > 0; // true only for seat covers
  const activePkg = packages.find(k => k.id === packageId) || packages[0];
  const coverCount = (activePkg && activePkg.qty) || 1;
  const isBundle = coverCount > 1;
  const basePrice = activePkg ? (member && activePkg.memberPrice != null ? activePkg.memberPrice : activePkg.price) : p.price;
  const unitPrice = basePrice + (embroidery ? embroidery.fee * coverCount : 0);

  const desc = p.detailDescription || p.listDescription || p.description || '';
  const descHtml = useMemo(() => { try { return toSafeHtml(desc) || ''; } catch { return ''; } }, [desc]);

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

  const assocVisible = associations.length
    ? associations.map((_, i) => associations[(assocIdx + i) % associations.length]).slice(0, 4)
    : [];

  const handleInstall = () => {
    if (activePkg && activePkg.install) { alert('Installation is already included in your package.'); return; }
    setInstallOpen(true);
  };

  const handleLogo = () => {
    if (embroideryEnabled && onCustomize) onCustomize();
    else setContactOpen(true);
  };

  const largePkg = packages.find(k => k.id === 'large');
  const largePrice = largePkg ? (member && largePkg.memberPrice != null ? largePkg.memberPrice : largePkg.price) : 0;
  const showAddons = hasPackages || embroideryEnabled;


  return (
    <div className="pdm">
      {showBack && <button className="pdm-back" onClick={onBack}><Chev dir="left" size={14} /> Back</button>}



      <div className="pdm-product">
        <div className="pdm-top">
          <div className="pdm-row pdm-between">
            <div className="pdm-titlebox">
              <h1>{p.name}</h1>
              <p>{hasPackages ? 'Seat Cover' : (p.category || '')}</p>
            </div>
            {onWatchVideo && <button type="button" className="pdm-video" onClick={onWatchVideo}>▷ Watch Video</button>}
          </div>

          {p.rating > 0 && (
            <div className="pdm-rating"><Stars value={p.rating} /> <b>{Number(p.rating).toFixed(1)}</b> <small>({p.reviewCount} Reviews)</small></div>
          )}

          {fitments.length > 1 ? (
            <div className="pdm-fit">
              <LayersIcon />
              <b>Fitment:</b>
              <select value={fitmentIndex} onChange={(e) => onFitmentChange && onFitmentChange(Number(e.target.value))} aria-label="Compatible vehicle">
                {fitments.map((f, i) => <option key={f + i} value={i}>{f}</option>)}
              </select>
            </div>
          ) : p.fitment ? (
            <button type="button" className="pdm-fit pdm-fit-btn" onClick={() => setFitOpen(o => !o)} aria-expanded={fitOpen}>
              <LayersIcon />
              <b>Fitment:</b>
              <span className={`pdm-fit-text ${fitOpen ? 'open' : ''}`}>{p.fitment}</span>
              <span className={`pdm-fit-chev ${fitOpen ? 'open' : ''}`}><Chev dir="right" size={16} /></span>
            </button>
          ) : null}
        </div>

        {/* ── GALLERY COLUMN ── */}
        <div className="pdm-gallery">
          <div className="pdm-hero">
            <img src={gallery[imageIdx] || gallery[0]} alt={p.name} />
            {p.badge && <span className="pdm-badge">{p.badge.text}</span>}
            {gallery.length > 1 && (
              <>
                <button type="button" className="pdm-heroarrow left" onClick={prev} aria-label="Previous image">‹</button>
                <button type="button" className="pdm-heroarrow right" onClick={next} aria-label="Next image">›</button>
              </>
            )}
          </div>

          {(gallery.length > 1 || onWatchVideo) && (
            <div className="pdm-thumbs">
              {gallery.length > 1 && gallery.slice(0, 4).map((src, i) => (
                <button key={i} type="button" aria-label={`Image ${i + 1}`} className={i === imageIdx ? 'active' : ''} onClick={() => setImageIdx(i)}>
                  <img src={src} alt="" loading="lazy" />
                </button>
              ))}
              {onWatchVideo && <button type="button" className="pdm-thumbvideo" onClick={onWatchVideo}>▷ Video</button>}
            </div>
          )}

          {hasPackages && (
            <>
              <div className="pdm-features">
                <div><span>◇</span>Premium<br />Faux Leather</div>
                <div><span>♧</span>Durable &amp;<br />Long Lasting</div>
                <div><span>✧</span>Easy to Clean<br />&amp; Maintain</div>
                <div><span>☀</span>UV &amp; Weather<br />Resistant</div>
              </div>

              {associations.length > 0 && (
                <div className="pdm-assoc">
                  <b>♧ Proud Members of Leading Associations</b>
                  <div className="pdm-row" style={{ marginTop: 8 }}>
                    <button type="button" className="pdm-arrow" onClick={() => setAssocIdx(i => (i - 1 + associations.length) % associations.length)} aria-label="Previous"><Chev dir="left" size={14} /></button>
                    <div className="pdm-assoc-track">
                      {assocVisible.map(a => <span key={a} className={`pdm-assoc-logo ${a === 'ABA' ? 'red' : ''}`}>{a}</span>)}
                    </div>
                    <button type="button" className="pdm-arrow" onClick={() => setAssocIdx(i => (i + 1) % associations.length)} aria-label="Next"><Chev dir="right" size={14} /></button>
                  </div>
                  <div className="pdm-dots">{associations.map((a, i) => <span key={a} className={i === assocIdx ? 'on' : ''} />)}</div>
                </div>
              )}

              <div className="pdm-delivery">
                <div><b>✈ {money(shippingPerCover)} shipping/cover</b><br /><small>Automatically added</small></div>
                <div><b>◷ {productionDays} days production</b><br /><small>+ ~{shippingDays} days air shipping</small></div>
                <div><b>Est. delivery:<br />~{productionDays + shippingDays} days</b></div>
              </div>
            </>
          )}
        </div>

        {/* ── INFO COLUMN ── */}
        <div className="pdm-info">


          {/* 1 · Package   2 · Pricing */}
          {hasPackages && (
            <>
              <div className="pdm-sectitle"><span className="pdm-number">1</span> Choose Package</div>
              <div className="pdm-packages" role="radiogroup" aria-label="Package">
                {packages.filter(k => !k.hidden).map(k => {
                  const on = !!activePkg && activePkg.id === k.id;
                  return (
                    <label key={k.id} className={`pdm-option pdm-package ${on ? 'on' : ''}`}>
                      <input type="radio" name="pkg" checked={on} onChange={() => onPackageChange && onPackageChange(k.id)} />
                      <span className="pdm-symbol">{k.icon || PACK_ICON[k.id] || '▤'}</span>
                      <b>{String(k.title).split(/ · | (?=\+ )/).map((t, i) => <React.Fragment key={i}>{i > 0 && <br />}{t}</React.Fragment>)}</b>
                      {k.sub && <small>{k.sub}</small>}
                      <div className="pdm-prices">
                        {money(k.price)}{k.memberPrice != null && <> · <span className="pdm-purple">{money(k.memberPrice)} Member</span></>}
                      </div>
                      {k.badge && <div className="pdm-save">{k.badge}</div>}
                    </label>
                  );
                })}
              </div>

              {activePkg && activePkg.memberPrice != null && (
                <>
                  <div className="pdm-sectitle"><span className="pdm-number">2</span> Choose Pricing</div>
                  <div className="pdm-pricing" role="radiogroup" aria-label="Pricing">
                    <label className={`pdm-option ${member ? 'on' : ''}`}>
                      <input type="radio" name="pricing" checked={member} onChange={() => onMemberChange && onMemberChange(true)} />
                      <div><b>Member Price</b><br /><span className="pdm-money">{money(activePkg.memberPrice)}</span><br /><small>+ {money(membershipFee)}/year membership</small></div>
                    </label>
                    <label className={`pdm-option ${!member ? 'on' : ''}`}>
                      <input type="radio" name="pricing" checked={!member} onChange={() => onMemberChange && onMemberChange(false)} />
                      <div><b>Non-Member Price</b><br /><span className="pdm-money ink">{money(activePkg.price)}</span></div>
                    </label>
                  </div>
                  <div className="pdm-benefits">
                    ♛ <b>Join for {money(membershipFee)}/year</b> · <b>Save {money(activePkg.price - activePkg.memberPrice)} on this {isBundle ? 'package' : 'cover'}</b>
                    {onOpenBenefits && <> · <button type="button" className="pdm-link" onClick={onOpenBenefits}>View member benefits ↗</button></>}
                  </div>
                </>
              )}
            </>
          )}

          {/* Price line for non-cover products */}
          {!hasPackages && (
            <div className="pdm-priceline">
              {p.originalPrice && <s>{money(p.originalPrice)}</s>}
              <strong>{money(unitPrice)}</strong>
              {save > 0 && <span className="pdm-savepill">Save ${save.toFixed(0)} ({pct}%)</span>}
            </div>
          )}

          {/* Customize (covers only) */}
          {hasPackages && (
            <div className="pdm-customize">
              <h3>Customize Your Covers</h3>

              <div className="pdm-sw">
                <b>Leatherette Color:<small>{cap(color)}</small></b>
                <ScrollRow itemCount={leatherOpts.length}>
                  {leatherOpts.map(c => <Swatch key={c.name} c={c} active={color === c.name} onClick={() => setColor(c.name)} />)}
                </ScrollRow>
              </div>

              <div className="pdm-sw">
                <b>Stitch Color:<small>{cap(stitching)}</small></b>
                <ScrollRow itemCount={stitchOpts.length}>
                  {stitchOpts.map(c => <Swatch key={c.name} c={c} active={stitching === c.name} onClick={() => setStitching(c.name)} />)}
                </ScrollRow>
              </div>

              <div className="pdm-sw">
                <b>Stitch Pattern:<small>{pattern}</small></b>
                <ScrollRow itemCount={patternOpts.length}>
                  {patternOpts.map(pt => (
                    <button key={pt} type="button" aria-pressed={pattern === pt} className={`pdm-pill ${pattern === pt ? 'selectedPattern' : ''}`} onClick={() => setPattern(pt)}>{pt}</button>
                  ))}
                </ScrollRow>
              </div>
            </div>
          )}

          {embroidery && (() => {
            const d = describeEmbroidery(embroidery);
            return (
              <div className="pdm-embfile">
                {d.thumbs.map(t => <img key={t.key} src={t.src} alt={t.alt} title={t.alt} />)}
                <span>{d.kind}: {d.labels} · +{money(embroidery.fee)}/cover</span>
                <button type="button" onClick={onCustomize}>Edit</button>
                <button type="button" className="rm" onClick={() => setEmbroidery(null)}>Remove</button>
              </div>
            );
          })()}

          {install && !(activePkg && activePkg.install) && (
            <div className="pdm-embfile">
              <span>⚒ Installation · {install.covers} covers · {money(install.perCover)}/cover</span>
              <button type="button" onClick={handleInstall}>Edit</button>
              <button type="button" className="rm" onClick={() => onApplyInstall && onApplyInstall(null)}>Remove</button>
            </div>
          )}

          {/* Buy row */}
          <div className="pdm-buy">
            {qty > 0 && (
              <div className="pdm-step">
                <button type="button" onClick={() => onUpdateQty(-1)} aria-label="Decrease">−</button>
                <b>{qty}</b>
                <button type="button" onClick={() => onUpdateQty(1)} aria-label="Increase">+</button>
              </div>
            )}
            {qty === 0
              ? <button type="button" className="pdm-primary" onClick={onAdd}><CartIcon size={20} /> Add to Cart</button>
              : (
                <button type="button" className={`pdm-primary${hasPackages ? ' has-sub' : ''}`} onClick={onBuyNow}>
                  <span className="pdm-buy-main">Buy Now →</span>
                  {hasPackages && <small className="pdm-buy-sub">Without Install &amp; Embroidery</small>}
                </button>
              )}
            <button type="button" className={`pdm-outline pdm-heart ${liked ? 'on' : ''}`} onClick={() => toggleWishlist(p.id)} aria-label="Wishlist" aria-pressed={liked}>
              <HeartIcon filled={liked} />
            </button>
          </div>

          {/* Add-ons */}
          {showAddons && (
            <div className="pdm-addons">
              {(hasPackages || embroideryEnabled) && (
                <button type="button" onClick={handleLogo}>
                  ⇧ Add Logo
                  <small>For Embroidery · {money(embroideryFee)}/cover</small>
                </button>
              )}
              {hasPackages && (
                <button type="button" onClick={handleInstall}>
                  ⚒ Add Installation
                  <small>Nationwide service · 10+ covers</small>
                </button>
              )}
            </div>
          )}

          <div className="pdm-contact">
            <button type="button" onClick={() => setContactOpen(true)}>☎ Contact Us</button>
          </div>

          {/* Description */}
          <div className="pdm-block">
            <h3>Description</h3>
            <div ref={descRef} className={`pdm-desc ${descOpen ? 'open' : ''}`}>
              {descHtml ? <div className="pdm-rich" dangerouslySetInnerHTML={{ __html: descHtml }} /> : <p>{desc}</p>}
            </div>
            {(canExpand || descOpen) && (
              <button type="button" className="pdm-more" onClick={() => setDescOpen(o => !o)}>
                {descOpen ? 'See Less' : 'See More'} <Chev dir={descOpen ? 'up' : 'down'} size={14} />
              </button>
            )}
          </div>

          {/* How to install (covers only) */}
          {hasPackages && (
            <div className="pdm-block">
              <h3>How to Install</h3>
              <div className="pdm-steps">
                {['Remove seat from frame.', 'Remove old cover.', 'Keep velcro intact and install new covers.'].map((t, i) => (
                  <div key={i} className="pdm-stepcard"><span className="pdm-stepnum">{i + 1}</span>{t}</div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <ContactModal open={contactOpen} onClose={() => setContactOpen(false)} productName={p.name} />

      {installOpen && (
        <InstallModal
          startCount={isBundle ? coverCount : Math.max(10, (install && install.covers) || 10)}
          fixed={isBundle}
          largeAvailable={!!largePkg}
          largePrice={largePrice}
          coverPrice={basePrice / coverCount}
          originalQty={install ? 1 : Math.max(1, qty)}
          embroideryFee={embroidery ? embroidery.fee : 0}
          embroideryLabel={embroidery ? describeEmbroidery(embroidery).labels : ''}
          hasInstall={!!install}
          onRemove={() => onApplyInstall && onApplyInstall(null)}
          onWatchVideo={onWatchVideo}
          onClose={() => setInstallOpen(false)}
          onApply={(c) => { if (c.large) onPackageChange && onPackageChange('large'); else onApplyInstall && onApplyInstall(c); }}
        />
      )}
    </div>
  );
};

export default ProductDetail;