import React, { useState, useEffect, useRef, useCallback } from 'react';
import './StoreFilters.css';

/* ── icons ── */
const Svg = ({ children, size = 24, sw = 1.7 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">{children}</svg>
);
export const SeatIcon = ({ size = 28 }) => <Svg size={size}><path d="M9.5 3h-1.2A2.3 2.3 0 006 5.5l1.7 9.6A2.5 2.5 0 0010.2 17H17a2.5 2.5 0 010 5H8.5" /><path d="M9.5 3a2 2 0 011.9 1.5L13 12" /><path d="M13 12h5a2.5 2.5 0 012.2 3.6" /></Svg>;
export const BusIcon = ({ size = 28 }) => <Svg size={size}><rect x="3" y="4.5" width="18" height="12.5" rx="3" /><path d="M3 11h18M9 4.5V11M15 4.5V11" /><circle cx="7.5" cy="18.5" r="1.6" /><circle cx="16.5" cy="18.5" r="1.6" /></Svg>;
export const ShirtIcon = ({ size = 28 }) => <Svg size={size}><path d="M8.5 3L3 6l2.6 4.2L8 9v12h8V9l2.4 1.2L21 6l-5.5-3a3.6 3.6 0 01-7 0z" /></Svg>;
export const WrapIcon = ({ size = 28 }) => <Svg size={size}><ellipse cx="9" cy="9" rx="5.5" ry="3" /><circle cx="9" cy="9" r="1.2" /><path d="M3.5 9v5.5c0 1.7 2.5 3 5.5 3s5.5-1.3 5.5-3V9M14.5 8l6-2.2v5.5l-6 2.2" /></Svg>;
const SearchIcon = () => <Svg size={26} sw={2}><circle cx="11" cy="11" r="7" /><path d="M21 21l-4.3-4.3" /></Svg>;
const SlidersIcon = ({ size = 24 }) => <Svg size={size} sw={2}><path d="M21 4h-7M10 4H3M21 12h-9M8 12H3M21 20h-5M12 20H3M14 2v4M8 10v4M16 18v4" /></Svg>;

const Chev = ({ dir = 'down', size = 18 }) => (
  <Svg size={size} sw={2.4}>{dir === 'down' ? <path d="M6 9l6 6 6-6" /> : dir === 'up' ? <path d="M18 15l-6-6-6 6" /> : dir === 'left' ? <path d="M15 6l-6 6 6 6" /> : <path d="M9 6l6 6-6 6" />}</Svg>);
export { Chev as SortChevron };

/* ── horizontal row with ‹ › arrows (arrows only show when content overflows) ── */
const ScrollRow = ({ children, activeKey }) => {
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
  }, [measure]);

  // keep the selected tab in view
  useEffect(() => {
    const el = ref.current;
    const on = el && el.querySelector('[data-active="true"]');
    if (on && el.scrollWidth > el.clientWidth) {
      const left = on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2;
      el.scrollTo({ left: Math.max(0, left), behavior: 'smooth' });
    }
  }, [activeKey]);

  const go = (dir) => { const el = ref.current; if (el) el.scrollBy({ left: dir * el.clientWidth * 0.7, behavior: 'smooth' }); };

  return (
    <div className="sf-scroller">
      {st.overflow && <button type="button" className="sf-arrow" disabled={st.start} onClick={() => go(-1)} aria-label="Scroll left"><Chev dir="left" /></button>}
      <div className="sf-track" ref={ref} onScroll={measure}>{children}</div>
      {st.overflow && <button type="button" className="sf-arrow" disabled={st.end} onClick={() => go(1)} aria-label="Scroll right"><Chev dir="right" /></button>}
    </div>
  );
};

/* ── TAB BAR ── */
const TABS = [
  { id: 'all', label: 'All', Icon: SeatIcon },
  { id: 'covers', label: 'Seat Covers', Icon: SeatIcon },
  { id: 'conversions', label: 'Conversions', Icon: BusIcon },
  { id: 'apparel', label: 'Apparel', Icon: ShirtIcon },
  { id: 'wraps', label: 'Wraps', Icon: WrapIcon },
];

export const StoreTabs = ({ active, onChange }) => (
  <ScrollRow activeKey={active}>
    {TABS.map(({ id, label, Icon }) => (
      <button key={id} type="button" data-active={active === id} className={`sf-tab ${active === id ? 'on' : ''}`} onClick={() => onChange(id)}>
        <Icon size={28} />
        <span>{label}</span>
      </button>
    ))}
  </ScrollRow>
);

/* ── PROMO BANNER ── */
export const PromoBanner = () => (
  <div className="sf-banner">
    <div className="sf-banner-item">
      <SeatIcon size={38} />
      <p>Van/Bus Premium<br />Seat Covers &amp; Conversions</p>
    </div>
    <span className="sf-banner-vr" />
    <div className="sf-banner-item">
      <ShirtIcon size={38} />
      <p>Business Uniform /<br />Apparel &amp; Bus Wraps</p>
    </div>
  </div>
);

/* ── select with a custom chevron ── */
const Select = ({ value, onChange, placeholder, label, children }) => (
  <div className="sf-select">
    <select className={value ? '' : 'empty'} value={value} onChange={(e) => onChange(e.target.value)} aria-label={label || placeholder}>
      <option value="">{placeholder}</option>
      {children}
    </select>
    <Chev dir="down" size={18} />
  </div>
);

/* ── sticky "Advance Filters" bar + collapsible panel ── */
export const AdvanceFilters = ({ open, onToggle, activeCount = 0, children }) => (
  <div className="sf-adv">
    <button type="button" className="sf-adv-bar" onClick={onToggle} aria-expanded={open}>
      <SlidersIcon size={26} />
      <span>Advance Filters</span>
      {activeCount > 0 && <span className="sf-adv-count">{activeCount}</span>}
      <Chev dir={open ? 'up' : 'down'} size={18} />
    </button>
    {open && <div className="sf-adv-panel">{children}</div>}
  </div>
);

/* ── Category dropdown that switches the whole tab ── */
const CategoryTabSelect = ({ tab, onTabChange }) => (
  <div className="sf-select">
    <select value={tab} onChange={(e) => onTabChange && onTabChange(e.target.value)} aria-label="Category">
      {TABS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
    </select>
    <Chev dir="down" size={18} />
  </div>
);

export const APPAREL_TYPES = ['T-Shirts', 'Polos', 'Shirts', 'Suits', 'Jacket', 'Zippers', 'Shoes', 'Windbreaker', 'Hoodies'];

// use in ApparelSection to filter products by the selected types
export const matchesApparelType = (product, types) => {
  if (!types || types.length === 0) return true;
  const hay = `${product.name || ''} ${product.subCategory || ''}`.toLowerCase();
  return types.some((t) => hay.includes(t.toLowerCase().replace(/s$/, '')));
};

const ApparelTypeSelect = ({ options = [], applied = [], onApply }) => {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(applied);
  const [query, setQuery] = useState('');
  const rootRef = useRef(null);

  useEffect(() => { if (open) setDraft(applied); }, [open, applied]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => { if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const visible = options.filter((o) => o.name.toLowerCase().includes(query.trim().toLowerCase()));  const toggle = (o) => setDraft((d) => (d.includes(o) ? d.filter((x) => x !== o) : [...d, o]));
  const apply = () => { onApply(draft); setOpen(false); setQuery(''); };
  const clear = () => { setDraft([]); onApply([]); setOpen(false); setQuery(''); };

  const names = options.filter((o) => applied.includes(o.id)).map((o) => o.name);
  const label = applied.length === 0 ? 'Select Items' : names.length <= 2 ? names.join(', ') : `${names.length} selected`;

  return (
    <div className="sf-ms" ref={rootRef}>
      <button type="button" className={`sf-ms-trigger ${open ? 'open' : ''} ${applied.length ? 'has-value' : ''}`}
        onClick={() => setOpen((o) => !o)} aria-haspopup="listbox" aria-expanded={open}>
        <span>{label}</span>
        <Chev dir={open ? 'up' : 'down'} size={18} />
      </button>

      {open && (
        <div className="sf-ms-panel" role="listbox" aria-multiselectable="true">
          <div className="sf-ms-search">
            <SearchIcon />
            <input type="text" value={query} placeholder="Search items…" autoFocus
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }} />
          </div>
          <ul className="sf-ms-list">
            {visible.length === 0 && <li className="sf-ms-empty">No items found</li>}
            {visible.map((o) => (
                <li key={o.id}>
                <label className={`sf-ms-item ${draft.includes(o.id) ? 'checked' : ''}`}>
                  <input type="checkbox" checked={draft.includes(o.id)} onChange={() => toggle(o.id)} />
                  <span className="sf-ms-box" aria-hidden="true">
                    {draft.includes(o.id) && <Svg size={12} sw={4}><path d="M20 6L9 17l-5-5" /></Svg>}
                  </span>
                  <ShirtIcon size={22} />
                  <span>{o.name}</span>
                </label>
              </li>
            ))}
          </ul>
          <div className="sf-ms-actions">
            <button type="button" className="sf-ms-clear" onClick={clear}>Clear</button>
            <button type="button" className="sf-ms-apply" onClick={apply}>✓ Apply</button>
          </div>
        </div>
      )}
    </div>
  );
};

/* ── FILTER PANEL ── */
const StoreFilters = ({ tab, masterFilters, years = [], subCategories = [], conversionTypes = [], applied, onSearch, onTabChange }) => {  const [draft, setDraft] = useState(applied);
  useEffect(() => { setDraft(applied); }, [applied]);

  const set = (k, v) => setDraft((d) => ({ ...d, [k]: v }));
  const isConv = tab === 'conversions';
  const isWrap = tab === 'wraps';
  const isApparel = tab === 'apparel';

  const onMake = (name) => setDraft((d) => {
    const mk = masterFilters.makes.find((m) => m.name === name);
    let model = d.model;
    if (mk && model && !masterFilters.models.some((m) => m.name === model && m.makeid === mk.id)) model = '';
    return { ...d, make: name, model };
  });
  const onFrom = (v) => setDraft((d) => ({ ...d, yearFrom: v, yearTo: v && d.yearTo && +d.yearTo < +v ? v : d.yearTo }));
  const onTo = (v) => setDraft((d) => ({ ...d, yearTo: v, yearFrom: v && d.yearFrom && +d.yearFrom > +v ? v : d.yearFrom }));

  const makeObj = masterFilters.makes.find((m) => m.name === draft.make);
  const modelOption = (m) => <option key={`${m.id ?? ''}-${m.name}`} value={m.name}>{m.name}</option>;
  const modelOptions = makeObj
    ? masterFilters.models.filter((m) => m.makeid === makeObj.id).map(modelOption)
    : masterFilters.makes.map((mk) => {
        const list = masterFilters.models.filter((m) => m.makeid === mk.id);
        return list.length ? <optgroup key={mk.id} label={mk.name}>{list.map(modelOption)}</optgroup> : null;
      });


    if (isApparel) {
    return (
      <div className="sf-filters sf-apparel">
        <div className="sf-box sf-cat">
          <span className="sf-label">Category</span>
          <span className="sf-bar" />
          <CategoryTabSelect tab={tab} onTabChange={onTabChange} />
        </div>
        <div className="sf-box sf-cat sf-apparel-type">
          <span className="sf-label">Apparel Type</span>
          <span className="sf-bar" />
          <ApparelTypeSelect
             options={(masterFilters.apparelSubcategories || []).map((s) => ({ id: String(s.id), name: s.name }))}
            applied={applied.apparelTypes || []}
            onApply={(types) => onSearch({ ...draft, apparelTypes: types })}
          />
        </div>
      </div>
    );
  }

  //   // Seat Covers / All: same Category tab-switcher as the other tabs
  // if (!isConv && !isWrap) {
  //   return (
  //     <div className="sf-filters sf-apparel">
  //       <div className="sf-box sf-cat">
  //         <span className="sf-label">Category</span>
  //         <span className="sf-bar" />
  //         <CategoryTabSelect tab={tab} onTabChange={onTabChange} />
  //       </div>
  //     </div>
  //   );
  // }

  const submit = (e) => { e.preventDefault(); onSearch(draft); };

  return (
    <form className="sf-filters" onSubmit={submit}>
      <div className="sf-top">
        {/* Category */}
        <div className="sf-box sf-cat">
          <span className="sf-label">Category</span>
          <span className="sf-bar" />
          {isConv || isWrap ? (
            <CategoryTabSelect tab={tab} onTabChange={onTabChange} />
          ) : (
            <Select value={draft.category} onChange={(v) => set('category', v)} placeholder="Select Category">
              {masterFilters.categories.map((c) => <option key={c.id ?? c.name} value={c.name}>{c.name}</option>)}
            </Select>
          )}
        </div>

        {/* Year range (seat covers / all) */}
        {!isConv && !isWrap && (
          <div className="sf-box sf-year">
            <span className="sf-label">Year Range</span>
            <Select value={draft.yearFrom} onChange={onFrom} placeholder="From" label="Year from">
              {years.map((y) => <option key={y} value={y}>{y}</option>)}
            </Select>
            <span className="sf-to">to</span>
            <Select value={draft.yearTo} onChange={onTo} placeholder="To" label="Year to">
              {years.map((y) => <option key={y} value={y}>{y}</option>)}
            </Select>
          </div>
        )}
      </div>

      {/* Make / Model / Builder */}
      {!isConv && !isWrap && (
        <div className="sf-three">
          <div className="sf-box sf-card">
            <span className="sf-label">Make</span>
            <Select value={draft.make} onChange={onMake} placeholder="Select Make">
              {masterFilters.makes.map((m) => <option key={m.id ?? m.name} value={m.name}>{m.name}</option>)}
            </Select>
          </div>
          <div className="sf-box sf-card">
            <span className="sf-label">Model</span>
            <Select value={draft.model} onChange={(v) => set('model', v)} placeholder="Select Model">{modelOptions}</Select>
          </div>
          <div className="sf-box sf-card sf-builder">
            <span className="sf-label">Builder</span>
            <Select value={draft.builder} onChange={(v) => set('builder', v)} placeholder="Select Builder">
              {masterFilters.builders.map((b) => <option key={b.id ?? b.name} value={b.name}>{b.name}</option>)}
            </Select>
          </div>
        </div>
      )}

      {/* Sub-Category / Conversion Type (conversions) */}
      {isConv && (
        <div className="sf-two">
          <div className="sf-box sf-card">
            <span className="sf-label">Sub-Category</span>
            <Select value={draft.subCategory} onChange={(v) => set('subCategory', v)} placeholder="Select Sub-Category">
              {subCategories.map((s) => <option key={s} value={s}>{s}</option>)}
            </Select>
          </div>
          <div className="sf-box sf-card">
            <span className="sf-label">Conversion Type</span>
            <Select value={draft.conversionType} onChange={(v) => set('conversionType', v)} placeholder="Select Conversion Type">
              {conversionTypes.map((s) => <option key={s} value={s}>{s}</option>)}
            </Select>
          </div>
        </div>
      )}

      <div className="sf-search-wrap">
        <button type="submit" className="sf-search"><SearchIcon /> Search</button>
      </div>
    </form>
  );
};

export default StoreFilters;