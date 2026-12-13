import React, { useState } from 'react';

// Cart item type letter for a Sprinter Conversion line. One 'S' item per invoice;
// the whole breakdown lives in item.sprinter so it round-trips through
// crm_invoices.items_json with no backend change.
export const SPRINTER_TYPE = 'S';

// Swap this for data from your API when the catalog exists. Shape:
// [{ category, items: [{ name, subItems: [{ name, price }] }] }]
export const DEFAULT_SPRINTER_CATALOG = [
  {
    category: 'Conversions',
    items: [
      {
        name: 'Sprinter Conversion',
        subItems: [
          { name: 'Lighted Ceiling', price: 2500 },
          { name: 'Side Panels with Blinds', price: 4500 },
          { name: '13 Executive Seats', price: 0 },
          { name: 'Front & Rear Divider with TV', price: 0 },
        ],
      },
    ],
  },
];

const num = (v) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : 0;
};
const qtyOf = (l) => Math.max(1, parseInt(l.qty, 10) || 1);
const r2 = (n) => Math.round(n * 100) / 100;
const money = (n) =>
  Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Individual total = checked lines with the price toggle ON (qty x price).
// Other total      = the manually entered figure for the lines with price OFF.
// Grand total      = individual + other. This is what becomes item.price.
export const computeSprinterTotals = (sp) => {
  const active = ((sp && sp.lines) || []).filter((l) => l.included !== false);
  const priced = active.filter((l) => l.showPrice);
  const unpriced = active.filter((l) => !l.showPrice);
  const individualTotal = r2(priced.reduce((s, l) => s + num(l.price) * qtyOf(l), 0));
  const otherTotal = r2(num(sp && sp.otherTotal));
  return {
    individualTotal,
    individualCount: priced.length,
    otherCount: unpriced.length,
    otherTotal,
    grandTotal: r2(individualTotal + otherTotal),
  };
};

const newLine = (name, price, custom = false) => ({
  id: `sl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
  name,
  included: true,
  qty: 1,
  showPrice: num(price) > 0,
  price: num(price) > 0 ? num(price) : '',
  custom,
});

const selectStyle = {
  width: '100%', padding: '9px 10px', border: '1px solid #d1d5db', borderRadius: 7,
  fontSize: 13, color: '#111827', background: '#fff', outline: 'none',
};
const labelStyle = { display: 'block', fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 5 };
const miniInput = {
  border: '1px solid #d1d5db', borderRadius: 6, padding: '6px 8px', fontSize: 13,
  fontWeight: 600, color: '#111827', outline: 'none', background: '#fff', textAlign: 'right',
};

const Toggle = ({ on, onClick, title }) => (
  <button
    type="button" role="switch" aria-checked={on} title={title} onClick={onClick}
    style={{
      width: 40, height: 22, borderRadius: 11, border: 'none', padding: 0, cursor: 'pointer',
      position: 'relative', flexShrink: 0, background: on ? '#2563eb' : '#d1d5db', transition: 'background 0.15s',
    }}
  >
    <span style={{
      position: 'absolute', top: 2, left: on ? 20 : 2, width: 18, height: 18, borderRadius: '50%',
      background: '#fff', boxShadow: '0 1px 3px rgba(0,0,0,0.25)', transition: 'left 0.15s',
    }} />
  </button>
);

const SprinterConversionPicker = ({
  cartItems,
  onChange,
  locked = false,
  lockReason = "Sprinter conversions can't be combined with a package, vehicle or wrap. Remove those first.",
  catalog = DEFAULT_SPRINTER_CATALOG,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [category, setCategory] = useState('');
  const [itemName, setItemName] = useState('');
  const [subName, setSubName] = useState('');
  const [showCustom, setShowCustom] = useState(false);
  const [customName, setCustomName] = useState('');

  const existing = cartItems.find((i) => i.type === SPRINTER_TYPE) || null;
  const sp = (existing && existing.sprinter) || { category: '', item: '', lines: [], otherTotal: 0 };
  const lines = sp.lines || [];

  const selCategory = category || sp.category || '';
  const selItem = itemName || sp.item || '';
  const categoryObj = catalog.find((c) => c.category === selCategory);
  const itemObj = categoryObj && categoryObj.items.find((i) => i.name === selItem);
  const subItems = (itemObj && itemObj.subItems) || [];

  const totals = computeSprinterTotals(sp);

  // Single write path: rebuilds the one 'S' cart item from the sprinter object
  // and keeps item.price equal to the grand total, so the invoice subtotal,
  // discounts and autosave all work without special cases.
  const commit = (nextSp) => {
    const others = cartItems.filter((i) => i.type !== SPRINTER_TYPE);
    if (!nextSp.lines || nextSp.lines.length === 0) {
      onChange(others);
      return;
    }
    const { grandTotal } = computeSprinterTotals(nextSp);
    const item = {
      ...(existing || {}),
      id: (existing && existing.id) || 'sprinter-conversion',
      itemId: (existing && existing.itemId) || 'sprinter-conversion',
      name: nextSp.item || 'Sprinter Conversion',
      description: '',
      type: SPRINTER_TYPE,
      quantity: 1,
      price: grandTotal,
      covers: '-',
      sprinter: nextSp,
    };
    onChange(existing ? cartItems.map((i) => (i.type === SPRINTER_TYPE ? item : i)) : [...cartItems, item]);
  };

  const patchLine = (id, patch) =>
    commit({ ...sp, lines: lines.map((l) => (l.id === id ? { ...l, ...patch } : l)) });

  const addSubItem = (name) => {
    if (locked || !name) return;
    setSubName('');
    if (lines.some((l) => !l.custom && l.name === name)) return;
    const sub = subItems.find((s) => s.name === name);
    commit({
      ...sp,
      category: selCategory,
      item: selItem,
      lines: [...lines, newLine(name, sub ? sub.price : 0)],
    });
  };

  const addCustom = () => {
    const name = customName.trim();
    if (locked || !name) return;
    commit({
      ...sp,
      category: selCategory || sp.category || 'Custom',
      item: selItem || sp.item || 'Sprinter Conversion',
      lines: [...lines, newLine(name, 0, true)],
    });
    setCustomName('');
    setShowCustom(false);
  };

  const deleteAll = () => {
    if (!window.confirm('Remove the whole Sprinter Conversion from this invoice?')) return;
    setCategory(''); setItemName(''); setSubName('');
    onChange(cartItems.filter((i) => i.type !== SPRINTER_TYPE));
  };

  return (
    <div className="crm-panel" style={{ margin: '0 14px 14px 14px' }}>
      <div className="panel-header" onClick={() => setCollapsed((p) => !p)}>
        <h3 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          🚐 Sprinter Conversion
          <span style={{ fontSize: 10, fontWeight: 800, background: '#ef4444', color: '#fff', padding: '2px 7px', borderRadius: 5 }}>NEW</span>
        </h3>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {existing && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); deleteAll(); }}
              style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#dc2626', borderRadius: 7, padding: '4px 10px', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
            >
              🗑 Delete All Items
            </button>
          )}
          <span className="collapse-icon" style={{ transform: collapsed ? 'rotate(180deg)' : 'rotate(0deg)' }}>^</span>
        </div>
      </div>

      <div className="panel-body" style={{ display: collapsed ? 'none' : 'block' }}>
        {locked && !existing && (
          <div style={{ fontSize: 12, color: '#dc2626', fontWeight: 600, marginBottom: 12, background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 6, padding: '8px 10px' }}>
            ⚠ {lockReason}
          </div>
        )}

        {/* Category -> Item -> Sub-item. Picking a sub-item adds it as a line. */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12, opacity: locked && !existing ? 0.5 : 1 }}>
          <div>
            <label style={labelStyle}>Category <span style={{ color: '#ef4444' }}>*</span></label>
            <select
              style={selectStyle} value={selCategory} disabled={locked && !existing}
              onChange={(e) => { setCategory(e.target.value); setItemName(''); setSubName(''); }}
            >
              <option value="">Select category</option>
              {catalog.map((c) => <option key={c.category} value={c.category}>{c.category}</option>)}
            </select>
          </div>
          <div>
            <label style={labelStyle}>Item <span style={{ color: '#ef4444' }}>*</span></label>
            <select
              style={selectStyle} value={selItem} disabled={!categoryObj || (locked && !existing)}
              onChange={(e) => { setItemName(e.target.value); setSubName(''); }}
            >
              <option value="">Select item</option>
              {(categoryObj ? categoryObj.items : []).map((i) => <option key={i.name} value={i.name}>{i.name}</option>)}
            </select>
          </div>
          <div>
            <label style={labelStyle}>Sub-item <span style={{ color: '#ef4444' }}>*</span></label>
            <select
              style={selectStyle} value={subName} disabled={!itemObj || (locked && !existing)}
              onChange={(e) => addSubItem(e.target.value)}
            >
              <option value="">Add a sub-item</option>
              {subItems.map((s) => {
                const added = lines.some((l) => !l.custom && l.name === s.name);
                return <option key={s.name} value={s.name} disabled={added}>{s.name}{added ? ' (added)' : ''}</option>;
              })}
            </select>
          </div>
        </div>

        {/* Feature list */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '18px 0 8px', gap: 8, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: '#111827' }}>Sub-item / Feature</span>
          <button
            type="button"
            onClick={() => setShowCustom((p) => !p)}
            disabled={locked && !existing}
            style={{ background: '#fff', border: '1px solid #93c5fd', color: '#2563eb', borderRadius: 7, padding: '5px 12px', fontSize: 12, fontWeight: 700, cursor: 'pointer', opacity: locked && !existing ? 0.5 : 1 }}
          >
            + Add Custom Item
          </button>
        </div>

        {showCustom && (
          <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
            <input
              type="text" autoFocus placeholder="Custom item name" value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') addCustom(); }}
              style={{ ...selectStyle, flex: 1 }}
            />
            <button type="button" className="btn-primary" onClick={addCustom} disabled={!customName.trim()}>Add</button>
          </div>
        )}

        {lines.length === 0 ? (
          <div style={{ fontSize: 13, color: '#9ca3af', fontStyle: 'italic', padding: '6px 0' }}>
            No sub-items yet. Pick one above or add a custom item.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {lines.map((l) => {
              const lineAmount = l.showPrice ? num(l.price) * qtyOf(l) : null;
              const included = l.included !== false;
              return (
                <div
                  key={l.id}
                  style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 10, padding: '10px 0', borderBottom: '1px solid #f3f4f6', opacity: included ? 1 : 0.55 }}
                >
                  <button
                    type="button" title="Delete this item"
                    onClick={() => commit({ ...sp, lines: lines.filter((x) => x.id !== l.id) })}
                    style={{ background: 'none', border: 'none', color: '#ef4444', fontSize: 16, fontWeight: 800, cursor: 'pointer', padding: 0, width: 20 }}
                  >✕</button>
                  <input
                    type="checkbox" checked={included} style={{ accentColor: '#2563eb', width: 16, height: 16 }}
                    title="Include in invoice"
                    onChange={() => patchLine(l.id, { included: !included })}
                  />
                  <span style={{ flex: '1 1 140px', minWidth: 0, fontSize: 13, fontWeight: 600, color: '#111827' }}>
                    {l.name}{l.custom && <span style={{ marginLeft: 6, fontSize: 10, color: '#6d28d9', background: '#f5f3ff', padding: '1px 6px', borderRadius: 10 }}>custom</span>}
                  </span>

                  <div style={{ display: 'inline-flex', alignItems: 'center', border: '1px solid #d1d5db', borderRadius: 6, overflow: 'hidden', background: '#fff' }}>
                    <button type="button" onClick={() => patchLine(l.id, { qty: Math.max(1, qtyOf(l) - 1) })} style={{ border: 'none', background: '#f9fafb', width: 26, height: 28, cursor: 'pointer', fontWeight: 700 }}>−</button>
                    <input
                      type="number" min="1" value={l.qty}
                      onChange={(e) => patchLine(l.id, { qty: e.target.value })}
                      onBlur={() => patchLine(l.id, { qty: qtyOf(l) })}
                      style={{ width: 38, textAlign: 'center', border: 'none', outline: 'none', fontSize: 13, fontWeight: 600, height: 28 }}
                    />
                    <button type="button" onClick={() => patchLine(l.id, { qty: qtyOf(l) + 1 })} style={{ border: 'none', background: '#f9fafb', width: 26, height: 28, cursor: 'pointer', fontWeight: 700 }}>+</button>
                  </div>

                  <Toggle
                    on={Boolean(l.showPrice)}
                    title={l.showPrice ? 'Individual price ON (counted in Individual Price Total)' : 'Individual price OFF (covered by Other Items Total)'}
                    onClick={() => patchLine(l.id, { showPrice: !l.showPrice })}
                  />
                  <div style={{ width: 92 }}>
                    {l.showPrice ? (
                      <input
                        type="number" min="0" step="0.01" placeholder="0.00" value={l.price}
                        onChange={(e) => patchLine(l.id, { price: e.target.value })}
                        style={{ ...miniInput, width: '100%' }}
                      />
                    ) : null}
                  </div>
                  <span style={{ width: 84, textAlign: 'right', fontSize: 13, fontWeight: 700, color: '#111827' }}>
                    {lineAmount != null ? `$${money(lineAmount)}` : ''}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {/* Totals */}
        {lines.length > 0 && (
          <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#f3f4f6', borderRadius: 8, padding: '10px 14px', fontSize: 13, fontWeight: 600, color: '#111827' }}>
              <span>Individual Price Total ({totals.individualCount} item{totals.individualCount === 1 ? '' : 's'})</span>
              <span style={{ fontWeight: 800 }}>${money(totals.individualTotal)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#f3f4f6', borderRadius: 8, padding: '8px 14px', fontSize: 13, fontWeight: 600, color: '#111827', gap: 10 }}>
              <span>Other Items Total ({totals.otherCount} item{totals.otherCount === 1 ? '' : 's'})</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <span style={{ fontWeight: 700 }}>$</span>
                <input
                  type="number" min="0" step="0.01" placeholder="0.00"
                  value={sp.otherTotal === 0 || sp.otherTotal == null ? '' : sp.otherTotal}
                  onChange={(e) => commit({ ...sp, otherTotal: e.target.value })}
                  title="Editable total for the items whose individual price is OFF"
                  style={{ ...miniInput, width: 110, border: '1.5px solid #bfdbfe', fontWeight: 700 }}
                />
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#dbeafe', borderRadius: 8, padding: '12px 14px', color: '#1e3a8a' }}>
              <span style={{ fontSize: 14, fontWeight: 700 }}>Grand Total (Sprinter Conversion)</span>
              <span style={{ fontSize: 20, fontWeight: 800 }}>${money(totals.grandTotal)}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default SprinterConversionPicker;