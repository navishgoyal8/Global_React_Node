import React, { useEffect, useRef, useState } from 'react';
import './OrderSuccessModal.css';

const usd = (n) => '$' + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const formatDate = (iso) => {
  const d = iso ? new Date(iso) : new Date();
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

// numeric ids are shown as GC-<id>; anything that already has letters is shown as it is
const formatOrderRef = (ref) => {
  const s = String(ref ?? '').trim();
  if (!s) return '';
  return /^\d+$/.test(s) ? `GC-${s}` : s;
};

const copyText = async (text) => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;opacity:0;top:0;left:0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch { return false; }
  }
};

/* ───────────── icons ───────────── */
const ip = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', viewBox: '0 0 24 24', 'aria-hidden': true };
const CopyIcon = () => (<svg width="18" height="18" {...ip}><rect x="9" y="9" width="12" height="12" rx="2.5" /><path d="M5 15V6a2 2 0 012-2h9" /></svg>);
const EyeIcon = ({ off }) => (
  <svg width="19" height="19" {...ip}>
    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" />
    {off && <path d="M4 4l16 16" />}
  </svg>
);
const LockIcon = () => (<svg width="20" height="20" {...ip}><rect x="3" y="11" width="18" height="11" rx="2.5" /><path d="M7 11V7a5 5 0 0110 0v4" /></svg>);
const LinkIcon = () => (<svg width="22" height="22" {...ip}><path d="M10 13a5 5 0 007.07 0l3-3a5 5 0 00-7.07-7.07l-1.7 1.7" /><path d="M14 11a5 5 0 00-7.07 0l-3 3a5 5 0 007.07 7.07l1.7-1.7" /></svg>);
const UserIcon = () => (<svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="8" r="4.2" /><path d="M3.5 21c0-4.6 3.8-7.2 8.5-7.2s8.5 2.6 8.5 7.2z" /></svg>);
const TickIcon = () => (<svg width="18" height="18" {...ip} strokeWidth="3"><path d="M20 6L9 17l-5-5" /></svg>);
const CloseIcon = () => (<svg width="22" height="22" {...ip} strokeWidth="2.4"><path d="M6 6l12 12M18 6L6 18" /></svg>);
const ChevronIcon = ({ open }) => (<svg width="14" height="14" {...ip} strokeWidth="2.6" style={{ transform: open ? 'rotate(-90deg)' : 'none', transition: 'transform .2s' }}><path d="M9 6l6 6-6 6" /></svg>);

const PERKS = ['Track your order', 'View billing & invoices', 'Manage your details', 'Reorder anytime'];

/**
 * order = {
 *   orderId, date (ISO), total, email, tempPassword?, image, name, summary, moreCount,
 *   items: [{ name, qty, price }]
 * }
 */
const OrderSuccessModal = ({ order, shopUrl, onClose, onSetPassword, onAccount }) => {
  const [showPw, setShowPw] = useState(false);
  const [showItems, setShowItems] = useState(false);
  const [copied, setCopied] = useState('');
  const dialogRef = useRef(null);
  const timer = useRef(null);

  const url = shopUrl || `${window.location.origin}/sales/shop`;
  const displayUrl = url.replace(/^https?:\/\//, '');
  const hasPassword = !!order.tempPassword;
  const itemsSum = (order.items || []).reduce((s, i) => s + (Number(i.price) || 0), 0);
  const otherCharges = Math.round((order.total - itemsSum) * 100) / 100;

  // lock page scroll, focus the dialog, close on Esc
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialogRef.current && dialogRef.current.focus();
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
      clearTimeout(timer.current);
    };
  }, [onClose]);

  const flash = (key) => {
    setCopied(key);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(''), 1800);
  };
  const doCopy = async (key, text) => { if (await copyText(text)) flash(key); };

  const copyAll = () => {
    const lines = [`Username: ${order.email}`];
    if (hasPassword) lines.push(`Password: ${order.tempPassword}`);
    lines.push(`Link: ${url}`);
    doCopy('all', lines.join('\n'));
  };

  const CopyBtn = ({ id, text, label }) => (
    <button type="button" className={`os-iconbtn${copied === id ? ' done' : ''}`} onClick={() => doCopy(id, text)} aria-label={label}>
      {copied === id ? <TickIcon /> : <CopyIcon />}
    </button>
  );

  return (
    <div className="os-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="os-modal" role="dialog" aria-modal="true" aria-labelledby="os-title" tabIndex={-1} ref={dialogRef}>
        <button type="button" className="os-x" onClick={onClose} aria-label="Close"><CloseIcon /></button>

        {/* hero */}
        <div className="os-hero">
          <span className="os-check"><svg width="34" height="34" {...ip} strokeWidth="3.2"><path d="M20 6L9 17l-5-5" /></svg></span>
          <h2 id="os-title">Order Placed Successfully!</h2>
          <p>Your order has been confirmed and emailed to you.</p>
        </div>

        {/* order id + date */}
        <div className="os-idbar">
          <b>Order #{formatOrderRef(order.orderId)}</b>
          <i aria-hidden="true" />
          <span>{formatDate(order.date)}</span>
        </div>

        {/* product */}
        <div className="os-product">
          <div className="os-thumb">
            {order.image ? <img src={order.image} alt="" /> : <span aria-hidden="true">🛒</span>}
          </div>
          <div className="os-pinfo">
            <b>{order.name}</b>
            {order.summary && <span>{order.summary}</span>}
            {order.moreCount > 0 && <em>+{order.moreCount} more item{order.moreCount === 1 ? '' : 's'}</em>}
          </div>
          <button type="button" className="os-read" onClick={() => setShowItems((s) => !s)} aria-expanded={showItems}>
            {showItems ? 'Show Less' : 'Read More'} <ChevronIcon open={showItems} />
          </button>
          <div className="os-total"><small>Total</small><strong>{usd(order.total)}</strong></div>
        </div>

        {showItems && (
          <ul className="os-items">
            {(order.items || []).map((it, i) => (
              <li key={i}><span>{it.name} <em>× {it.qty}</em></span><b>{usd(it.price)}</b></li>
            ))}
            {Math.abs(otherCharges) >= 0.01 && (
              <li className="muted"><span>Shipping, tax &amp; other</span><b>{otherCharges < 0 ? '−' : ''}{usd(Math.abs(otherCharges))}</b></li>
            )}
          </ul>
        )}

        {/* account */}
        <section className="os-account" aria-labelledby="os-acc-title">
          <div className="os-acc-head">
            <span className="os-avatar"><UserIcon /></span>
            <div>
              <h3 id="os-acc-title">Your Global Customs Account</h3>
              <p>Login to track orders, billing details &amp; manage your account.</p>
            </div>
          </div>

          <div className="os-acc-grid">
            <div className="os-creds">
              <label htmlFor="os-email">Username (Email)</label>
              <div className="os-row">
                <input id="os-email" className="os-input" value={order.email} readOnly onFocus={(e) => e.target.select()} />
                <CopyBtn id="email" text={order.email} label="Copy email" />
              </div>

              {hasPassword && (
                <>
                  <label htmlFor="os-pw">Password</label>
                  <div className="os-row">
                    <div className="os-input-wrap">
                      <input id="os-pw" className="os-input" type={showPw ? 'text' : 'password'} value={order.tempPassword} readOnly onFocus={(e) => e.target.select()} />
                      <button type="button" className="os-eye" onClick={() => setShowPw((s) => !s)} aria-label={showPw ? 'Hide password' : 'Show password'}>
                        <EyeIcon off={showPw} />
                      </button>
                    </div>
                    <CopyBtn id="pw" text={order.tempPassword} label="Copy password" />
                  </div>
                </>
              )}
            </div>

            <ul className="os-perks">
              {PERKS.map((p) => (<li key={p}><TickIcon />{p}</li>))}
            </ul>
          </div>

          <div className="os-url">
            <LinkIcon />
            <b>{displayUrl}</b>
            <button type="button" className={`os-copyurl${copied === 'url' ? ' done' : ''}`} onClick={() => doCopy('url', url)}>
              {copied === 'url' ? <TickIcon /> : <CopyIcon />} {copied === 'url' ? 'Copied' : 'Copy URL'}
            </button>
          </div>
        </section>

        {/* actions */}
        <button type="button" className="os-primary" onClick={onSetPassword}><LockIcon /> Set Your Password Now</button>
        <button type="button" className="os-link" onClick={onAccount}>Go to Your Account →</button>
        <button type="button" className={`os-copyall${copied === 'all' ? ' done' : ''}`} onClick={copyAll}>
          {copied === 'all' ? <TickIcon /> : <CopyIcon />}
          <b>{hasPassword ? 'Copy All Username, Password, & Link' : 'Copy Username & Link'}</b>
          <i aria-hidden="true" />
          <span>&amp; store in a safe place.</span>
        </button>

        <div className="os-sr" role="status" aria-live="polite">{copied ? 'Copied to clipboard' : ''}</div>
      </div>
    </div>
  );
};

export default OrderSuccessModal;