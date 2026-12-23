import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { API_BASE_URL } from '../config';
import { DesignOnShirt } from '../components/Apparel/DesignPreview.jsx';
import DesignPreviewModal, { canPreviewDesign } from '../components/Apparel/DesignPreviewModal';
import QuantityDrawer from '../components/Apparel/QuantityDrawer.jsx';
import CartCoverItem, { MembershipRow, linePrice } from './CartCoverItem';
import OrderSuccessModal from './OrderSuccessModal';
import './CartCheckoutPage.css';

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';
const TAX_RATE = 0.08;

/* ───────────── helpers ───────────── */
const usd = (n) => '$' + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const usd0 = (n) => '$' + Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });

const readJSON = (store, key) => {
  try { const raw = store.getItem(key); return raw ? JSON.parse(raw) : null; } catch { return null; }
};

const shippingFor = (n) => {
  const tiers = { 1: 60, 2: 80, 3: 120, 4: 150, 5: 180, 6: 190, 7: 200 };
  return n >= 8 ? n * 29 : (tiers[n] || 0);
};

const cleanPrice = (val) => {
  if (!val) return 0;
  const parsed = parseFloat(String(val).replace(/[^0-9.]/g, ''));
  return isNaN(parsed) ? 0 : parsed;
};
const cleanQty = (val) => {
  if (!val) return 1;
  const parsed = parseInt(String(val).replace(/[^0-9]/g, ''), 10);
  return isNaN(parsed) ? 1 : Math.max(1, parsed);
};
const formatCountdown = (ms) => {
  const s = Math.floor(ms / 1000);
  const p = (x) => String(x).padStart(2, '0');
  return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
};

const parseLegacySpecs = (specsStr) => {
  let color = null; let pattern = null;
  if (specsStr && specsStr !== '-') {
    specsStr.split('•').forEach((part) => {
      if (part.includes('Color:')) {
        const val = part.split('Color:')[1].trim().toLowerCase();
        const map = { 1: 'black', 2: 'white', 3: 'orange', 4: 'yellow', 5: 'red', 6: 'blue' };
        color = map[val] || val;
      }
      if (part.includes('Pattern:')) {
        const val = part.split('Pattern:')[1].trim().toLowerCase();
        const map = { 1: 'Hexagon', 2: 'Diamond', 3: 'Chevron', 4: 'Leaf', 5: 'Custom' };
        pattern = map[val] || val.charAt(0).toUpperCase() + val.slice(1);
      }
    });
  }
  return { color, pattern };
};

const apparelSizeSummary = (cfg) => {
  if (!cfg || !cfg.sizes) return '';
  return Object.entries(cfg.sizes).filter(([, q]) => Number(q) > 0).map(([s, q]) => `${s} ×${q}`).join(', ');
};
const getSeatAttrs = (item) => ({
  leather: item.leatherColor || item.selectedColor || '',
  stitch: item.stitchColor || item.selectedStitching || '',
  pattern: item.pattern || item.selectedPattern || '',
});
const getDigitalLabel = (item) => (item.type === 'M' ? 'Membership' : item.type === 'L' ? 'Vehicle Listing' : 'Service');

const formatCardNumber = (v) => v.replace(/\D/g, '').slice(0, 16).replace(/(.{4})/g, '$1 ').trim();
const formatExpDate = (v) => {
  const d = v.replace(/\D/g, '').slice(0, 4);
  return d.length >= 3 ? `${d.slice(0, 2)} / ${d.slice(2)}` : d;
};

/* ───────────── presentational pieces ───────────── */
const ActionBtn = ({ icon, label, onClick, danger }) => (
  <button type="button" className={`cc-act${danger ? ' danger' : ''}`} onClick={onClick}>
    {icon}<span>{label}</span>
  </button>
);

const ItemRow = ({ media, shirt, title, onTitle, sub, attrs, price, oldPrice, badge, badgeTone, left, actions }) => (
  <div className="cc-row">
    <input type="checkbox" className="cc-check" defaultChecked aria-label="Select item" />
    <div className={`cc-media${shirt ? ' shirt' : ''}`}>{media}</div>
    <div className="cc-body">
      <div className="cc-top">
        <div className="cc-meta">
          <div className={`cc-title${onTitle ? ' link' : ''}`} onClick={onTitle}>{title}</div>
          {sub && <div className="cc-sub">{sub}</div>}
          {attrs}
        </div>
        <div className="cc-price">
          <b>{price}</b>
          {oldPrice && <s>{oldPrice}</s>}
          {badge && <span className={`cc-badge ${badgeTone || ''}`}>{badge}</span>}
        </div>
      </div>
      <div className="cc-actions">
        {left}
        <div className="cc-links">{actions}</div>
      </div>
    </div>
  </div>
);

const QtyControl = ({ qty, onMinus, onPlus }) => (
  <div className="cc-qty">
    <button type="button" onClick={onMinus} aria-label="Decrease quantity">−</button>
    <span>{qty}</span>
    <button type="button" onClick={onPlus} aria-label="Increase quantity">+</button>
  </div>
);

const SumRow = ({ label, value, tone, strong }) => (
  <div className={`cc-sum-row${tone ? ` ${tone}` : ''}${strong ? ' strong' : ''}`}>
    <span>{label}</span><span>{value}</span>
  </div>
);

/* ═════════════════════════ PAGE ═════════════════════════ */
const CartCheckoutPage = () => {
  const navigate = useNavigate();

  /* ── cart + CRM context ── */
  const [cart, setCart] = useState(() => readJSON(localStorage, 'seatcover_cart') || []);
  const [targetInvoiceId] = useState(() => { try { return sessionStorage.getItem('crm_apparel_target_invoice'); } catch { return null; } });
  const [extraCharge] = useState(() => readJSON(sessionStorage, 'crm_extra_charge'));
  const [crmDiscount, setCrmDiscount] = useState(() => readJSON(sessionStorage, 'crm_discount'));
  const [scheduledDiscount, setScheduledDiscount] = useState(() => readJSON(sessionStorage, 'crm_scheduled_discount'));
  const [offerExpiry, setOfferExpiry] = useState(() => { try { return sessionStorage.getItem('crm_offer_expiry') || null; } catch { return null; } });
  const [timeRemaining, setTimeRemaining] = useState(null);

  const [qtyEditId, setQtyEditId] = useState(null);
  const [previewItem, setPreviewItem] = useState(null);

  /* ── checkout state ── */
  const [paymentMethod, setPaymentMethod] = useState('apple');
  const [saveCard, setSaveCard] = useState(true);
  const [sameAsShipping, setSameAsShipping] = useState(true);
  const [promoCode, setPromoCode] = useState('');
  const [promoApplied, setPromoApplied] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [orderOpen, setOrderOpen] = useState(false);
  const [tab, setTab] = useState('cart');
  const [success, setSuccess] = useState(null); // order details shown in the success popup

  /* ── login popup ── */
  const [showLogin, setShowLogin] = useState(false);
  const [loginStep, setLoginStep] = useState('identify');
  const [loginId, setLoginId] = useState('');
  const [otp, setOtp] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const [loggedInUser, setLoggedInUser] = useState(null);
  const googleBtnRef = useRef(null);

  const cartRef = useRef(null);
  const checkoutRef = useRef(null);

  const [formData, setFormData] = useState({
    firstName: '', lastName: '', businessName: '', email: '', phone: '',
    addressType: 'Home', address: '', city: '', state: '', zip: '',
    cardNumber: '', expDate: '', cvv: '', cardName: '',
    billingAddress: '', billingCity: '', billingState: '', billingZip: '',
  });

  /* ───────────── effects ───────────── */

  // load a CRM invoice into the cart (?invoiceId=...)
  useEffect(() => {
    const invoiceId = new URLSearchParams(window.location.search).get('invoiceId');
    if (!invoiceId) return;

    fetch(`${API_BASE_URL}/invoices/details/${invoiceId}`)
      .then((res) => res.json())
      .then((data) => {
        if (!data.success || !data.invoice) return;
        const inv = data.invoice;

        let parsedItems = [];
        try { parsedItems = inv.items_json ? JSON.parse(inv.items_json) : []; }
        catch (e) { console.error('Failed to parse invoice items', e); return; }

        const normalized = parsedItems.map((item) => {
          if (item.type === 'W') {
            const pieces = cleanQty(item.totalPieces || item.quantity || item.qty);
            const unit = cleanPrice(item.price);
            const lineTotal = Math.round(unit * pieces * 100) / 100;
            return {
              id: item.id, cartItemId: item.cartItemId || item.id, name: item.name || 'Custom Apparel',
              price: lineTotal, originalPrice: lineTotal, qty: 1, type: 'W', image: item.img || '',
              isCustomApparel: true, totalPieces: pieces,
              apparel: {
                productId: item.itemId ?? item.productId, color: item.color || '', sizes: item.sizes || {},
                decoration: item.decoration || '', placement: (item.placements || []).join(' + '),
                logoUrl: item.logoUrl || '', notes: item.notes || '', bgImage: item.img || '', unitPrice: unit,
              },
            };
          }
          const legacy = parseLegacySpecs(item.covers || item.description || item.specs);
          return {
            id: item.id, cartItemId: item.id, name: item.name || 'Unknown Item',
            price: cleanPrice(item.price), originalPrice: cleanPrice(item.originalPrice || item.price),
            qty: cleanQty(item.quantity || item.qty), type: item.type || 'P', image: item.img || item.image || '',
            leatherColor: item.leatherColor || item.selectedColor || legacy.color || '',
            stitchColor: item.stitchColor || item.selectedStitching || legacy.color || '',
            pattern: item.pattern || item.selectedPattern || legacy.pattern || '',
            covers: item.covers || '-', description: item.description || '', location: item.location || '-',
          };
        });
        if (normalized.length > 0) setCart(normalized);

        const discAmt = parseFloat(inv.discount_amount);
        if (discAmt > 0) {
          const disc = { amount: discAmt, label: 'Discount' };
          sessionStorage.setItem('crm_discount', JSON.stringify(disc));
          setCrmDiscount(disc);
        }

        let cumulative = 0; let expiry = null;
        if (inv.discount_details) {
          try {
            const dd = JSON.parse(inv.discount_details);
            cumulative = Number(dd.cumulativeScheduledDiscount) || 0;
            expiry = dd.offerExpiry || null;
          } catch (e) { /* ignore */ }
        }
        if (cumulative > 0) {
          const sd = { amount: cumulative, label: 'Scheduled Discount' };
          sessionStorage.setItem('crm_scheduled_discount', JSON.stringify(sd));
          setScheduledDiscount(sd);
        }
        if (expiry) {
          sessionStorage.setItem('crm_offer_expiry', expiry);
          setOfferExpiry(expiry);
        }
        sessionStorage.setItem('crm_invoice_id', invoiceId);
        window.history.replaceState({}, '', window.location.pathname);
      })
      .catch((err) => console.error('Failed to load invoice for cart', err));
  }, []);

  // keep cart in localStorage
  useEffect(() => { localStorage.setItem('seatcover_cart', JSON.stringify(cart)); }, [cart]);

  // limited-time offer countdown
  const isOfferExpired = !timeRemaining && offerExpiry !== null && new Date(offerExpiry) <= new Date();
  useEffect(() => {
    if (!offerExpiry) return undefined;
    const check = () => {
      const remaining = new Date(offerExpiry) - new Date();
      if (remaining <= 0) {
        setTimeRemaining(null);
        setScheduledDiscount(null);
        sessionStorage.removeItem('crm_scheduled_discount');
      } else setTimeRemaining(remaining);
    };
    check();
    const id = setInterval(check, 1000);
    return () => clearInterval(id);
  }, [offerExpiry]);

  // OTP resend countdown
  useEffect(() => {
    if (resendIn <= 0) return undefined;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  // Google button inside the login popup
  useEffect(() => {
    if (!showLogin || loginStep !== 'identify' || !GOOGLE_CLIENT_ID) return;
    const init = () => {
      if (!window.google?.accounts?.id || !googleBtnRef.current) return;
      window.google.accounts.id.initialize({ client_id: GOOGLE_CLIENT_ID, callback: handleGoogleCredential });
      window.google.accounts.id.renderButton(googleBtnRef.current, { theme: 'outline', size: 'large', width: 300 });
    };
    if (window.google?.accounts?.id) { init(); return; }
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true; s.onload = init;
    document.head.appendChild(s);
  }, [showLogin, loginStep]); // eslint-disable-line react-hooks/exhaustive-deps

  // highlight Cart / Checkout tab while scrolling
  useEffect(() => {
    const onScroll = () => {
      const el = checkoutRef.current;
      setTab(el && el.getBoundingClientRect().top < window.innerHeight * 0.45 ? 'checkout' : 'cart');
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [cart.length, targetInvoiceId]);

  const jump = (ref) => ref.current && ref.current.scrollIntoView({ behavior: 'smooth', block: 'start' });

  /* ───────────── cart actions ───────────── */
  const handleUpdateQty = (cartItemId, delta) => {
    setCart((prev) => {
      const found = prev.find((i) => i.cartItemId === cartItemId || i.id === cartItemId);
      if (!found) return prev;
      const next = found.qty + delta;
      if (next <= 0) return prev.filter((i) => i.cartItemId !== cartItemId && i.id !== cartItemId);
      return prev.map((i) => ((i.cartItemId === cartItemId || i.id === cartItemId) ? { ...i, qty: next } : i));
    });
  };
  const handleRemoveItem = (cartItemId) =>
    setCart((prev) => prev.filter((i) => i.cartItemId !== cartItemId && i.id !== cartItemId));

  const removeMembership = () => setCart((prev) => prev.map((i) => {
    if (!i.member || i.pkgPrice == null) return i;
    const next = { ...i, member: false, membershipFee: 0 };
    return { ...next, price: linePrice(next) };
  }));

  const handleSaveApparelQty = (cartItemId, { sizes, total, each, lineTotal, base }) => {
    setCart((prev) => prev.map((it) => (it.cartItemId === cartItemId
      ? { ...it, price: lineTotal, originalPrice: Math.round(base * total * 100) / 100, totalPieces: total, apparel: { ...it.apparel, sizes, unitPrice: each } }
      : it)));
    setQtyEditId(null);
  };

  const apparelEditorRoute = (productId) => `/sales/crm/apparel/editor/${productId}`; // TODO: your real editor route
  const handleEditApparel = (item) => {
    const a = item.apparel || {};
    if (!a.editState) { alert('This item was added before editing was available. Please delete it and add it again.'); return; }
    navigate(apparelEditorRoute(a.productId), {
      state: { ...a.editState, savedLogo: { url: a.logoUrl }, savedDesign: a.design, editingCartItemId: item.cartItemId, initialSizes: a.sizes },
    });
  };
  const openCover = (item) => navigate(`/sales/crm/seat-covers?id=${item.id}`, { state: { cartItemId: item.cartItemId } });
  const editCover = (item) => {
    if (!item.embroidery) { openCover(item); return; }
    navigate(`/sales/crm/seat-covers/customize/${item.id}`, {
      state: {
        product: item, returnTo: '/sales/crm/cart', saved: item.embroidery,
        initial: { color: item.selectedColor, stitching: item.selectedStitching, pattern: item.selectedPattern },
        editingCartItemId: item.cartItemId, initialQty: item.qty,
      },
    });
  };

  /* ── CRM: hand apparel lines back to the invoice ── */
  const apparelItems = cart.filter((i) => i.isCustomApparel);
  const toCrmApparelLine = (it) => {
    const a = it.apparel || {};
    const pieces = Object.values(a.sizes || {}).reduce((s, q) => s + (Number(q) || 0), 0) || Number(it.totalPieces) || 0;
    const lineTotal = Number(it.price) || 0;
    return {
      id: `apparel-${it.cartItemId}`, cartItemId: it.cartItemId, type: 'W', itemId: a.productId ?? it.id,
      name: it.name || 'Custom Apparel', img: a.bgImage || it.image || '',
      price: pieces ? lineTotal / pieces : 0, quantity: pieces, totalPieces: pieces,
      color: a.color || '', sizes: a.sizes || {}, decoration: a.decoration || '',
      placements: a.placement ? String(a.placement).split(' + ') : [],
      logoUrl: a.logoUrl || '', notes: a.notes || '', source: 'frontend',
    };
  };
  const handleAddToInvoice = () => {
    if (apparelItems.length === 0) { alert('No custom apparel in the cart to add'); return; }
    const lines = apparelItems.map(toCrmApparelLine);
    const bad = lines.find((l) => !l.itemId || l.quantity <= 0);
    if (bad) { alert(`"${bad.name}" has no product or no sizes selected. Use "Edit quantity and size" first.`); return; }
    try {
      sessionStorage.setItem('crm_pending_apparel', JSON.stringify(lines));
      localStorage.setItem('seatcover_cart', JSON.stringify(cart.filter((i) => !i.isCustomApparel)));
    } catch (e) {
      console.error(e); alert('Could not hand the items to the invoice. Please try again.'); return;
    }
    navigate(`/sales/crm/create-invoice/${targetInvoiceId}`);
  };

  /* ───────────── totals ───────────── */
  const physicalItems = cart.filter((i) => i.type !== 'M' && i.type !== 'L');
  const digitalItems = cart.filter((i) => i.type === 'M' || i.type === 'L');
  const totalItemCount = cart.reduce((s, i) => s + i.qty, 0);
  const physicalCount = physicalItems.reduce((s, i) => s + i.qty, 0);

  const physicalSubtotal = physicalItems.reduce((t, i) => t + i.price * i.qty, 0);
  const physicalOriginal = physicalItems.reduce((t, i) => t + (i.pkgPrice != null ? i.price : (i.originalPrice || i.price)) * i.qty, 0);
  const itemDiscount = Math.max(0, physicalOriginal - physicalSubtotal);
  const digitalSubtotal = digitalItems.reduce((t, i) => t + i.price * i.qty, 0);
  const membershipTotal = cart.some((i) => i.member) ? 345 : 0;
  const extraAmount = Number(extraCharge?.amount) || 0;

  const sumPerCover = (get) => physicalItems.reduce((s, i) => s + (Number(get(i)) || 0) * (i.coversCount || 1) * i.qty, 0);
  const embroideryTotal = sumPerCover((i) => i.embroidery?.fee);
  const installTotal = sumPerCover((i) => i.installPerCover);

  const promoDiscount = promoApplied ? physicalSubtotal * 0.1 : 0;
  const crmAmount = Number(crmDiscount?.amount) || 0;
  const scheduledAmount = !isOfferExpired ? (Number(scheduledDiscount?.amount) || 0) : 0;

  const itemTotal = physicalSubtotal + digitalSubtotal + membershipTotal + extraAmount;
  const shipping = shippingFor(physicalCount);
  const tax = (physicalSubtotal - promoDiscount) * TAX_RATE;
  const orderTotal = Math.max(0, itemTotal - promoDiscount - crmAmount - scheduledAmount + tax + shipping);
  const totalSavings = itemDiscount + promoDiscount + crmAmount + scheduledAmount;

  const coverUnits = physicalItems.reduce((s, i) => (i.pkgPrice != null ? s + (i.coversCount || 1) * i.qty : s), 0);
  const otherPieces = physicalItems.reduce((s, i) => (i.pkgPrice == null ? s + (i.isCustomApparel ? (Number(i.totalPieces) || i.qty) : i.qty) : s), 0);
  const orderParts = [];
  if (coverUnits) orderParts.push(`${coverUnits} ${coverUnits === 1 ? 'Cover' : 'Covers'}`);
  if (otherPieces) orderParts.push(`${otherPieces} ${otherPieces === 1 ? 'Item' : 'Items'}`);
  if (embroideryTotal > 0) orderParts.push('Embroidery');
  if (installTotal > 0) orderParts.push('Installation');
  if (membershipTotal > 0) orderParts.push('Membership');
  if (digitalItems.length) orderParts.push(digitalItems.length === 1 ? getDigitalLabel(digitalItems[0]) : 'Listings & Services');
  const orderLabel = orderParts.join(' + ');

  const useShipping = sameAsShipping && physicalCount > 0;
  const showCheckout = cart.length > 0 && !targetInvoiceId;

  /* ───────────── form + login ───────────── */
  const handleInputChange = (e) => {
    const { name, value } = e.target;
    let v = value;
    if (name === 'cardNumber') v = formatCardNumber(value);
    else if (name === 'expDate') v = formatExpDate(value);
    else if (name === 'cvv') v = value.replace(/\D/g, '').slice(0, 4);
    setFormData((f) => ({ ...f, [name]: v }));
  };

  const openLogin = () => { setLoginStep('identify'); setLoginId(''); setOtp(''); setLoginError(''); setShowLogin(true); };
  const closeLogin = () => setShowLogin(false);

  const applyUser = (u) => {
    setLoggedInUser(u);
    setFormData((f) => ({
      ...f,
      firstName: u.firstName || f.firstName, lastName: u.lastName || f.lastName,
      email: u.email || f.email, phone: u.phone || f.phone,
      address: u.address || f.address, city: u.city || f.city, state: u.state || f.state, zip: u.zip || f.zip,
    }));
    setShowLogin(false);
  };

  const postAuth = async (path, body) => {
    const res = await fetch(`${API_BASE_URL}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) throw new Error(data.message || 'Something went wrong. Please try again.');
    return data;
  };
  const handleSendOtp = async () => {
    const id = loginId.trim();
    if (!id) { setLoginError('Enter your email or phone number.'); return; }
    setLoginBusy(true); setLoginError('');
    try { await postAuth('/auth/send-otp', { identifier: id }); setLoginStep('otp'); setOtp(''); setResendIn(30); }
    catch (e) { setLoginError(e.message); } finally { setLoginBusy(false); }
  };
  const handleVerifyOtp = async () => {
    if (otp.length < 4) { setLoginError('Enter the code we sent you.'); return; }
    setLoginBusy(true); setLoginError('');
    try { const data = await postAuth('/auth/verify-otp', { identifier: loginId.trim(), otp }); applyUser(data.user); }
    catch (e) { setLoginError(e.message); } finally { setLoginBusy(false); }
  };
  const handleGoogleCredential = async (resp) => {
    setLoginBusy(true); setLoginError('');
    try { const data = await postAuth('/auth/google', { credential: resp.credential }); applyUser(data.user); }
    catch (e) { setLoginError(e.message); } finally { setLoginBusy(false); }
  };

  /* ───────────── payment ───────────── */
  const handleApplyPromo = () => { if (promoCode.trim().toLowerCase() === 'save10') setPromoApplied(true); };

  const handlePayClick = () => {
    if (cart.length === 0) return;
    if (!formData.firstName || !formData.lastName || !formData.email || !formData.phone) {
      alert('Please fill in your Name, Email, and Phone number.'); jump(checkoutRef); return;
    }
    if (physicalCount > 0 && (!formData.address || !formData.city || !formData.state || !formData.zip)) {
      alert('Please fill in all Shipping Address fields for your physical items.'); return;
    }
    if (paymentMethod === 'card') {
      const billingMissing = !useShipping && (!formData.billingAddress || !formData.billingCity || !formData.billingState || !formData.billingZip);
      if (!formData.cardNumber || !formData.expDate || !formData.cvv || !formData.cardName || billingMissing) {
        alert('Please fill in all credit card details.'); return;
      }
    }
    setShowModal(true);
  };

  const handleConfirmPayment = async () => {
    const customerData = useShipping
      ? { ...formData, billingAddress: formData.address, billingCity: formData.city, billingState: formData.state, billingZip: formData.zip }
      : formData;
    setIsProcessing(true);
    try {
      const response = await fetch(`${API_BASE_URL}/orders/checkout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cart: cart.map((it) => (it.apparel ? { ...it, apparel: { ...it.apparel, editState: undefined } } : it)),
          paymentMethod,
          customerData,
        }),
      });
      const result = await response.json();
      if (response.ok && result.success) {
        // take a snapshot for the popup BEFORE the cart is cleared
        const lead = physicalItems[0] || cart[0];
        const snapshot = {
          orderId: result.orderId,
          date: new Date().toISOString(),
          total: orderTotal,
          email: customerData.email,
          tempPassword: result.tempPassword || '', // hidden in the popup when the server does not send one
          image: lead?.image || lead?.img || lead?.apparel?.bgImage || '',
          name: lead?.name || 'Your order',
          summary: orderLabel,
          moreCount: Math.max(0, cart.length - 1),
          items: cart.map((i) => ({ name: i.name, qty: i.isCustomApparel ? (Number(i.totalPieces) || 1) : i.qty, price: i.price * i.qty })),
          nav: {
            orderReference: result.orderId, autoLoginToken: result.autoLoginToken,
            hasPhysical: physicalCount > 0, hasDigital: digitalItems.length > 0,
          },
        };
        localStorage.removeItem('seatcover_cart');
        setCart([]);
        setShowModal(false);
        setSuccess(snapshot);
      } else {
        alert(result.message || 'Checkout failed. Please try again.');
        setShowModal(false);
      }
    } catch (error) {
      console.error('Payment error:', error);
      alert('Network error. Please try again.');
      setShowModal(false);
    } finally { setIsProcessing(false); }
  };

  /* ───────────── item renderers ───────────── */
  const renderPhysical = (item, idx) => {
    const key = item.cartItemId || item.id || idx;

    if (item.embroidery || item.pkgPrice != null) {
      return (
        <div className="cc-row" key={key}>
          <input type="checkbox" className="cc-check" defaultChecked aria-label="Select item" />
          <div className="cc-cover">
            <CartCoverItem
              item={item}
              onQty={(d) => handleUpdateQty(item.cartItemId, d)}
              onRemove={() => handleRemoveItem(item.cartItemId)}
              onEdit={() => editCover(item)}
              onOpen={() => openCover(item)}
            />
          </div>
        </div>
      );
    }

    if (item.isCustomApparel) {
      const a = item.apparel || {};
      const hasDesign = a.design && a.area && (a.bgImage || item.image);
      const sizes = apparelSizeSummary(a);
      return (
        <ItemRow
          key={key}
          shirt={!!hasDesign}
          media={hasDesign
            ? <DesignOnShirt bgImage={a.bgImage || item.image} area={a.area} design={a.design} logoSrc={a.logoUrl} />
            : <img src={a.logoUrl || item.image || 'https://placehold.co/300x300/f3f4f6/9ca3af?text=Custom+Apparel'} alt={item.name} />}
          title={item.name}
          sub={`Custom Apparel${item.totalPieces ? ` · ${item.totalPieces} pcs` : ''}`}
          attrs={(
            <div className="cc-attrs">
              {a.color && <span className="cap"><b>Color:</b> {a.color}</span>}
              {!a.decoration && <span className="mut"><b>Customization:</b> Not Selected</span>}
              {a.decoration && <span><b>Decoration:</b> {a.decoration} · {a.placement}</span>}
              {sizes && <span><b>Sizes:</b> {sizes}</span>}
              {a.notes && <span className="mut"><b>Notes:</b> {a.notes}</span>}
            </div>
          )}
          price={usd(item.price * item.qty)}
          badge="Custom"
          left={<button type="button" className="cc-textbtn" onClick={() => setQtyEditId(item.cartItemId)}>Edit quantity and size</button>}
          actions={(
            <>
              <ActionBtn danger icon={<TrashIcon />} label="Delete" onClick={() => handleRemoveItem(item.cartItemId || item.id)} />
              {canPreviewDesign(item) && <ActionBtn icon={<EyeIcon />} label="Preview" onClick={() => setPreviewItem(item)} />}
              <ActionBtn icon={<EditIcon />} label="Edit design" onClick={() => handleEditApparel(item)} />
              <ActionBtn icon={<SearchIcon />} label="Shop More" onClick={() => navigate('/sales/crm/all')} />
            </>
          )}
        />
      );
    }

    const { leather, stitch, pattern } = getSeatAttrs(item);
    const attrParts = [
      leather && <span key="l" className="cap"><b>Leather:</b> {leather}</span>,
      stitch && <span key="s" className="cap"><b>Stitch:</b> {stitch}</span>,
      pattern && <span key="p" className="cap"><b>Pattern:</b> {pattern}</span>,
    ].filter(Boolean);
    if (!attrParts.length && item.covers && item.covers !== '-') attrParts.push(<span key="c" className="mut">{item.covers}</span>);
    const qtyKey = item.cartItemId || item.id;
    return (
      <ItemRow
        key={key}
        media={<img src={item.image || item.img || 'https://placehold.co/300x300/f3f4f6/9ca3af?text=No+Img'} alt={item.name} onClick={() => openCover(item)} />}
        title={item.name}
        onTitle={() => openCover(item)}
        sub={`Premium Seat Cover${(item.selectedPattern || item.pattern) ? ` · ${item.selectedPattern || item.pattern}` : ''}`}
        attrs={attrParts.length ? <div className="cc-attrs">{attrParts}</div> : null}
        price={usd(item.price * item.qty)}
        oldPrice={item.originalPrice && item.originalPrice > item.price ? usd(item.originalPrice * item.qty) : null}
        badge="In Stock"
        badgeTone="ok"
        left={<QtyControl qty={item.qty} onMinus={() => handleUpdateQty(qtyKey, -1)} onPlus={() => handleUpdateQty(qtyKey, 1)} />}
        actions={(
          <>
            <ActionBtn danger icon={<TrashIcon />} label="Delete" onClick={() => handleRemoveItem(qtyKey)} />
            <ActionBtn icon={<SearchIcon />} label="Similar" onClick={() => navigate('/sales/crm/all')} />
          </>
        )}
      />
    );
  };

  const renderDigital = (item, idx) => {
    const key = item.cartItemId || item.id || `digital-${idx}`;
    const label = getDigitalLabel(item);
    return (
      <ItemRow
        key={key}
        media={<div className="cc-digital-ico">{item.type === 'M' ? <MembershipIcon /> : <ListingCarIcon />}</div>}
        title={item.name || label}
        sub={label}
        attrs={(
          <div className="cc-attrs">
            {item.description && <span><b>Details:</b> {item.description}</span>}
            <span><b>Location:</b> {item.location || '-'}</span>
          </div>
        )}
        price={usd(item.price * item.qty)}
        badge="Active"
        badgeTone="ok"
        left={<QtyControl qty={item.qty} onMinus={() => handleUpdateQty(key, -1)} onPlus={() => handleUpdateQty(key, 1)} />}
        actions={<ActionBtn danger icon={<TrashIcon />} label="Delete" onClick={() => handleRemoveItem(key)} />}
      />
    );
  };

  /* ═════════════════════════ RENDER ═════════════════════════ */
  return (
    <div className="cc-page">

      {/* ── confirm payment modal ── */}
      {showModal && (
        <div className="cc-overlay">
          <div className="cc-modal" role="dialog" aria-modal="true" aria-label="Confirm payment">
            <div className="cc-modal-ico"><LockIcon size={30} /></div>
            <h2>Confirm Payment</h2>
            <p>You are about to be charged for {totalItemCount} item(s). Do you want to proceed?</p>
            <span className="cc-modal-amount">{usd(orderTotal)}</span>
            <div className="cc-modal-actions">
              <button type="button" className="cc-btn-ghost" onClick={() => setShowModal(false)} disabled={isProcessing}>Cancel</button>
              <button type="button" className="cc-btn-solid" onClick={handleConfirmPayment} disabled={isProcessing}>
                {isProcessing ? 'Processing...' : 'Confirm & Pay'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── login popup ── */}
      {showLogin && (
        <div className="cc-overlay" onClick={closeLogin}>
          <div className="cc-modal left" role="dialog" aria-modal="true" aria-label="Log in" onClick={(e) => e.stopPropagation()}>
            <h2 className="center">Log in</h2>
            {loginStep === 'identify' ? (
              <>
                <p className="center">Enter the email or phone number on your account and we'll send you a one-time code.</p>
                <input type="text" className="cc-input plain" placeholder="Email or phone number" value={loginId}
                  onChange={(e) => setLoginId(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handleSendOtp()} autoFocus />
                <button type="button" className="cc-btn-solid block" onClick={handleSendOtp} disabled={loginBusy}>{loginBusy ? 'Sending…' : 'Send OTP'}</button>
                <div className="cc-or"><i /> OR <i /></div>
                {GOOGLE_CLIENT_ID
                  ? <div ref={googleBtnRef} className="cc-google" />
                  : <p className="cc-note center">Google login isn't configured yet.</p>}
              </>
            ) : (
              <>
                <p className="center">Enter the code sent to <strong>{loginId}</strong>.</p>
                <input type="tel" inputMode="numeric" maxLength={6} className="cc-input plain cc-otp" placeholder="6-digit code" value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))} onKeyDown={(e) => e.key === 'Enter' && handleVerifyOtp()} autoFocus />
                <button type="button" className="cc-btn-solid block" onClick={handleVerifyOtp} disabled={loginBusy}>{loginBusy ? 'Verifying…' : 'Verify & Log in'}</button>
                <div className="cc-otp-links">
                  <button type="button" onClick={() => { setLoginStep('identify'); setLoginError(''); }}>← Change</button>
                  <button type="button" className="strong" onClick={handleSendOtp} disabled={resendIn > 0 || loginBusy}>
                    {resendIn > 0 ? `Resend in ${resendIn}s` : 'Resend code'}
                  </button>
                </div>
              </>
            )}
            {loginError && <p className="cc-error">{loginError}</p>}
            <button type="button" className="cc-btn-ghost block" onClick={closeLogin}>Cancel</button>
          </div>
        </div>
      )}

      {/* ── header ── */}
      <header className="cc-header">
        <div className="cc-brand" onClick={() => navigate('/sales/crm/all')}>
          <div className="cc-brand-ico"><CartIcon size={20} /></div>
          <div>
            <p className="cc-brand-name">Global Customs</p>
            <p className="cc-brand-sub">Apparel &amp; Seat Covers</p>
          </div>
        </div>
        <div className="cc-secure"><LockIcon size={15} /><span>Secure Checkout</span></div>
      </header>

      {/* ── step tabs ── */}
      <nav className="cc-tabs" aria-label="Checkout steps">
        <button type="button" className={tab === 'cart' ? 'on' : ''} onClick={() => jump(cartRef)}>Cart</button>
        <button type="button" className={tab === 'checkout' ? 'on' : ''} disabled={!showCheckout} onClick={() => jump(checkoutRef)}>Checkout</button>
        <button type="button" disabled>Order Placed</button>
      </nav>

      <div className="cc-container">
        <div className="cc-layout">

          {/* ═══════ MAIN COLUMN ═══════ */}
          <div className="cc-main">

            {/* ── CART ── */}
            <section className="cc-card" ref={cartRef}>
              <div className="cc-card-head">
                <h2>Your Cart <span className="cc-pill">{totalItemCount}</span></h2>
              </div>
              <div className="cc-head-links">
                <button type="button" onClick={() => navigate('/sales/crm/all')}><ArrowLeftIcon /> Continue Shopping</button>
                {cart.length > 0 && (<><i aria-hidden="true" /><button type="button" onClick={() => setCart([])}>Clear all</button></>)}
              </div>

              {timeRemaining !== null && !isOfferExpired && (
                <div className="cc-timer">⏰ Limited Time Offer — expires in <b>{formatCountdown(timeRemaining)}</b></div>
              )}
              {isOfferExpired && <div className="cc-timer expired">⏰ This offer has expired</div>}

              {cart.length === 0 ? (
                <div className="cc-empty">
                  <div className="cc-empty-ico"><CartIcon size={34} /></div>
                  <h3>Your cart is empty</h3>
                  <p>Looks like you haven't added anything yet.</p>
                  <button type="button" className="cc-btn-outline" onClick={() => navigate('/sales/crm/all')}>Continue Shopping</button>
                </div>
              ) : (
                <>
                  <div className="cc-items">
                    {physicalItems.map(renderPhysical)}
                    {membershipTotal > 0 && <MembershipRow fee={membershipTotal} onRemove={removeMembership} />}
                    {digitalItems.map(renderDigital)}
                  </div>

                  {/* totals */}
                  <div className="cc-sum">
                    {!targetInvoiceId && (
                      promoApplied ? (
                        <div className="cc-promo ok">
                          <CheckIcon size={15} /> Code <b>SAVE10</b> applied · 10% off
                          <button type="button" onClick={() => { setPromoApplied(false); setPromoCode(''); }}>Remove</button>
                        </div>
                      ) : (
                        <div className="cc-promo">
                          <div className="cc-wrap grow">
                            <TagIcon className="cc-ico" />
                            <input type="text" className="cc-input" placeholder="Promo code (e.g. SAVE10)" value={promoCode}
                              onChange={(e) => setPromoCode(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handleApplyPromo()} aria-label="Promo code" />
                          </div>
                          <button type="button" className="cc-btn-outline" onClick={handleApplyPromo}>Apply</button>
                        </div>
                      )
                    )}

                    <SumRow label="Item total" value={usd(itemTotal)} strong />
                    {promoApplied && <SumRow label="Promo (SAVE10)" value={`−${usd(promoDiscount)}`} tone="green" />}
                    {crmAmount > 0 && <SumRow label={`📋 ${crmDiscount?.label || 'Discount'}`} value={`−${usd(crmAmount)}`} tone="green" />}
                    {scheduledAmount > 0 && <SumRow label={`📅 ${scheduledDiscount?.label || 'Scheduled Discount'}`} value={`−${usd(scheduledAmount)}`} tone="green" />}
                    {extraCharge && extraAmount > 0 && <SumRow label={`📋 ${extraCharge.label}`} value={usd(extraAmount)} tone="blue" />}
                    {physicalCount > 0 && (
                      <SumRow label="Shipping" tone="muted" value={shipping === 0 ? <em className="cc-free">FREE</em> : usd(shipping)} />
                    )}
                    {physicalSubtotal > 0 && <SumRow label="Estimated Tax (8%)" value={usd(tax)} tone="muted" />}

                    {totalSavings > 0 && (
                      <div className="cc-save"><TagIcon /> <span>You're saving <b>{usd(totalSavings)}</b> on this order!</span></div>
                    )}

                    <div className="cc-grand">
                      <div><b>Grand Total</b><small>Incl. all taxes &amp; fees</small></div>
                      <strong>{usd(orderTotal)}</strong>
                    </div>
                  </div>
                </>
              )}
            </section>

            {showCheckout && (
              <>
                {/* ── CONTACT ── */}
                <section className="cc-card" ref={checkoutRef}>
                  <h3 className="cc-h3">Contact Information <i className="cc-req">*</i></h3>
                  {loggedInUser ? (
                    <p className="cc-lead ok">
                      ✓ Logged in as <b>{loggedInUser.email || loggedInUser.phone}</b>{' '}
                      <button type="button" className="cc-link" onClick={() => setLoggedInUser(null)}>Not you?</button>
                    </p>
                  ) : (
                    <p className="cc-lead">
                      We'll use this to send your order updates. Already have an account?{' '}
                      <button type="button" className="cc-link" onClick={openLogin}>Log in with existing account</button>
                    </p>
                  )}

                  <div className="cc-grid g2">
                    <div className="cc-field">
                      <label className="cc-label" htmlFor="cc-first">First Name <i className="cc-req">*</i></label>
                      <input id="cc-first" type="text" name="firstName" className="cc-input plain" placeholder="First name" value={formData.firstName} onChange={handleInputChange} autoComplete="given-name" />
                    </div>
                    <div className="cc-field">
                      <label className="cc-label" htmlFor="cc-last">Last Name <i className="cc-req">*</i></label>
                      <input id="cc-last" type="text" name="lastName" className="cc-input plain" placeholder="Last name" value={formData.lastName} onChange={handleInputChange} autoComplete="family-name" />
                    </div>
                  </div>

                  <div className="cc-field">
                    <label className="cc-label" htmlFor="cc-biz">Business Name (Optional)</label>
                    <div className="cc-wrap">
                      <StoreIcon className="cc-ico" />
                      <input id="cc-biz" type="text" name="businessName" className="cc-input" placeholder="Enter business name" value={formData.businessName} onChange={handleInputChange} autoComplete="organization" />
                    </div>
                  </div>

                  <div className="cc-grid g2">
                    <div className="cc-field">
                      <label className="cc-label" htmlFor="cc-email">Email Address <i className="cc-req">*</i></label>
                      <div className="cc-wrap">
                        <MailIcon className="cc-ico" />
                        <input id="cc-email" type="email" name="email" className="cc-input" placeholder="Enter your email" value={formData.email} onChange={handleInputChange} autoComplete="email" />
                        {formData.email && <CheckCircleIcon className="cc-ico right ok" />}
                      </div>
                    </div>
                    <div className="cc-field">
                      <label className="cc-label" htmlFor="cc-phone">Phone Number <i className="cc-req">*</i></label>
                      <div className="cc-wrap">
                        <PhoneIcon className="cc-ico" />
                        <input id="cc-phone" type="tel" name="phone" className="cc-input" placeholder="e.g. +1 234 567 8900" value={formData.phone} onChange={handleInputChange} autoComplete="tel" />
                        {formData.phone && <CheckCircleIcon className="cc-ico right ok" />}
                      </div>
                    </div>
                  </div>
                </section>

                {/* ── SHIPPING ── */}
                {physicalCount > 0 && (
                  <section className="cc-card">
                    <h3 className="cc-h3">Shipping Address <i className="cc-req">*</i></h3>
                    <div className="cc-grid addr">
                      <div className="cc-wrap">
                        <MapPinIcon className="cc-ico" />
                        <select name="addressType" className="cc-input cc-select" value={formData.addressType} onChange={handleInputChange} aria-label="Address type">
                          <option value="Home">Home</option><option value="Work">Work</option><option value="Other">Other</option>
                        </select>
                      </div>
                      <input type="text" name="address" className="cc-input plain" placeholder="Enter street address *" value={formData.address} onChange={handleInputChange} autoComplete="address-line1" aria-label="Street address" />
                    </div>
                    <div className="cc-grid g3">
                      <div className="cc-field">
                        <label className="cc-label" htmlFor="cc-city">City <i className="cc-req">*</i></label>
                        <input id="cc-city" type="text" name="city" className="cc-input plain" placeholder="City" value={formData.city} onChange={handleInputChange} autoComplete="address-level2" />
                      </div>
                      <div className="cc-field">
                        <label className="cc-label" htmlFor="cc-state">State <i className="cc-req">*</i></label>
                        <input id="cc-state" type="text" name="state" className="cc-input plain" placeholder="State / Province" value={formData.state} onChange={handleInputChange} autoComplete="address-level1" />
                      </div>
                      <div className="cc-field">
                        <label className="cc-label" htmlFor="cc-zip">Zip Code <i className="cc-req">*</i></label>
                        <input id="cc-zip" type="text" name="zip" className="cc-input plain" placeholder="Postal Code" value={formData.zip} onChange={handleInputChange} autoComplete="postal-code" />
                      </div>
                    </div>
                    <button type="button" className="cc-add-line">+ Add apartment, suite, etc. <span>(optional)</span></button>
                  </section>
                )}

                {/* ── PAYMENT ── */}
                <section className="cc-card">
                  <h3 className="cc-h3">Payment Method <i className="cc-req">*</i></h3>

                  <div className={`cc-pay${paymentMethod === 'apple' ? ' on' : ''}`} onClick={() => setPaymentMethod('apple')}>
                    <label className="cc-radio">
                      <input type="radio" name="payment" checked={paymentMethod === 'apple'} onChange={() => setPaymentMethod('apple')} />
                      <AppleIcon /> Apple Pay
                    </label>
                  </div>

                  <div className={`cc-pay${paymentMethod === 'paypal' ? ' on' : ''}`} onClick={() => setPaymentMethod('paypal')}>
                    <label className="cc-radio">
                      <input type="radio" name="payment" checked={paymentMethod === 'paypal'} onChange={() => setPaymentMethod('paypal')} />
                      <span className="cc-pp" aria-hidden="true">P</span> PayPal
                    </label>
                  </div>

                  <div className={`cc-pay${paymentMethod === 'card' ? ' on' : ''}`} onClick={() => setPaymentMethod('card')}>
                    <div className="cc-pay-head">
                      <label className="cc-radio">
                        <input type="radio" name="payment" checked={paymentMethod === 'card'} onChange={() => setPaymentMethod('card')} />
                        <CreditCardIcon className="cc-pay-ic" /> Credit / Debit Card
                      </label>
                      <div className="cc-logos">
                        <img src="https://upload.wikimedia.org/wikipedia/commons/2/2a/Mastercard-logo.svg" alt="Mastercard" />
                        <img src="https://upload.wikimedia.org/wikipedia/commons/4/41/Visa_Logo.png" alt="Visa" />
                      </div>
                    </div>

                    {paymentMethod === 'card' && (
                      <div className="cc-card-fields" onClick={(e) => e.stopPropagation()}>
                        <div className="cc-field">
                          <label className="cc-label" htmlFor="cc-num">Card Number <i className="cc-req">*</i></label>
                          <div className="cc-wrap">
                            <input id="cc-num" type="tel" name="cardNumber" className="cc-input plain" placeholder="0000 0000 0000 0000" value={formData.cardNumber}
                              onChange={handleInputChange} maxLength="19" inputMode="numeric" autoComplete="cc-number" />
                            <CreditCardIcon className="cc-ico right" />
                          </div>
                        </div>
                        <div className="cc-grid g2">
                          <div className="cc-field">
                            <label className="cc-label" htmlFor="cc-exp">Expiry Date <i className="cc-req">*</i></label>
                            <input id="cc-exp" type="tel" name="expDate" className="cc-input plain" placeholder="MM / YY" value={formData.expDate}
                              onChange={handleInputChange} maxLength="7" inputMode="numeric" autoComplete="cc-exp" />
                          </div>
                          <div className="cc-field">
                            <label className="cc-label" htmlFor="cc-cvv">CVV <i className="cc-req">*</i></label>
                            <div className="cc-wrap">
                              <input id="cc-cvv" type="tel" name="cvv" className="cc-input plain cc-cvv" placeholder="123" value={formData.cvv}
                                onChange={handleInputChange} maxLength="4" inputMode="numeric" autoComplete="cc-csc" />
                              <HelpIcon className="cc-ico right" />
                            </div>
                          </div>
                        </div>
                        <div className="cc-field half">
                          <label className="cc-label" htmlFor="cc-name">Cardholder Name <i className="cc-req">*</i></label>
                          <input id="cc-name" type="text" name="cardName" className="cc-input plain" placeholder="Name on card" value={formData.cardName} onChange={handleInputChange} autoComplete="cc-name" />
                        </div>

                        <h4 className="cc-h4">Billing Address</h4>
                        {physicalCount > 0 && (
                          <label className="cc-checkrow">
                            <input type="checkbox" checked={sameAsShipping} onChange={(e) => setSameAsShipping(e.target.checked)} /> Same as shipping address
                          </label>
                        )}
                        {!useShipping && (
                          <>
                            <input type="text" name="billingAddress" className="cc-input plain" placeholder="Street address" value={formData.billingAddress} onChange={handleInputChange} autoComplete="billing address-line1" aria-label="Billing street address" />
                            <div className="cc-grid g3">
                              <input type="text" name="billingCity" className="cc-input plain" placeholder="City" value={formData.billingCity} onChange={handleInputChange} autoComplete="billing address-level2" aria-label="Billing city" />
                              <input type="text" name="billingState" className="cc-input plain" placeholder="State / Province" value={formData.billingState} onChange={handleInputChange} autoComplete="billing address-level1" aria-label="Billing state" />
                              <input type="text" name="billingZip" className="cc-input plain" placeholder="Postal code" value={formData.billingZip} onChange={handleInputChange} maxLength="10" autoComplete="billing postal-code" aria-label="Billing postal code" />
                            </div>
                          </>
                        )}
                        <label className="cc-checkrow">
                          <input type="checkbox" checked={saveCard} onChange={(e) => setSaveCard(e.target.checked)} /> Save this card for future purchases
                        </label>
                      </div>
                    )}
                  </div>
                </section>
              </>
            )}
          </div>

          {/* ═══════ ASIDE: order bar + pay ═══════ */}
          {cart.length > 0 && (
            <aside className="cc-aside">
              <div className={`cc-order${orderOpen ? ' open' : ''}`}>
                <div className="cc-order-bar">
                  <CartOutlineIcon className="cc-order-ico" />
                  <div className="cc-order-text">
                    <b>Order: {orderLabel || 'Your items'}</b>
                    <span>
                      Item Total: {usd0(itemTotal)}
                      {physicalCount > 0 && <> <i>|</i> Shipping: {usd0(shipping)}</>}
                      {physicalSubtotal > 0 && <> <i>|</i> Tax: {usd0(tax)}</>}
                    </span>
                  </div>
                  <button type="button" className="cc-more" onClick={() => setOrderOpen((o) => !o)} aria-expanded={orderOpen}>
                    {orderOpen ? 'View Less' : 'View More'} <ChevronIcon open={orderOpen} />
                  </button>
                </div>

                <div className="cc-order-details">
                  <SumRow label="Item total" value={usd(itemTotal)} />
                  {embroideryTotal > 0 && <SumRow label="Incl. embroidery" value={usd(embroideryTotal)} tone="muted" />}
                  {installTotal > 0 && <SumRow label="Incl. installation" value={usd(installTotal)} tone="muted" />}
                  {membershipTotal > 0 && <SumRow label="Incl. membership" value={usd(membershipTotal)} tone="muted" />}
                  {promoApplied && <SumRow label="Promo (SAVE10)" value={`−${usd(promoDiscount)}`} tone="green" />}
                  {crmAmount > 0 && <SumRow label={crmDiscount?.label || 'Discount'} value={`−${usd(crmAmount)}`} tone="green" />}
                  {scheduledAmount > 0 && <SumRow label={scheduledDiscount?.label || 'Scheduled Discount'} value={`−${usd(scheduledAmount)}`} tone="green" />}
                  {physicalCount > 0 && <SumRow label="Shipping" tone="muted" value={shipping === 0 ? 'FREE' : usd(shipping)} />}
                  {physicalSubtotal > 0 && <SumRow label="Estimated Tax (8%)" value={usd(tax)} tone="muted" />}
                  <div className="cc-order-total"><span>Total</span><b>{usd(orderTotal)}</b></div>
                </div>
              </div>

              <div className="cc-guarantee"><ShieldCheckIcon /> <b>Precision Fit — Sold Over 10,000 Covers.</b></div>

              {targetInvoiceId ? (
                <div className="cc-crm">
                  <p className="cc-crm-tag">📋 Adding to CRM invoice</p>
                  <button type="button" className="cc-pay-btn" onClick={handleAddToInvoice} disabled={apparelItems.length === 0}>
                    Add {apparelItems.length} apparel item{apparelItems.length === 1 ? '' : 's'} to Invoice <ArrowRightIcon />
                  </button>
                  <button type="button" className="cc-btn-outline block" onClick={() => navigate(`/sales/crm/create-invoice/${targetInvoiceId}`)}>
                    ← Back to invoice without adding
                  </button>
                </div>
              ) : (
                <button type="button" className="cc-pay-btn" onClick={handlePayClick} disabled={cart.length === 0}>
                  <LockIcon size={20} /> Pay {usd(orderTotal)}
                </button>
              )}
              <p className="cc-ssl"><LockIcon size={14} /> Secured with SSL encryption</p>
            </aside>
          )}
        </div>
      </div>

      {success && (
        <OrderSuccessModal
          order={success}
          onClose={() => navigate('/sales/crm/all')}
          onSetPassword={() => navigate('/sales/crm/order-success', { state: { ...success.nav, intent: 'set-password' } })}
          onAccount={() => navigate('/sales/crm/order-success', { state: { ...success.nav, intent: 'account' } })}
        />
      )}

      <QuantityDrawer
        item={cart.find((i) => i.cartItemId === qtyEditId) || null}
        onClose={() => setQtyEditId(null)}
        onSave={(r) => handleSaveApparelQty(qtyEditId, r)}
        onBrowseSimilar={() => navigate('/sales/crm/all')}
      />
      <DesignPreviewModal
        item={previewItem}
        onClose={() => setPreviewItem(null)}
        onEdit={previewItem ? () => { const it = previewItem; setPreviewItem(null); handleEditApparel(it); } : undefined}
      />
    </div>
  );
};

/* ───────────── icons ───────────── */
const svgp = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', viewBox: '0 0 24 24', 'aria-hidden': true };
const CartIcon = ({ size = 22 }) => (<svg width={size} height={size} {...svgp}><path d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.2 9.3a1 1 0 001 1.2h13.4a1 1 0 00.9-1.2L17 13M9 21h.01M15 21h.01" /></svg>);
const CartOutlineIcon = ({ className }) => (<svg className={className} width="30" height="30" {...svgp}><path d="M3 4h2l2.4 11h10.2l2-8H6.2" /><circle cx="9" cy="20" r="1.4" /><circle cx="17" cy="20" r="1.4" /></svg>);
const LockIcon = ({ size = 16 }) => (<svg width={size} height={size} {...svgp}><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0110 0v4" /></svg>);
const TrashIcon = () => (<svg width="14" height="14" {...svgp}><path d="M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2M10 11v6M14 11v6" /></svg>);
const EyeIcon = () => (<svg width="14" height="14" {...svgp}><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>);
const EditIcon = () => (<svg width="14" height="14" {...svgp}><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7" /><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z" /></svg>);
const SearchIcon = () => (<svg width="14" height="14" {...svgp}><circle cx="11" cy="11" r="8" /><path d="M21 21l-4.35-4.35" /></svg>);
const ArrowLeftIcon = () => (<svg width="15" height="15" {...svgp}><path d="M19 12H5M12 19l-7-7 7-7" /></svg>);
const ArrowRightIcon = () => (<svg width="18" height="18" {...svgp}><path d="M5 12h14M12 5l7 7-7 7" /></svg>);
const CheckIcon = ({ size = 14 }) => (<svg width={size} height={size} {...svgp} strokeWidth="2.6"><path d="M20 6L9 17l-5-5" /></svg>);
const TagIcon = ({ className }) => (<svg className={className} width="16" height="16" {...svgp}><path d="M20.59 13.41l-7.17 7.17a2 2 0 01-2.83 0L2 12V2h10l8.59 8.59a2 2 0 010 2.82z" /><path d="M7 7h.01" /></svg>);
const MailIcon = ({ className }) => (<svg className={className} width="17" height="17" {...svgp}><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" /><path d="M22 6l-10 7L2 6" /></svg>);
const PhoneIcon = ({ className }) => (<svg className={className} width="17" height="17" {...svgp}><path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07 19.5 19.5 0 01-6-6 19.79 19.79 0 01-3.07-8.67A2 2 0 014.11 2h3a2 2 0 012 1.72 12.84 12.84 0 00.7 2.81 2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45 12.84 12.84 0 002.81.7A2 2 0 0122 16.92z" /></svg>);
const StoreIcon = ({ className }) => (<svg className={className} width="17" height="17" {...svgp}><path d="M3 9l1.5-5h15L21 9M3 9v11h18V9M3 9c0 1.7 1.3 3 3 3s3-1.3 3-3c0 1.7 1.3 3 3 3s3-1.3 3-3c0 1.7 1.3 3 3 3s3-1.3 3-3" /><path d="M9 20v-5h6v5" /></svg>);
const MapPinIcon = ({ className }) => (<svg className={className} width="17" height="17" {...svgp}><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z" /><circle cx="12" cy="10" r="3" /></svg>);
const CheckCircleIcon = ({ className }) => (<svg className={className} width="17" height="17" {...svgp}><path d="M22 11.08V12a10 10 0 11-5.93-9.14M22 4L12 14.01l-3-3" /></svg>);
const CreditCardIcon = ({ className }) => (<svg className={className} width="17" height="17" {...svgp}><rect x="1" y="4" width="22" height="16" rx="2" /><path d="M1 10h22" /></svg>);
const HelpIcon = ({ className }) => (<svg className={className} width="17" height="17" {...svgp}><circle cx="12" cy="12" r="10" /><path d="M9.09 9a3 3 0 015.83 1c0 2-3 3-3 3M12 17h.01" /></svg>);
const ShieldCheckIcon = () => (<svg className="cc-shield" width="28" height="28" {...svgp}><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /><path d="M9 12l2 2 4-4" /></svg>);
const ChevronIcon = ({ open }) => (<svg width="14" height="14" {...svgp} strokeWidth="2.6" style={{ transform: open ? 'rotate(-90deg)' : 'rotate(0deg)', transition: 'transform .2s' }}><path d="M9 6l6 6-6 6" /></svg>);
const AppleIcon = () => (<svg className="cc-pay-ic" width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701" /></svg>);
const ListingCarIcon = () => (
  <svg width="48" height="48" fill="none" viewBox="0 0 64 64" style={{ opacity: 0.6 }} aria-hidden="true">
    <rect width="64" height="64" rx="12" fill="#e0e7ff" />
    <path d="M14 38h36M18 38l4-10h20l4 10" stroke="#6366f1" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M20 38v4a1 1 0 001 1h4a1 1 0 001-1v-4M38 38v4a1 1 0 001 1h4a1 1 0 001-1v-4" stroke="#6366f1" strokeWidth="2.5" strokeLinecap="round" />
    <circle cx="23" cy="34" r="1.5" fill="#6366f1" /><circle cx="41" cy="34" r="1.5" fill="#6366f1" />
  </svg>
);
const MembershipIcon = () => (
  <svg width="48" height="48" fill="none" viewBox="0 0 64 64" style={{ opacity: 0.6 }} aria-hidden="true">
    <rect width="64" height="64" rx="12" fill="#e0e7ff" />
    <rect x="12" y="20" width="40" height="26" rx="4" stroke="#6366f1" strokeWidth="2.5" />
    <path d="M12 28h40M20 36h10M20 40h6" stroke="#6366f1" strokeWidth="2.5" strokeLinecap="round" />
    <circle cx="44" cy="38" r="4" stroke="#6366f1" strokeWidth="2" />
  </svg>
);

export default CartCheckoutPage;