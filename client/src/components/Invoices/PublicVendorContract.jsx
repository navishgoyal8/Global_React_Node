import React, { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { API_BASE_URL } from '../../config';

// Public vendor-facing page, opened from the SMS/email link: /vendor-agreement/:token
// The server must return ONLY vendor-safe data (no customer name, no customer prices).

const money = (n) => `$${(Number(n) || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
const num = (n) => (Number(n) || 0).toLocaleString('en-US');
const fmtDate = (d) => {
    if (!d) return '';
    const x = new Date(`${String(d).slice(0, 10)}T00:00:00`);
    return isNaN(x) ? String(d) : x.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

const DEFAULT_TERMS = [
    {
        key: 'nc', icon: '🤝', title: 'Non-Circumvention', summary: 'No direct sales to the introduced customer for 7 years.',
        body: 'The Vendor agrees not to solicit, quote or sell directly to the customer introduced by Global Customs, or to any affiliate of that customer, for a period of seven (7) years from the contract date.'
    },
    {
        key: 'ins', icon: '🛡', title: 'Insurance', summary: 'Commercial GL ($1M/$2M) + Workers’ Comp; Global Customs as Additional Insured.',
        body: 'The Vendor maintains commercial general liability insurance of at least $1,000,000 per occurrence and $2,000,000 aggregate, plus workers’ compensation, and names Global Customs as an Additional Insured. A certificate must be provided before work begins.'
    },
    {
        key: 'ind', icon: '⚖️', title: 'Indemnification', summary: 'Indemnify and hold Global Customs harmless from all claims.',
        body: 'The Vendor shall indemnify, defend and hold harmless Global Customs from any claim, loss or damage arising from the Vendor’s work, workmanship or personnel.'
    },
    {
        key: 'war', icon: '🏅', title: 'Warranty', summary: '24-Month warranty on materials and installation.',
        body: 'The Vendor warrants materials and installation for twenty-four (24) months and will correct defects at its own cost.'
    },
    {
        key: 'oth', icon: '⚙️', title: 'Other', summary: '3M-approved materials, experienced crew, and scheduled completion.',
        body: 'Only 3M-approved materials are used, installed by an experienced crew, and the work is completed on the agreed schedule.'
    },
];

const SignaturePad = ({ value, onChange, disabled }) => {
    const ref = useRef(null);
    const drawing = useRef(false);

    const pos = (e) => {
        const r = ref.current.getBoundingClientRect();
        return { x: ((e.clientX - r.left) / r.width) * ref.current.width, y: ((e.clientY - r.top) / r.height) * ref.current.height };
    };
    const start = (e) => {
        if (disabled) return;
        drawing.current = true;
        const c = ref.current.getContext('2d');
        const { x, y } = pos(e);
        c.lineWidth = 3; c.lineCap = 'round'; c.strokeStyle = '#1e3a8a';
        c.beginPath(); c.moveTo(x, y);
        ref.current.setPointerCapture(e.pointerId);
    };
    const move = (e) => {
        if (!drawing.current) return;
        const c = ref.current.getContext('2d');
        const { x, y } = pos(e);
        c.lineTo(x, y); c.stroke();
    };
    const end = () => {
        if (!drawing.current) return;
        drawing.current = false;
        onChange(ref.current.toDataURL('image/png'));
    };
    const clear = () => {
        ref.current.getContext('2d').clearRect(0, 0, ref.current.width, ref.current.height);
        onChange('');
    };

    return (
        <div>
            <canvas
                ref={ref} width={600} height={180}
                onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerLeave={end}
                style={{ width: '100%', height: 90, background: '#fff', border: '1.5px dashed #93c5fd', borderRadius: 8, touchAction: 'none' }}
            />
            {!disabled && (
                <button type="button" onClick={clear} style={{ background: 'none', border: 'none', color: '#2563eb', fontSize: 12, fontWeight: 600, cursor: 'pointer', padding: '4px 0' }}>
                    {value ? 'Clear & redraw' : 'Sign above with finger or mouse'}
                </button>
            )}
        </div>
    );
};

const PublicVendorContract = () => {
    const { token } = useParams();
    const [c, setC] = useState(null);
    const [error, setError] = useState('');
    const [openTerm, setOpenTerm] = useState(null);
    const [name, setName] = useState('');
    const [sig, setSig] = useState('');
    const [agree, setAgree] = useState(false);
    const [busy, setBusy] = useState(false);
    const [done, setDone] = useState(false);

    useEffect(() => {
        fetch(`${API_BASE_URL}/vendor-contracts/public/${token}`)
            .then((r) => r.json())
            .then((j) => {
                if (!j.success) throw new Error(j.message || 'Contract not found');
                setC(j.contract);
                setName(j.contract.vendor?.contact || '');
                if (j.contract.status === 'signed') setDone(true);
            })
            .catch((e) => setError(e.message));
    }, [token]);

    if (error) return <div style={{ padding: 40, textAlign: 'center', color: '#b91c1c' }}>{error}</div>;
    if (!c) return <div style={{ padding: 40, textAlign: 'center', color: '#6b7280' }}>Loading agreement…</div>;

    const buses = c.buses || [];
    const totalArea = c.totalArea ?? buses.reduce((s, b) => s + (b.qty || 0) * (b.sqftPerBus || 0), 0);
    const totalBuses = buses.reduce((s, b) => s + (Number(b.qty) || 0), 0);
    const terms = c.terms?.length ? c.terms : DEFAULT_TERMS;
    const signed = done || c.status === 'signed';
    const vSigned = c.vendorSigned || {};
    const canSign = name.trim() && sig && agree && !busy;

    const accept = async () => {
        setBusy(true);
        try {
            const res = await fetch(`${API_BASE_URL}/vendor-contracts/public/${token}/sign`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name: name.trim(), signatureData: sig }),
            });
            const j = await res.json();
            if (!res.ok || !j.success) throw new Error(j.message || 'Could not sign');
            setC((p) => ({ ...p, status: 'signed', vendorSigned: { name: name.trim(), signatureData: sig, date: new Date().toISOString() } }));
            setDone(true);
        } catch (e) { alert(`❌ ${e.message}`); } finally { setBusy(false); }
    };

    const card = { background: '#fff', border: '1px solid #dbe4f0', borderRadius: 12, padding: 14, marginBottom: 12 };
    const head = { fontSize: 14, fontWeight: 800, color: '#fff', background: 'linear-gradient(90deg,#1e3a8a,#2563eb)', padding: '10px 14px', borderRadius: '10px 10px 0 0', display: 'flex', alignItems: 'center', gap: 8 };

    return (
        <div style={{ background: '#eef2f7', minHeight: '100vh', padding: 12, fontFamily: "'Inter', -apple-system, sans-serif" }}>
            <div style={{ maxWidth: 480, margin: '0 auto' }}>

                {/* TITLE */}
                <div style={{ ...card, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                    <div style={{ fontWeight: 900, fontSize: 18, color: '#1e3a8a', lineHeight: 1.1 }}>
                        Global<br />Customs<div style={{ fontSize: 9, fontWeight: 600, color: '#6b7280' }}>Wraps · Upholstery · Apparel</div>
                    </div>
                    <div style={{ background: '#1e3a8a', color: '#fff', borderRadius: 10, padding: '8px 12px', textAlign: 'center' }}>
                        <div style={{ fontWeight: 800, fontSize: 14 }}>Vendor Installation Agreement</div>
                        <div style={{ fontSize: 11, opacity: 0.85 }}>Wrap · Install · Non-Circumvention</div>
                    </div>
                </div>

                {/* PARTIES */}
                <div style={{ ...card, display: 'grid', gridTemplateColumns: '1.3fr 1.3fr 1fr', gap: 8, fontSize: 12 }}>
                    <div><div style={{ color: '#6b7280', fontWeight: 700 }}>Vendor</div><b>{c.vendor?.company}</b><div style={{ color: '#6b7280' }}>Contact: {c.vendor?.contact}</div></div>
                    <div><div style={{ color: '#6b7280', fontWeight: 700 }}>Contracting Party</div><b>{c.party || 'Global Customs'}</b></div>
                    <div><div style={{ color: '#6b7280', fontWeight: 700 }}>Date</div><b>{fmtDate(c.contractDate)}</b></div>
                </div>

                {/* SCOPE */}
                <div style={{ marginBottom: 12 }}>
                    <div style={head}>🚌 Project Scope – {totalBuses} Bus{totalBuses === 1 ? '' : 'es'}</div>
                    <div style={{ ...card, borderRadius: '0 0 12px 12px', marginBottom: 0 }}>
                        {buses.map((b, i) => (
                            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0', borderBottom: i < buses.length - 1 ? '1px solid #eef2f7' : 'none' }}>
                                {b.imageUrl ? <img src={b.imageUrl} alt="" style={{ width: 70, height: 34, objectFit: 'contain' }} /> : <div style={{ width: 70, textAlign: 'center', fontSize: 22 }}>🚌</div>}
                                <div style={{ fontWeight: 800, fontSize: 13, width: 48 }}>{b.label || `Bus ${i + 1}`}</div>
                                <div style={{ flex: 1, fontSize: 12, color: '#374151' }}>
                                    Qty: {b.qty} · {num(b.sqftPerBus)} sq ft/bus<br />
                                    <span style={{ color: '#6b7280' }}>Total: {num((b.qty || 0) * (b.sqftPerBus || 0))} sq ft</span>
                                </div>
                                {b.graphicsUrl && (
                                    <a href={b.graphicsUrl} target="_blank" rel="noopener noreferrer"
                                        style={{ background: '#eff6ff', color: '#2563eb', border: '1px solid #bfdbfe', borderRadius: 8, padding: '6px 8px', fontSize: 11, fontWeight: 700, textDecoration: 'none', whiteSpace: 'nowrap' }}>
                                        🖼 View Graphics ›
                                    </a>
                                )}
                            </div>
                        ))}
                    </div>
                </div>

                {/* TOTALS */}
                <div style={{ ...card, display: 'flex', justifyContent: 'space-around', alignItems: 'center', background: '#f0f6ff' }}>
                    <div style={{ textAlign: 'center' }}>
                        <div style={{ fontSize: 12, fontWeight: 700, color: '#1e3a8a' }}>Total Area</div>
                        <div style={{ fontSize: 22, fontWeight: 900, color: '#1e3a8a' }}>{num(totalArea)} sq ft</div>
                    </div>
                    <div style={{ width: 1, alignSelf: 'stretch', background: '#cbd5e1' }} />
                    <div style={{ textAlign: 'center' }}>
                        <div style={{ fontSize: 12, fontWeight: 700, color: '#1e3a8a' }}>Contract Total</div>
                        <div style={{ fontSize: 26, fontWeight: 900, color: '#1e3a8a' }}>{money(c.contractTotal)}</div>
                    </div>
                </div>

                {/* TERMS */}
                <div style={{ marginBottom: 12 }}>
                    <div style={head}>📄 Terms &amp; Conditions</div>
                    <div style={{ ...card, borderRadius: '0 0 12px 12px', padding: 0, marginBottom: 0 }}>
                        {terms.map((t, i) => {
                            const isOpen = openTerm === t.key;
                            return (
                                <div key={t.key} style={{ borderBottom: i < terms.length - 1 ? '1px solid #eef2f7' : 'none' }}>
                                    <div onClick={() => setOpenTerm(isOpen ? null : t.key)} style={{ display: 'flex', gap: 10, padding: '11px 14px', cursor: 'pointer', alignItems: 'center' }}>
                                        <span style={{ fontSize: 20 }}>{t.icon}</span>
                                        <div style={{ flex: 1 }}>
                                            <div style={{ fontWeight: 800, fontSize: 13, color: '#1e3a8a' }}>{t.title}</div>
                                            <div style={{ fontSize: 12, color: '#4b5563' }}>{t.summary}</div>
                                        </div>
                                        <span style={{ color: '#6b7280', transform: isOpen ? 'rotate(180deg)' : 'none', transition: '0.15s' }}>⌄</span>
                                    </div>
                                    {isOpen && <div style={{ padding: '0 14px 12px 44px', fontSize: 12, color: '#374151', lineHeight: 1.55 }}>{t.body}</div>}
                                </div>
                            );
                        })}
                    </div>
                </div>

                {/* SIGNATURES */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 12 }}>
                    <div style={{ ...card, marginBottom: 0, borderColor: '#93c5fd' }}>
                        <div style={{ fontWeight: 800, fontSize: 12, color: '#1e3a8a', marginBottom: 6 }}>Vendor (Authorized Signer)</div>
                        {signed ? (
                            <>
                                <img src={vSigned.signatureData} alt="signature" style={{ width: '100%', height: 70, objectFit: 'contain' }} />
                                <div style={{ fontSize: 12 }}>Name: {vSigned.name}</div>
                                <div style={{ fontSize: 12 }}>Date: {fmtDate(vSigned.date)}</div>
                            </>
                        ) : (
                            <>
                                <SignaturePad value={sig} onChange={setSig} />
                                <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name"
                                    style={{ width: '100%', padding: '7px 8px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13, boxSizing: 'border-box' }} />
                                <div style={{ fontSize: 12, marginTop: 4 }}>Date: {fmtDate(new Date().toISOString())}</div>
                            </>
                        )}
                    </div>
                    <div style={{ ...card, marginBottom: 0, borderColor: '#93c5fd' }}>
                        <div style={{ fontWeight: 800, fontSize: 12, color: '#1e3a8a', marginBottom: 6 }}>Global Customs</div>
                        {c.globalSigner?.signatureData
                            ? <img src={c.globalSigner.signatureData} alt="signature" style={{ width: '100%', height: 90, objectFit: 'contain' }} />
                            : (
                                <div style={{ height: 90, display: 'flex', alignItems: 'center', fontFamily: "'Brush Script MT', cursive", fontSize: 30, color: '#1e3a8a' }}>
                                    {c.globalSigner?.name}
                                </div>
                            )}
                        <div style={{ fontSize: 12 }}>Name: {c.globalSigner?.name}</div>
                        <div style={{ fontSize: 12 }}>Date: {fmtDate(c.globalSigner?.date || c.contractDate)}</div>
                    </div>
                </div>

                {/* ACCEPT */}
                {signed ? (
                    <div style={{ background: '#dcfce7', border: '1px solid #bbf7d0', color: '#166534', borderRadius: 12, padding: 14, textAlign: 'center', fontWeight: 800 }}>
                        ✅ Agreement signed. A copy has been recorded.
                    </div>
                ) : (
                    <>
                        <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 12, color: '#374151', marginBottom: 10 }}>
                            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} style={{ marginTop: 2 }} />
                            I have read and agree to the terms above, including the 7-year non-circumvention clause.
                        </label>
                        <button
                            onClick={accept} disabled={!canSign}
                            style={{
                                width: '100%', padding: 15, border: 'none', borderRadius: 12, fontSize: 16, fontWeight: 800, color: '#fff', cursor: canSign ? 'pointer' : 'not-allowed',
                                background: 'linear-gradient(90deg,#15803d,#16a34a)', opacity: canSign ? 1 : 0.5
                            }}
                        >
                            {busy ? 'Signing…' : '✔ Accept & Sign Contract  ›'}
                        </button>
                    </>
                )}
            </div>
        </div>
    );
};

export default PublicVendorContract;