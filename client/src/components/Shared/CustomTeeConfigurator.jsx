import { useState, useMemo, useEffect, useRef } from 'react';
import { useParams, useLocation, useNavigate } from 'react-router-dom';
import { API_BASE_URL } from '../../config';
import { toSafeHtml } from '../../utils/richText';
import SizeChartDrawer from '../Apparel/SizeChartDrawer';
import { getSizes } from '../Apparel/apparelPricing';
import { primaryImageUrl } from '../../utils/productImages';

// ── LOCAL ICONS ──────────────────────────────────────────────────────────────
const makeIcon = (children) => {
  const Icon = ({ size = 24, strokeWidth = 2, color = 'currentColor', fill = 'none' } = {}) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
  );
  return Icon;
};

const ChevronDownIcon = makeIcon(<path d="M6 9l6 6 6-6" />);
const ChevronUpIcon = makeIcon(<path d="M6 15l6-6 6 6" />);
const ChevronLeftIcon = makeIcon(<path d="M15 18l-6-6 6-6" />);
const ChevronRightIcon = makeIcon(<path d="M9 18l6-6-6-6" />);
const ArrowLeftIcon = makeIcon(<><path d="M19 12H5" /><path d="m12 19-7-7 7-7" /></>);
const CloseIcon = makeIcon(<><path d="M18 6L6 18" /><path d="M6 6l12 12" /></>);
const TrashIcon = makeIcon(<><path d="M3 6h18" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" /><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /></>);
const CloudUploadIcon = makeIcon(<><path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242" /><path d="M12 12v9" /><path d="m8 16 4-4 4 4" /></>);
const CartIcon = makeIcon(<><circle cx="8" cy="21" r="1" /><circle cx="19" cy="21" r="1" /><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12" /></>);
const TruckIcon = makeIcon(<><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2" /><path d="M15 18H9" /><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14" /><circle cx="17" cy="18" r="2" /><circle cx="7" cy="18" r="2" /></>);
const TruckFastIcon = makeIcon(<><path d="M14 18V6a2 2 0 0 0-2-2H8" /><path d="M15 18H9" /><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14" /><circle cx="17" cy="18" r="2" /><circle cx="7" cy="18" r="2" /><path d="M6 8H2M6 11.5H1M6 15H3" /></>);
const ShieldCheckIcon = makeIcon(<><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1 1 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" /><path d="m9 12 2 2 4-4" /></>);
const StarIcon = makeIcon(<path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />);
const UsersIcon = makeIcon(<><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></>);
const MessageCircleIcon = makeIcon(<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" />);
const MessageSquareIcon = makeIcon(<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />);
const MailIcon = makeIcon(<><rect width="20" height="16" x="2" y="4" rx="2" /><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" /></>);
const PhoneIcon = makeIcon(<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />);
const InstagramIcon = makeIcon(<><rect x="2" y="2" width="20" height="20" rx="5" /><circle cx="12" cy="12" r="4" /><path d="M17.5 6.5h.01" /></>);
const PlayIcon = makeIcon(<polygon points="6 4 20 12 6 20 6 4" />);

// ── DATA & HELPERS ───────────────────────────────────────────────────────────
const DEFAULT_SIZES = ['S', 'M', 'L', 'XL', '2XL', '3XL'];
const SIZE_EXTRAS = { '2xl': 2, '2x': 2, 'xxl': 2, '3xl': 4, '3x': 4, 'xxxl': 4 };
export const MIN_ORDER = 40;

// ── STORE SETTINGS (edit these) ──
const BRAND_LOGO = ''; // optional: URL of your logo image. Empty = text logo "Global Customs™"
const DELIVERY_ZIP = '95691';
const EXPRESS_FEE = 24.99;       // "Fastest delivery"
const STANDARD_FEE = 7.99;       // standard delivery
const FREE_SHIP_OVER = 100;      // standard delivery is free over this order total
const EXPRESS_DAYS = 1;          // business days
const STANDARD_DAYS = 5;         // business days

const COLOR_MAP = {
  black: '#111318', white: '#f4f4f5', gray: '#6b7280', grey: '#6b7280',
  navy: '#1e3a5f', blue: '#2563eb', charcoal: '#5b6470', red: '#dc2626',
  green: '#16a34a', 'dark green': '#14532d', maroon: '#881337', orange: '#f97316',
};

const DECORATIONS = ['Embroidery', 'DTF', 'Screen Printing'];
const DECORATION_LABEL = { Embroidery: 'Embroidery', DTF: 'DTF Printing', 'Screen Printing': 'Screen Printing' };
// the admin saves these as text (older records may say "DTF Printing")
const normalizeDecoration = (v) => {
  const t = String(v).trim().toLowerCase();
  if (t.startsWith('emb')) return 'Embroidery';
  if (t.startsWith('dtf')) return 'DTF';
  if (t.startsWith('screen')) return 'Screen Printing';
  return null;
};
const FALLBACK_PLACEMENTS = [
  { id: 'Left Chest', label: 'Left Chest', view: 'Front', x: 20, y: 42, w: 15, h: 15, extra_fee: 0 },
  { id: 'Front Center', label: 'Front Center', view: 'Front', x: 50, y: 44, w: 34, h: 34, extra_fee: 0 },
  { id: 'Center Back', label: 'Center Back', view: 'Back', x: 50, y: 44, w: 40, h: 40, extra_fee: 0 },
  { id: 'Left Sleeve', label: 'Left Sleeve', view: 'Left Sleeve', x: 22, y: 16, w: 18, h: 18, extra_fee: 0 },
  { id: 'Right Sleeve', label: 'Right Sleeve', view: 'Right Sleeve', x: 78, y: 16, w: 18, h: 18, extra_fee: 0 },
];

const ORIGIN = API_BASE_URL.replace(/\/api\/?$/, '');
const MAX_LOGO_MB = 5;

const parseSizes = (field) => {
  if (!field) return DEFAULT_SIZES;
  let list;
  try {
    const parsed = JSON.parse(String(field));
    list = Array.isArray(parsed) ? parsed : [parsed];
  } catch { list = String(field).split(','); }
  const out = list.map(entry => String(entry?.size || entry?.name || entry?.label || entry || '').trim()).filter(Boolean);
  return out.length ? out : DEFAULT_SIZES;
};

const HEX_RE = /^#[0-9a-f]{3,8}$/i;
const hexToRgb = (hex) => {
  let h = String(hex).replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const NAMED_COLORS = [
  ['Black', '#000000'], ['White', '#ffffff'], ['Gray', '#808080'], ['Silver', '#c0c0c0'],
  ['Red', '#dc2626'], ['Maroon', '#7f1d1d'], ['Orange', '#f97316'], ['Yellow', '#eab308'],
  ['Green', '#16a34a'], ['Dark Green', '#14532d'], ['Teal', '#0d9488'], ['Blue', '#2563eb'],
  ['Navy', '#1e3a5f'], ['Purple', '#7c3aed'], ['Pink', '#ec4899'], ['Brown', '#78350f'], ['Beige', '#d6c7a1'],
];
const nearestColorName = (hex) => {
  const [r, g, b] = hexToRgb(hex);
  let best = NAMED_COLORS[0][0], bestD = Infinity;
  NAMED_COLORS.forEach(([name, h]) => {
    const [r2, g2, b2] = hexToRgb(h);
    const d = (r - r2) ** 2 + (g - g2) ** 2 + (b - b2) ** 2;
    if (d < bestD) { bestD = d; best = name; }
  });
  return best;
};
const isLightHex = (hex) => { const [r, g, b] = hexToRgb(hex); return 0.299 * r + 0.587 * g + 0.114 * b > 235; };

const parseColors = (colorsField) => {
  if (!colorsField) return [{ name: 'Black', hex: COLOR_MAP.black }];
  let list;
  try {
    const parsed = JSON.parse(typeof colorsField === 'string' ? colorsField : JSON.stringify(colorsField));
    list = Array.isArray(parsed) ? parsed : [parsed];
  } catch { list = String(colorsField).split(',').map(s => s.trim()).filter(Boolean); }

  return list.map(entry => {
    const obj = entry && typeof entry === 'object' ? entry : null;
    const rawName = String(obj?.name || obj?.label || obj?.value || entry || '').trim();
    const hex = (obj && HEX_RE.test(obj.hex)) ? obj.hex : (HEX_RE.test(rawName) ? rawName : (COLOR_MAP[rawName.toLowerCase()] || '#334155'));
    const name = HEX_RE.test(rawName) ? nearestColorName(hex) : rawName;
    return { name: name || hex, hex, front_image: obj?.front_image || null, back_image: obj?.back_image || null };
  });
};

const resolveImageUrl = (img) => {
  const clean = String(img || '').replace(/['"[\]]/g, '').trim();
  if (!clean || clean === 'null') return null;
  if (clean.startsWith('http')) return clean;
  return primaryImageUrl(clean);
};

const sizeExtra = (size) => SIZE_EXTRAS[String(size).toLowerCase()] || 0;
const num = (v, fallback = 0) => Number.isFinite(parseFloat(v)) ? parseFloat(v) : fallback;
const money = (v) => `$${Number(v || 0).toFixed(2)}`;

// delivery dates: skip weekends
const addBusinessDays = (from, n) => {
  const d = new Date(from);
  let left = n;
  while (left > 0) {
    d.setDate(d.getDate() + 1);
    const w = d.getDay();
    if (w !== 0 && w !== 6) left--;
  }
  return d;
};
const ordinal = (n) => {
  const s = ['th', 'st', 'nd', 'rd'], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};
const fmtDeliveryDate = (d) =>
  `${d.toLocaleDateString('en-US', { weekday: 'short' })}, ${d.toLocaleDateString('en-US', { month: 'short' })} ${ordinal(d.getDate())}`;

const BOTTOM_STRIP = [
  { icon: TruckFastIcon, lines: ['Fast', 'Production'] },
  { icon: ShieldCheckIcon, lines: ['Premium', 'Quality'] },
  { icon: StarIcon, lines: ['Perfect', 'for Teams'] },
  { icon: UsersIcon, lines: ['Need', 'Help?'], help: true },
];

// ── SUB-COMPONENT: SHIRT GLYPH (FALLBACK) ────────────────────────────────────
const ShirtGlyph = ({ color = '#111318', view = 'Front' }) => (
  <svg viewBox="0 0 200 200" style={{ width: '100%', height: '100%' }} fill="none">
    <path d="M70 30 L55 15 L20 35 L35 65 L50 55 L50 175 L150 175 L150 55 L165 65 L180 35 L145 15 L130 30 Q100 55 70 30 Z" fill={color} />
    {view === 'Front' && <path d="M70 30 Q100 55 130 30 Q100 40 70 30 Z" fill="#ffffff" opacity="0.25" />}
  </svg>
);

// ── SUB-COMPONENT: DESIGN ATTACHED ROW ───────────────────────────────────────
const DesignAttached = ({ logo, onRemove }) => (
  <div className="tc-attached">
    <div className="tc-attached-img">
      <img src={logo.preview || logo?.url} alt="Uploaded design" />
    </div>
    <div className="tc-attached-t">Design Attached</div>
    <button type="button" className="tc-attached-x" onClick={onRemove} aria-label="Remove design"><TrashIcon size={18} /></button>
  </div>
);

// ── CONTACT OPTIONS ── fill in your real details. An option with an empty value is hidden.
const CONTACT = {
  whatsapp: '19167506452',
  messenger: 'p/Global-Customs-100075705472987',
  instagram: 'global_customs_us',
  phone: '+19167506452',
  email: 'globalcustoms77@gmail.com',
};

const ContactModal = ({ open, onClose, productName }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [open, onClose]);

  if (!open) return null;

  const msg = `Hi! I have a question about "${productName}".`;
  const page = typeof window !== 'undefined' ? window.location.href : '';
  const tel = String(CONTACT.phone || '').replace(/[^\d+]/g, '');
  const waNumber = String(CONTACT.whatsapp || '').replace(/\D/g, '');

  const options = [
    waNumber && { key: 'wa', title: 'WhatsApp', sub: 'Chat with us', color: '#25D366', icon: MessageCircleIcon, external: true, href: `https://wa.me/${waNumber}?text=${encodeURIComponent(`${msg}\n${page}`)}` },
    CONTACT.messenger && { key: 'ms', title: 'Facebook Messenger', sub: 'Message our page', color: '#0084ff', icon: MessageCircleIcon, external: true, href: `https://m.me/${CONTACT.messenger}` },
    CONTACT.instagram && { key: 'ig', title: 'Instagram', sub: 'Message us on Instagram', color: '#e1306c', icon: InstagramIcon, external: true, href: `https://ig.me/m/${CONTACT.instagram}` },
    tel && { key: 'sms', title: 'Text', sub: CONTACT.phone, color: '#0ea5e9', icon: MessageSquareIcon, href: `sms:${tel}?&body=${encodeURIComponent(msg)}` },
    CONTACT.email && { key: 'em', title: 'Email', sub: CONTACT.email, color: '#f97316', icon: MailIcon, href: `mailto:${CONTACT.email}?subject=${encodeURIComponent(`Question about ${productName}`)}&body=${encodeURIComponent(`${msg}\n${page}`)}` },
    tel && { key: 'call', title: 'Call', sub: CONTACT.phone, color: '#0b1033', icon: PhoneIcon, href: `tel:${tel}` },
  ].filter(Boolean);

  return (
    <div className="tc-contact-overlay" onClick={onClose}>
      <div className="tc-contact" role="dialog" aria-modal="true" aria-label="Talk to our team" onClick={(e) => e.stopPropagation()}>
        <div className="tc-contact-head">
          <div>
            <h3>Talk to our team</h3>
            <p>Choose how you'd like to reach us.</p>
          </div>
          <button className="tc-x" onClick={onClose} aria-label="Close"><CloseIcon size={18} /></button>
        </div>

        {options.length === 0 && <p style={{ fontSize: 14, color: '#64748b' }}>Contact options aren't set up yet.</p>}

        {options.map((o) => (
          <a key={o.key} className="tc-contact-row" href={o.href} {...(o.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
            <span className="tc-contact-ic" style={{ background: o.color }}><o.icon size={20} /></span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span className="t" style={{ display: 'block' }}>{o.title}</span>
              <span className="s" style={{ display: 'block' }}>{o.sub}</span>
            </span>
            <ChevronRightIcon size={18} color="#94a3b8" />
          </a>
        ))}
      </div>
    </div>
  );
};

// ── CART HELPERS ─────────────────────────────────────────────────────────────
// Used when this page is opened from its own route (no cart props passed in).
// Mirrors Storefront's handleCustomTeeAdd and writes to the same localStorage cart.
const addCustomTeeToStoredCart = (product, config) => {
  const sig = JSON.stringify(config || {});
  let hash = 0;
  for (let i = 0; i < sig.length; i++) {
    hash = (Math.imul(31, hash) + sig.charCodeAt(i)) | 0;
  }
  const cartItemId = `tee-${product.id}-${Math.abs(hash).toString(36)}`;
  let stored = [];
  try { stored = JSON.parse(localStorage.getItem('seatcover_cart')) || []; } catch { stored = []; }
  if (stored.some((item) => item.cartItemId === cartItemId)) return;
  stored.push({
    ...product,
    name: product.name || 'Custom Tee',
    image: product.image || '',
    cartItemId,
    price: Number(config?.estTotal) || 0,
    originalPrice: 0,
    qty: 1,
    type: 'A',
    isCustomApparel: true,
    totalPieces: config?.totalPieces || 0,
    apparel: config || {},
  });
  try {
    localStorage.setItem('seatcover_cart', JSON.stringify(stored));
  } catch (err) {
    console.error('[cart] save failed', err);
  }
};

const QTY_KEY = (pid) => `apparel-qty:${pid}`;
const readSavedQty = (pid) => {
  try { return JSON.parse(sessionStorage.getItem(QTY_KEY(pid))) || {}; } catch { return {}; }
};

// ── MAIN CONFIGURATOR PAGE COMPONENT ─────────────────────────────────────────
export default function CustomTeeConfigurator({ cart = [], handleCustomTeeAdd, goToCart, onBack }) {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();

  // If product is passed via state, use it. Otherwise, fetch it.
  const [product, setProduct] = useState(location.state?.product || null);
  const [loading, setLoading] = useState(!product);
  const [descOpen, setDescOpen] = useState(false);

  useEffect(() => {
    if (!id) return;
    fetch(`${API_BASE_URL}/products/${id}`)
      .then((res) => res.json())
      .then((data) => {
        const fresh = data?.data || data?.product;
        if (!data?.success || !fresh) return;
        // only refresh the fields that change; keep the mapped fields (image, images, price...) as they are
        setProduct((prev) => prev ? ({
          ...prev,
          colors: fresh.colors ?? prev.colors,
          sizes: fresh.sizes ?? prev.sizes,
          size_chart_image: fresh.size_chart_image ?? null,
        }) : fresh);
      })
      .catch(() => { })
      .finally(() => setLoading(false));
  }, [id]);

  const sizes = useMemo(() => parseSizes(product?.sizes), [product]);
  const colors = useMemo(() => parseColors(product?.colors), [product]);
  const detailHtml = useMemo(
    () => toSafeHtml(product?.detail_page_description || product?.detailDescription),
    [product]
  );

  const decorations = useMemo(() => {
    const src = product?.decoration_type ?? product?.modification_type ?? '';
    const raw = Array.isArray(src) ? src.join(',') : String(src);
    const found = raw.replace(/[\[\]"]/g, '').split(',').map(normalizeDecoration).filter(Boolean);
    const list = DECORATIONS.filter((d) => found.includes(d));
    return list.length ? list : DECORATIONS;
  }, [product]);

  const minOrder = useMemo(() => {
    const m = parseInt(product?.moq, 10);
    return m > 0 ? m : MIN_ORDER;
  }, [product]);

  const baseImages = useMemo(() => {
    const clean = (arr) => arr.map((s) => String(s).replace(/['"[\]]/g, '').trim()).filter(Boolean);
    if (Array.isArray(product?.images) && product.images.length) return clean(product.images);
    const raw = product?.image;
    if (Array.isArray(raw)) return clean(raw);
    try {
      const parsed = JSON.parse(String(raw || '[]'));
      return clean(Array.isArray(parsed) ? parsed : [parsed]);
    } catch {
      return clean(String(raw || '').split(','));
    }
  }, [product]);

  const availablePlacements = useMemo(() => {
    if (!product?.print_areas) return FALLBACK_PLACEMENTS;
    try {
      const parsed = typeof product.print_areas === 'string' ? JSON.parse(product.print_areas) : product.print_areas;
      if (!Array.isArray(parsed) || parsed.length === 0) return FALLBACK_PLACEMENTS;
      return parsed.map(pa => {
        let mappedView = 'Front';
        if (pa.view === 'back') mappedView = 'Back';
        if (pa.view === 'left_sleeve') mappedView = 'Left Sleeve';
        if (pa.view === 'right_sleeve') mappedView = 'Right Sleeve';
        return {
          id: String(pa.id || pa.label), label: pa.label || 'Custom Box', view: mappedView,
          // admin boxes store the top-left corner; the preview positions the logo by its center
          x: (parseFloat(pa.x) || 0) + (parseFloat(pa.w) || 20) / 2,
          y: (parseFloat(pa.y) || 0) + (parseFloat(pa.h) || parseFloat(pa.w) || 20) / 2,
          w: parseFloat(pa.w) || 20,
          h: parseFloat(pa.h) || parseFloat(pa.w) || 20,
          extra_fee: parseFloat(pa.extra_fee) || 0,
          image: pa.image || null
        };
      });
    } catch { return FALLBACK_PLACEMENTS; }
  }, [product]);

  // ── STATE ──
  const [quantities, setQuantities] = useState(() => {
    const saved = readSavedQty(id);
    const init = {}; sizes.forEach(s => { init[s] = Number(saved[s]) || 0; }); return init;
  });
  const [activeColor, setActiveColor] = useState(0);
  const [decoration, setDecoration] = useState(DECORATIONS[0]);
  const [placement, setPlacement] = useState(availablePlacements[0] ? availablePlacements[0].id : 'Custom');
  const [activeView, setActiveView] = useState(availablePlacements[0] ? availablePlacements[0].view : 'Front');
  const [logo, setLogo] = useState(location.state?.savedLogo || null);
  const [logoPos, setLogoPos] = useState(null);
  const [toast, setToast] = useState(null);
  const [contactOpen, setContactOpen] = useState(false);
  const [chartOpen, setChartOpen] = useState(false);
  const [galleryIdx, setGalleryIdx] = useState(0);
  const [customView, setCustomView] = useState('Front');
  const [imgAspect, setImgAspect] = useState(1);
  const touchX = useRef(null);
  const shirtPreviewRef = useRef(null);

  useEffect(() => {
    try { sessionStorage.setItem(QTY_KEY(id), JSON.stringify(quantities)); } catch { }
  }, [quantities, id]);

  // when the product arrives after first render, make sure the selected placement exists
  useEffect(() => {
    if (placement !== 'Custom' && !availablePlacements.some((p) => p.id === placement)) {
      setPlacement(availablePlacements[0].id);
      setActiveView(availablePlacements[0].view);
    }
  }, [availablePlacements]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (!decorations.includes(decoration)) setDecoration(decorations[0]); }, [decorations]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── DYNAMIC PRICING ──
  const basePrice = useMemo(() => num(product?.selling_price, num(product?.price, num(product?.dp, 18.75))), [product]);
  const isCustomizing = !!logo;
  const customBaseFee = isCustomizing ? num(product?.custom_base_fee) : 0;
  const curPreset = availablePlacements.find(p => p.id === placement);
  const placementFee = isCustomizing ? num(curPreset?.extra_fee) : 0;
  const unitPrice = basePrice + customBaseFee + placementFee;
  const customizedUnit = basePrice + num(product?.custom_base_fee) + num(curPreset?.extra_fee); // price once a design is added
  const totalPieces = useMemo(() => Object.values(quantities).reduce((a, b) => a + b, 0), [quantities]);
  const estTotal = useMemo(() => sizes.reduce((sum, s) => sum + (quantities[s] || 0) * (unitPrice + sizeExtra(s)), 0), [quantities, sizes, unitPrice]);

  const productName = product?.name || 'Custom Apparel';
  const garmentColor = colors[activeColor] || { name: 'Black', hex: '#111318' };
  const ready = totalPieces >= minOrder;

  // ── DELIVERY ──
  const delivery = useMemo(() => {
    const now = new Date();
    return {
      fast: fmtDeliveryDate(addBusinessDays(now, EXPRESS_DAYS)),
      std: fmtDeliveryDate(addBusinessDays(now, STANDARD_DAYS)),
    };
  }, []);
  const expressFee = num(product?.express_shipping_fee, EXPRESS_FEE);
  const standardFee = num(product?.standard_shipping_fee, STANDARD_FEE);
  const freeOver = num(product?.free_shipping_threshold, FREE_SHIP_OVER);
  const qualifiesFree = estTotal >= freeOver;

  // ── GALLERY ──
  const currentBgImage = useMemo(() => {
    if (curPreset?.image) return resolveImageUrl(curPreset.image);
    let img = activeView === 'Front' ? garmentColor?.front_image : garmentColor?.back_image;
    if (!img && baseImages.length > 0) img = activeView === 'Back' && baseImages.length > 1 ? baseImages[1] : baseImages[0];
    return resolveImageUrl(img);
  }, [curPreset, garmentColor, activeView, baseImages]);

  const gallery = useMemo(() => {
    const items = [];
    const bySrc = new Map();
    const push = (raw, view, pid = null) => {
      const src = resolveImageUrl(raw);
      if (!src) return;
      const hit = bySrc.get(src);
      if (hit) { if (pid) hit.pids.push(pid); return; }
      const item = { src, view, pid, pids: pid ? [pid] : [] };
      bySrc.set(src, item);
      items.push(item);
    };
    availablePlacements.forEach((p) => push(p.image, p.view === 'Front' ? 'Front' : 'Back', p.id));
    push(garmentColor?.front_image || baseImages[0], 'Front');
    push(garmentColor?.back_image || baseImages[1], 'Back');
    baseImages.forEach((img) => push(img, null));
    return items;
  }, [garmentColor, baseImages, availablePlacements]);

  const idx = Math.min(galleryIdx, Math.max(0, gallery.length - 1));
  const current = gallery[idx] || null;

  const viewIdxOf = (v) => Math.max(0, gallery.findIndex((g) => g.view === v));
  const viewIdx = (v) => viewIdxOf(v === 'Front' ? 'Front' : 'Back');
  // the photo a placement is drawn on: its own photo, else the front/back photo
  const idxFor = (p) => {
    const i = gallery.findIndex((g) => g.pids?.includes(p.id));
    return i >= 0 ? i : viewIdx(p.view);
  };

  const goTo = (i) => {
    const n = gallery.length;
    if (!n) return;
    const next = (i + n) % n;
    setGalleryIdx(next);
    if (gallery[next].view) setActiveView(gallery[next].view);
  };
  const stepImage = (d) => goTo(idx + d);

  const onTouchStart = (e) => { touchX.current = e.touches[0].clientX; };
  const onTouchEnd = (e) => {
    if (touchX.current == null) return;
    const dx = e.changedTouches[0].clientX - touchX.current;
    touchX.current = null;
    if (Math.abs(dx) > 45) stepImage(dx < 0 ? 1 : -1);
  };

  // changing color swaps the front/back photos: jump back to the current view's photo
  useEffect(() => { setGalleryIdx(viewIdx(activeView)); }, [activeColor]); // eslint-disable-line react-hooks/exhaustive-deps

  const effPos = logoPos || (curPreset ? { x: curPreset.x, y: curPreset.y, w: curPreset.w } : { x: 20, y: 42, w: 20 });
  const overlayAt = curPreset ? idxFor(curPreset) : viewIdxOf(customView);
  const placeholders = !logo && curPreset && idxFor(curPreset) === idx ? [curPreset] : [];

  const onPlacementChange = (value) => {
    const p = availablePlacements.find((q) => q.id === value);
    if (!p) return;
    setPlacement(p.id);
    setActiveView(p.view);
    setLogoPos(null);
    setGalleryIdx(idxFor(p));
  };

  const handleOpenEditor = (_e, target) => {
    const pl = target || curPreset;
    const bg = pl?.image ? resolveImageUrl(pl.image) : currentBgImage;
    navigate(`/sales/crm/apparel/editor/${id}`, {
      state: {
        product,
        color: garmentColor,
        placement: pl,
        currentBgImage: bg,
        unitPrice: customizedUnit,
        placementLabels: pl ? [pl.label] : [],
        decoration,
        initialSizes: Object.fromEntries(Object.entries(quantities).filter(([, v]) => v > 0)),
      }
    });
  };

  const placeLogoOnShirt = (e) => {
    if (!logo || !shirtPreviewRef.current || !current?.view) return;
    const rect = shirtPreviewRef.current.getBoundingClientRect();
    const x = Math.round(((e.clientX - rect.left) / rect.width) * 1000) / 10;
    const y = Math.round(((e.clientY - rect.top) / rect.height) * 1000) / 10;
    setLogoPos({ x: Math.max(2, Math.min(98, x)), y: Math.max(2, Math.min(98, y)), w: effPos.w || 20 });
    setPlacement('Custom');
    setCustomView(current.view);
  };

  const showToast = (msg) => { setToast(msg); setTimeout(() => setToast(null), 2600); };

  const removeLogo = () => {
    if (logo && logo.preview) URL.revokeObjectURL(logo.preview);
    setLogo(null);
  };

  const handleProceed = () => {
    if (!ready) return showToast(`Minimum order is ${minOrder} pieces.`);
    const customized = !!logo; // plain item: no logo, no customization fees
    const config = {
      color: garmentColor.name,
      decoration: customized ? decoration : '',
      placement: !customized
        ? ''
        : (placement === 'Custom' ? `Custom (${effPos.x}%, ${effPos.y}%)` : (curPreset?.label || placement)),
      placementFee, customBaseFee,
      logoPosition: logo ? effPos : null, sizes: quantities, totalPieces,
      logoUrl: logo ? logo.url : '',
      notes: '',
      unitPrice, estTotal,
    };
    if (handleCustomTeeAdd) handleCustomTeeAdd(product, config);
    else addCustomTeeToStoredCart(product, config);
    try { sessionStorage.removeItem(QTY_KEY(id)); } catch { }
    showToast('Added to cart ✓');
    setTimeout(() => (goToCart ? goToCart() : navigate('/sales/crm/cart')), 900);
  };

  const handleBack = () => {
    if (onBack) return onBack();
    navigate(-1);
  };

  const shirtBg = isLightHex(garmentColor.hex) ? '#e9e9ee' : garmentColor.hex;
  const sizeChartRows = useMemo(() => getSizes(product), [product]);
  const chartImage = resolveImageUrl(product?.size_chart_image) || null;
  const hasChart = !!chartImage || sizeChartRows.some((s) => Object.values(s.chart || {}).some((v) => v != null && v !== ''));
  const hasMore = (product?.listDescription || '').length > 140 || !!detailHtml;
  const rating = num(product?.rating);
  const reviewCount = num(product?.review_count ?? product?.reviewCount ?? product?.reviews_count);
  if (loading) return <div style={{ padding: 40, textAlign: 'center' }}>Loading product details...</div>;

  return (
    <div className="tc-page">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:ital,wght@0,600;0,700;0,800;1,800&display=swap');

        .tc-page {
          --navy: #0b1033; --blue: #0a45f5; --blue-d: #0836c4; --tint: #f3f4fb; --line: #d3d9ea; --muted: #5b6488; --green: #16a34a;
          min-height: 100vh; background: #fff; color: var(--navy);
          font-family: 'Inter', -apple-system, 'Segoe UI', Roboto, sans-serif; font-size: 15px; line-height: 1.45;
          -webkit-font-smoothing: antialiased; text-rendering: optimizeLegibility;
        }
        .tc-page *, .tc-page *::before, .tc-page *::after { box-sizing: border-box; }
        .tc-page button, .tc-page input, .tc-page select { font-family: inherit; color: inherit; }
        .tc-display { font-family: 'Plus Jakarta Sans', 'Inter', sans-serif; }

        .tc-wrap { max-width: 1200px; margin: 0 auto; padding: 14px clamp(12px, 4vw, 32px) 40px; }

        /* top bar */
        .tc-top { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 8px; margin-bottom: 12px; }
        .tc-back-btn { justify-self: start; display: inline-flex; align-items: center; gap: 8px; padding: 9px 16px; background: var(--tint); border: 1px solid var(--line); border-radius: 999px; font-size: 14px; font-weight: 500; color: var(--navy); cursor: pointer; white-space: nowrap; }
        .tc-back-btn:hover { border-color: var(--blue); color: var(--blue); }
        .tc-logo { grid-column: 2; font-family: 'Plus Jakarta Sans', sans-serif; font-style: italic; font-weight: 800; font-size: clamp(22px, 6vw, 40px); letter-spacing: -0.04em; line-height: 1; color: var(--navy); white-space: nowrap; text-decoration: none; }
        .tc-logo sup { font-size: .32em; font-style: normal; font-weight: 700; vertical-align: top; position: relative; top: .2em; margin-left: 1px; }
        .tc-logo img { display: block; height: clamp(26px, 6vw, 42px); width: auto; }

        /* layout: mobile = head / gallery / info; desktop = gallery | head+info */
        .tc-grid { display: grid; grid-template-columns: minmax(0, 1fr); grid-template-areas: "head" "gallery" "info"; row-gap: 14px; }
        .tc-head { grid-area: head; min-width: 0; }
        .tc-left { grid-area: gallery; min-width: 0; }
        .tc-right { grid-area: info; min-width: 0; }

        .tc-eyebrow { font-family: 'Plus Jakarta Sans', sans-serif; font-size: clamp(14px, 3.6vw, 19px); font-weight: 700; color: var(--blue); text-transform: uppercase; letter-spacing: 0; }
        .tc-title { margin: 2px 0 6px; font-family: 'Plus Jakarta Sans', sans-serif; font-size: clamp(32px, 8.4vw, 52px); font-weight: 800; line-height: 1.05; letter-spacing: -0.025em; color: var(--navy); }
        .tc-rating { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
        .tc-stars { display: flex; gap: 3px; }
        .tc-rating-n { font-family: 'Plus Jakarta Sans', sans-serif; font-size: clamp(20px, 5vw, 26px); font-weight: 700; color: var(--blue); }
        .tc-rating-c { font-size: clamp(14px, 3.6vw, 18px); font-weight: 600; }

        /* gallery */
        .tc-gallery { position: relative; padding: 16px 16px 30px; background: var(--tint); border-radius: 24px; touch-action: pan-y; user-select: none; }
        .tc-canvas { container-type: size; width: 100%; aspect-ratio: 2.4 / 1; display: flex; align-items: center; justify-content: center; }
        .tc-main { animation: tc-fade .25s ease; }
        .tc-nav { position: absolute; top: 50%; transform: translateY(-50%); z-index: 5; width: clamp(38px, 9vw, 54px); height: clamp(38px, 9vw, 54px); border-radius: 50%; background: #fff; border: none; box-shadow: 0 2px 10px rgba(11,16,51,.12); display: flex; align-items: center; justify-content: center; cursor: pointer; color: var(--navy); }
        .tc-nav.prev { left: clamp(8px, 2.6vw, 18px); } .tc-nav.next { right: clamp(8px, 2.6vw, 18px); }
        .tc-nav svg { stroke-width: 3; }
        .tc-dots { position: absolute; bottom: 10px; left: 50%; transform: translateX(-50%); display: flex; gap: 8px; z-index: 5; }
        .tc-dot { width: 10px; height: 10px; padding: 0; border: none; border-radius: 50%; background: #c9cde0; cursor: pointer; }
        .tc-dot.on { background: var(--blue); }
        .tc-video { position: absolute; left: 14px; bottom: 12px; z-index: 5; display: flex; align-items: center; gap: 8px; padding: 6px 14px 6px 8px; border-radius: 999px; background: rgba(11,16,51,.85); color: #fff; text-decoration: none; font-size: 13px; font-weight: 600; }

        /* price + delivery */
        .tc-price { margin: 0; font-family: 'Plus Jakarta Sans', sans-serif; font-size: clamp(32px, 8.4vw, 48px); font-weight: 800; letter-spacing: -0.025em; line-height: 1.1; }
        .tc-fee { margin: 2px 0 0; font-size: 14px; color: var(--muted); }
        .tc-zip { display: flex; align-items: baseline; flex-wrap: wrap; gap: 6px 22px; margin: 8px 0 10px; font-size: clamp(16px, 4.2vw, 20px); }
        .tc-link { padding: 0; background: none; border: none; font-size: inherit; text-decoration: underline; cursor: pointer; }
        .tc-link:hover { color: var(--blue); }
        .tc-ship { display: grid; grid-template-columns: auto auto auto minmax(0, 1fr); align-items: center; column-gap: clamp(8px, 3vw, 18px); row-gap: 12px; font-size: clamp(14px, 3.7vw, 20px); }
        .tc-ship b { font-family: 'Plus Jakarta Sans', sans-serif; font-weight: 700; white-space: nowrap; }
        .tc-ship .p { white-space: nowrap; }
        .tc-ship .g { color: var(--green); font-weight: 500; }
        .tc-ship .st { text-decoration: line-through; opacity: .55; margin-right: 6px; }
        .tc-hr { border: none; border-top: 1px solid #e3e6f1; margin: 14px 0 12px; }

        /* description */
        .tc-desc { font-size: clamp(15px, 3.9vw, 19px); line-height: 1.5; color: #1c2557; }
        .tc-desc p { margin: 0 0 6px; }
        .tc-desc.clamp { max-height: 3.1em; overflow: hidden; }
        .tc-desc.clamp.multi { max-height: 4.6em; -webkit-mask-image: linear-gradient(#000 60%, transparent); mask-image: linear-gradient(#000 60%, transparent); }
        .tc-rich { font-size: 15px; color: var(--muted); line-height: 1.6; }
        .tc-rich ul { list-style: disc; margin: 0; padding-left: 22px; }
        .tc-rich ol { list-style: decimal; margin: 0; padding-left: 22px; }
        .tc-rich li { margin: 4px 0; }
        .tc-more { display: inline-flex; align-items: center; gap: 6px; margin-top: 4px; padding: 0; background: none; border: none; color: var(--blue); font-size: 15px; font-weight: 600; cursor: pointer; }

        /* color */
        .tc-h { margin: 14px 0 8px; font-family: 'Plus Jakarta Sans', sans-serif; font-size: clamp(20px, 5vw, 26px); font-weight: 700; color: var(--navy); }
        .tc-swatches { display: flex; flex-wrap: wrap; justify-content: center; gap: 12px clamp(10px, 3.4vw, 22px); padding: 4px 0; }
        .tc-sw { padding: 0; background: none; border: none; cursor: pointer; }
        .tc-sw-dot { display: block; width: clamp(36px, 10.4vw, 58px); height: clamp(36px, 10.4vw, 58px); border-radius: 50%; border: 1px solid #cbd2e6; transition: box-shadow .15s; }
        .tc-sw.on .tc-sw-dot { box-shadow: 0 0 0 3px #fff, 0 0 0 5px var(--navy); }
        .tc-sw:focus-visible .tc-sw-dot { outline: 2px solid var(--blue); outline-offset: 4px; }

        /* decoration segmented */
        .tc-seg { display: grid; grid-template-columns: repeat(var(--n, 2), minmax(0, 1fr)); gap: clamp(8px, 2.4vw, 16px); margin-top: 12px; }
        .tc-segbtn { min-height: clamp(44px, 11vw, 56px); padding: 0 12px; border: 2px solid var(--blue); border-radius: 999px; background: #fff; color: var(--navy); font-family: 'Plus Jakarta Sans', sans-serif; font-size: clamp(14px, 3.9vw, 20px); font-weight: 700; cursor: pointer; transition: background .15s, color .15s; }
        .tc-segbtn:hover { background: #eef2ff; }
        .tc-segbtn.on { background: var(--blue); color: #fff; }

        /* location */
        .tc-loc { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); align-items: center; gap: 12px; margin-top: 12px; }
        .tc-loc label { padding-left: 6px; font-family: 'Plus Jakarta Sans', sans-serif; font-size: clamp(16px, 4.4vw, 21px); font-weight: 700; }
        .tc-select { position: relative; }
        .tc-select select { width: 100%; height: clamp(44px, 11vw, 54px); padding: 0 42px 0 20px; border: 1.5px solid var(--line); border-radius: 999px; background: #fff; font-size: clamp(15px, 4vw, 19px); appearance: none; -webkit-appearance: none; cursor: pointer; text-overflow: ellipsis; }
        .tc-select select:focus { outline: none; border-color: var(--blue); box-shadow: 0 0 0 3px rgba(10,69,245,.15); }
        .tc-select svg { position: absolute; right: 16px; top: 50%; transform: translateY(-50%); pointer-events: none; }

        /* quantity */
        .tc-qbox { margin-top: 14px; padding: clamp(12px, 3.4vw, 20px); background: var(--tint); border-radius: 20px; }
        .tc-qhead { display: flex; align-items: baseline; flex-wrap: wrap; gap: 4px 12px; margin-bottom: 10px; }
        .tc-qtitle { font-family: 'Plus Jakarta Sans', sans-serif; font-size: clamp(18px, 4.6vw, 24px); font-weight: 700; }
        .tc-qmin { font-size: clamp(14px, 3.7vw, 19px); color: #1c2557; }
        .tc-chart-link { margin-left: auto; display: inline-flex; align-items: center; gap: 6px; padding: 0; background: none; border: none; color: var(--blue); font-size: 13.5px; font-weight: 600; text-decoration: underline; cursor: pointer; }
        .tc-qgrid { display: grid; grid-template-columns: repeat(auto-fit, minmax(clamp(52px, 14vw, 84px), 1fr)); gap: 10px clamp(8px, 2.4vw, 16px); }
        .tc-qcell { display: flex; flex-direction: column; align-items: stretch; gap: 6px; min-width: 0; }
        .tc-qcell span { text-align: center; font-family: 'Plus Jakarta Sans', sans-serif; font-size: clamp(14px, 3.7vw, 19px); font-weight: 700; }
        .tc-qcell input { width: 100%; height: clamp(40px, 10vw, 48px); padding: 0 0 0 clamp(10px, 3vw, 18px); border: 1.5px solid var(--line); border-radius: 12px; background: #fff; font-size: clamp(15px, 4vw, 19px); font-weight: 500; text-align: left; -moz-appearance: textfield; }
        .tc-qcell input::-webkit-inner-spin-button, .tc-qcell input::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
        .tc-qcell input::placeholder { color: #8b93b3; opacity: 1; }
        .tc-qcell input.has, .tc-qcell input:focus { border: 2px solid var(--blue); outline: none; }
        .tc-qcell em { font-style: normal; text-align: center; font-size: 11px; color: var(--muted); }
        .tc-qsum { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; gap: 8px clamp(8px, 3vw, 20px); margin-top: 16px; }
        .tc-qsum div { display: flex; align-items: baseline; justify-content: center; flex-wrap: wrap; gap: 4px 8px; font-size: clamp(14px, 3.7vw, 19px); }
        .tc-qsum b { font-family: 'Plus Jakarta Sans', sans-serif; font-size: clamp(20px, 5.6vw, 30px); font-weight: 800; letter-spacing: -0.02em; }
        .tc-qsum i { width: 1px; height: 30px; background: var(--line); }

        .tc-attached { display: flex; align-items: center; gap: 14px; margin-top: 14px; padding: 12px; background: var(--tint); border: 1px solid var(--line); border-radius: 16px; }
        .tc-attached-img { width: 56px; height: 56px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; background: #fff; border: 1px solid var(--line); border-radius: 10px; overflow: hidden; }
        .tc-attached-img img { width: 100%; height: 100%; object-fit: contain; }
        .tc-attached-t { flex: 1; font-weight: 700; }
        .tc-attached-x { width: 38px; height: 38px; display: flex; align-items: center; justify-content: center; background: #fee2e2; border: 1px solid #fecaca; border-radius: 10px; color: #ef4444; cursor: pointer; }

        /* action buttons */
        .tc-actions { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: clamp(8px, 2.4vw, 16px); margin-top: 18px; }
        .tc-act { display: flex; align-items: center; justify-content: center; gap: clamp(8px, 2.4vw, 14px); min-height: clamp(64px, 16vw, 84px); padding: 10px clamp(10px, 3vw, 20px); border: 2px solid var(--blue); border-radius: clamp(14px, 3.6vw, 20px); font-family: 'Plus Jakarta Sans', sans-serif; text-align: left; cursor: pointer; transition: background .15s, box-shadow .15s; }
        .tc-act:focus-visible { outline: 3px solid rgba(10,69,245,.35); outline-offset: 2px; }
        .tc-act.up { background: var(--blue); color: #fff; }
        .tc-act.up:hover { background: var(--blue-d); }
        .tc-act.out { flex-direction: column; gap: 2px; background: #fff; color: var(--blue); text-align: center; }
        .tc-act.out:hover { background: #eef2ff; }
        .tc-act b { display: flex; align-items: center; justify-content: center; gap: 8px; font-size: clamp(16px, 4.6vw, 24px); font-weight: 700; line-height: 1.15; }
        .tc-act small { display: block; font-family: 'Inter', sans-serif; font-size: clamp(12.5px, 3.4vw, 18px); font-weight: 400; line-height: 1.25; }
        .tc-act.up > span { min-width: 0; }
        .tc-act.up svg { flex-shrink: 0; width: clamp(28px, 8vw, 44px); height: clamp(28px, 8vw, 44px); }
        .tc-act.out b svg { width: clamp(22px, 6vw, 32px); height: clamp(22px, 6vw, 32px); }

        /* bottom strip */
        .tc-perks { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); margin-top: 22px; padding: clamp(12px, 3vw, 18px) 4px; background: var(--tint); border-radius: 20px; }
        .tc-perk { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 4px 4px; background: none; border: none; text-align: center; font-family: 'Plus Jakarta Sans', sans-serif; font-size: clamp(13px, 3.5vw, 18px); font-weight: 700; line-height: 1.2; color: var(--navy); }
        .tc-perk + .tc-perk { border-left: 1px solid var(--line); }
        .tc-perk svg { width: clamp(26px, 7.4vw, 40px); height: clamp(26px, 7.4vw, 40px); stroke-width: 1.7; }
        button.tc-perk { cursor: pointer; }
        button.tc-perk:hover { color: var(--blue); }

        /* contact modal */
        .tc-contact-overlay { position: fixed; inset: 0; z-index: 9999; display: flex; align-items: center; justify-content: center; padding: 16px; background: rgba(11,16,51,.65); backdrop-filter: blur(4px); }
        .tc-contact { width: 100%; max-width: 420px; max-height: 100%; overflow-y: auto; padding: 22px; background: #fff; border-radius: 16px; box-shadow: 0 20px 25px -5px rgba(0,0,0,.2); animation: tc-pop .2s ease; }
        .tc-contact-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; margin-bottom: 16px; }
        .tc-contact-head h3 { margin: 0; font-family: 'Plus Jakarta Sans', sans-serif; font-size: 18px; font-weight: 700; }
        .tc-contact-head p { margin: 4px 0 0; font-size: 13px; color: var(--muted); }
        .tc-x { flex-shrink: 0; width: 34px; height: 34px; display: flex; align-items: center; justify-content: center; border: none; border-radius: 50%; background: #f1f5f9; color: #475569; cursor: pointer; }
        .tc-contact-row { display: flex; align-items: center; gap: 14px; padding: 12px; margin-bottom: 8px; border: 1px solid #e2e8f0; border-radius: 12px; text-decoration: none; color: var(--navy); transition: border-color .15s, background .15s; }
        .tc-contact-row:hover { border-color: var(--blue); background: #eef2ff; }
        .tc-contact-ic { flex-shrink: 0; width: 42px; height: 42px; display: flex; align-items: center; justify-content: center; border-radius: 50%; color: #fff; }
        .tc-contact-row .t { font-size: 14.5px; font-weight: 600; }
        .tc-contact-row .s { font-size: 12px; color: var(--muted); word-break: break-all; }

        @keyframes tc-pop { from { opacity: 0; transform: translateY(8px) scale(.98); } to { opacity: 1; transform: none; } }
        @keyframes tc-up { from { transform: translateY(100%); } to { transform: none; } }
        @keyframes tc-fade { from { opacity: 0; } to { opacity: 1; } }
        @media (prefers-reduced-motion: reduce) { .tc-main, .tc-contact { animation: none; } }

        /* ── tablet ── */
        @media (min-width: 600px) {
          .tc-canvas { aspect-ratio: 2.2 / 1; }
          .tc-wrap { padding-top: 20px; }
        }

        /* ── desktop: gallery on the left, details on the right ── */
        @media (min-width: 960px) {
          .tc-grid { grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr); grid-template-areas: "gallery head" "gallery info"; grid-template-rows: auto 1fr; column-gap: 56px; row-gap: 12px; align-items: start; }
          .tc-left { position: sticky; top: 16px; }
          .tc-gallery { padding: 24px 24px 40px; }
          .tc-canvas { aspect-ratio: 1 / 1.02; }
          .tc-dots { bottom: 16px; }
          .tc-title { font-size: clamp(38px, 3.6vw, 52px); }
          .tc-eyebrow { font-size: 16px; }
          .tc-price { font-size: 44px; }
          .tc-zip, .tc-ship { font-size: 17px; }
          .tc-desc { font-size: 17px; }
          .tc-h, .tc-loc label { font-size: 22px; }
          .tc-segbtn { font-size: 18px; min-height: 52px; }
          .tc-select select { font-size: 17px; height: 50px; }
          .tc-qgrid { grid-template-columns: repeat(auto-fit, minmax(64px, 1fr)); }
          .tc-qcell span, .tc-qcell input { font-size: 17px; }
          .tc-qmin, .tc-qsum div { font-size: 17px; }
          .tc-qsum b { font-size: 28px; }
          .tc-act { min-height: 80px; }
          .tc-act b { font-size: 21px; }
          .tc-act small { font-size: 15px; }
          .tc-perks { margin-top: 36px; }
          .tc-perk { font-size: 17px; flex-direction: row; justify-content: center; gap: 14px; text-align: left; }
        }

        /* ── small phones ── */
        @media (max-width: 380px) {
          .tc-back-btn { padding: 8px 12px; font-size: 13px; }
          .tc-loc { grid-template-columns: minmax(0, 1fr); gap: 8px; }
          .tc-ship { grid-template-columns: auto auto minmax(0, 1fr); }
          .tc-ship .n { grid-column: 3; }
        }
        @media (max-width: 330px) {
          .tc-actions { grid-template-columns: minmax(0, 1fr); }
        }
        @media (max-width: 520px) {
          .tc-contact-overlay { align-items: flex-end; padding: 0; }
          .tc-contact { max-width: none; border-radius: 16px 16px 0 0; padding-bottom: calc(22px + env(safe-area-inset-bottom, 0px)); animation: tc-up .25s ease; }
        }

        /* ── SMALLER TYPOGRAPHY OVERRIDES ── */
.tc-page { font-size: 14px; }
.tc-logo { font-size: clamp(20px, 5vw, 28px); }
.tc-back-btn { font-size: 13px; padding: 8px 14px; }

.tc-eyebrow { font-size: clamp(11px, 2.8vw, 13px); }
.tc-title { font-size: clamp(22px, 5.6vw, 32px); line-height: 1.15; }
.tc-rating-n { font-size: clamp(15px, 3.8vw, 18px); }
.tc-rating-c { font-size: clamp(12px, 3vw, 14px); }

.tc-price { font-size: clamp(24px, 6vw, 30px); }
.tc-fee { font-size: 12.5px; }
.tc-zip { font-size: clamp(13px, 3.4vw, 15px); }
.tc-ship { font-size: clamp(12.5px, 3.2vw, 14.5px); }
.tc-desc { font-size: clamp(13.5px, 3.4vw, 15px); }
.tc-rich { font-size: 13.5px; }
.tc-more { font-size: 13.5px; }

.tc-h { font-size: clamp(16px, 4vw, 19px); }
.tc-sw-dot { width: clamp(30px, 8vw, 40px); height: clamp(30px, 8vw, 40px); }

.tc-segbtn { font-size: clamp(12.5px, 3.3vw, 15px); min-height: clamp(38px, 9vw, 44px); }
.tc-loc label { font-size: clamp(14px, 3.6vw, 16px); }
.tc-select select { font-size: clamp(13.5px, 3.4vw, 15px); height: clamp(40px, 10vw, 44px); }

.tc-qtitle { font-size: clamp(15px, 3.8vw, 17px); }
.tc-qmin { font-size: clamp(12.5px, 3.2vw, 14px); }
.tc-chart-link { font-size: 12.5px; }
.tc-qcell span { font-size: clamp(12.5px, 3.2vw, 14px); }
.tc-qcell input { font-size: clamp(13.5px, 3.4vw, 15px); height: clamp(36px, 9vw, 42px); }
.tc-qsum div { font-size: clamp(12.5px, 3.2vw, 14px); }
.tc-qsum b { font-size: clamp(17px, 4.6vw, 22px); }

.tc-act { min-height: clamp(54px, 13vw, 68px); }
.tc-act b { font-size: clamp(14px, 3.8vw, 17px); }
.tc-act small { font-size: clamp(11.5px, 3vw, 13px); }
.tc-act.up svg { width: clamp(24px, 6.5vw, 32px); height: clamp(24px, 6.5vw, 32px); }
.tc-act.out b svg { width: clamp(18px, 5vw, 22px); height: clamp(18px, 5vw, 22px); }

.tc-perk { font-size: clamp(11.5px, 3vw, 13.5px); }
.tc-perk svg { width: clamp(22px, 6vw, 30px); height: clamp(22px, 6vw, 30px); }

.tc-contact-row .t { font-size: 14px; }
.tc-contact-row .s { font-size: 11.5px; }

@media (min-width: 960px) {
  .tc-title { font-size: clamp(26px, 2.6vw, 34px); }
  .tc-eyebrow { font-size: 13px; }
  .tc-price { font-size: 30px; }
  .tc-zip, .tc-ship { font-size: 14.5px; }
  .tc-desc { font-size: 15px; }
  .tc-h, .tc-loc label { font-size: 17px; }
  .tc-segbtn { font-size: 14.5px; min-height: 44px; }
  .tc-select select { font-size: 15px; height: 44px; }
  .tc-qcell span, .tc-qcell input { font-size: 15px; }
  .tc-qmin, .tc-qsum div { font-size: 14px; }
  .tc-qsum b { font-size: 22px; }
  .tc-act { min-height: 68px; }
  .tc-act b { font-size: 17px; }
  .tc-act small { font-size: 13px; }
  .tc-perk { font-size: 14px; }
}

/* ── mockup layout ── */
.tc-gallery { padding: 0; background: none; margin-bottom: 26px; }
.tc-canvas { overflow: hidden; border-radius: 16px; background: #fff; border: 1px solid #e3e6f1; }
.tc-dots { bottom: -20px; }
.tc-nav { width: 36px; height: 36px; }

.tc-rating-n { color: var(--navy); }
.tc-rating-c { font-weight: 500; text-decoration: underline; }

.tc-swatches { justify-content: flex-start; gap: 12px; padding: 4px; }
.tc-sw-dot { width: 30px; height: 30px; }

.tc-method { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 10px; }
.tc-opt { display: flex; align-items: center; gap: 12px; padding: 8px 14px; border: 2px solid var(--line); border-radius: 12px; background: #fff; text-align: left; cursor: pointer; }
.tc-opt i { width: 18px; height: 18px; flex-shrink: 0; border-radius: 50%; border: 2px solid #9aa1bd; }
.tc-opt b { display: block; font-size: 15px; }
.tc-opt small { display: block; font-size: 12px; }
.tc-opt.on { border-color: var(--blue); background: #eef2ff; }
.tc-opt.on i { border-color: var(--blue); background: var(--blue); box-shadow: inset 0 0 0 3px #fff; }

.tc-act.out { background: #f3f6ff; }
      `}</style>

      <main className="tc-wrap">
        {/* ── TOP BAR ── */}
        <div className="tc-top">
          <button type="button" className="tc-back-btn" onClick={handleBack}><ArrowLeftIcon size={16} /> Back to Apparel</button>
          <div className="tc-logo" aria-label="Global Customs">
            {BRAND_LOGO ? <img src={BRAND_LOGO} alt="Global Customs" /> : <>Global Customs<sup>™</sup></>}
          </div>
          <span />
        </div>

        <div className="tc-grid">
          {/* ── HEAD: eyebrow, title, rating ── */}
          <div className="tc-head">
            <div className="tc-eyebrow">Premium | Custom | Professional</div>
            <h1 className="tc-title">{productName}</h1>
            {rating > 0 && (
              <div className="tc-rating">
                <span className="tc-stars">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <StarIcon key={n} size={18} color="#f59e0b" fill={n <= Math.round(rating) ? '#f59e0b' : 'none'} />))}
                </span>
                <span className="tc-rating-n">{rating.toFixed(1)}</span>
                {reviewCount > 0 && <span className="tc-rating-c">({reviewCount.toLocaleString()} Reviews)</span>}              </div>
            )}
          </div>

          {/* ── GALLERY ── */}
          <div className="tc-left">
            <div className="tc-gallery" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
              <div className="tc-canvas" style={{ aspectRatio: Math.min(1.55, Math.max(1, imgAspect)) }}>
                {/* stage = exactly the photo's size, so admin % coordinates match the editor */}
                <div
                  ref={shirtPreviewRef}
                  onClick={placeLogoOnShirt}
                  style={{
                    position: 'relative',
                    aspectRatio: imgAspect,
                    width: `min(100cqw, calc(100cqh * ${imgAspect}))`,
                    cursor: logo && current?.view ? 'crosshair' : 'default',
                  }}
                >
                  {current ? (
                    <img
                      key={current.src}
                      className="tc-main"
                      src={current.src}
                      alt={`${productName} ${idx + 1}`}
                      onLoad={(e) => setImgAspect(e.target.naturalWidth / e.target.naturalHeight || 1)}
                      style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block', pointerEvents: 'none' }}
                    />
                  ) : (
                    <ShirtGlyph color={shirtBg} view={activeView} />
                  )}

                  {/* placeholder box sized and placed from the admin print area */}
                  {placeholders.map((p) => (
                    <div
                      key={`ph-${p.id}`}
                      role="button"
                      aria-label={`Upload design for ${p.label}`}
                      onClick={(e) => { e.stopPropagation(); handleOpenEditor(null, p); }}
                      style={{
                        position: 'absolute', left: `${p.x}%`, top: `${p.y}%`,
                        width: `${p.w}%`, height: `${p.h ?? p.w}%`,
                        transform: 'translate(-50%, -50%)', boxSizing: 'border-box',
                        border: '1.5px dashed #334155', background: 'rgba(255,255,255,0.35)',
                        containerType: 'size', cursor: 'pointer',
                        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '4cqmin',
                      }}
                    >
                      <span style={{ width: '44cqmin', height: '44cqmin', borderRadius: '50%', background: 'conic-gradient(#f59e0b, #ef4444, #0ea5e9, #16a34a, #f59e0b)' }} />
                      <span style={{ fontSize: '14cqmin', fontWeight: 800, lineHeight: 1.05, color: '#0b1033', textAlign: 'center' }}>YOUR<br />LOGO</span>
                    </div>
                  ))}

                  {logo && overlayAt === idx && (
                    <div style={{ position: 'absolute', left: effPos.x + '%', top: effPos.y + '%', transform: 'translate(-50%, -50%)', width: `${effPos.w || 20}%`, aspectRatio: '1/1', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 6, overflow: 'hidden', background: '#fff', boxShadow: '0 0 0 2px rgba(255,255,255,0.75), 0 2px 10px rgba(0,0,0,0.18)' }}>
                      <img src={logo.preview || logo.url} alt="logo" style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block', pointerEvents: 'none' }} />
                    </div>
                  )}
                </div>
              </div>

              {gallery.length > 1 && (
                <>
                  <button type="button" className="tc-nav prev" onClick={() => stepImage(-1)} aria-label="Previous image"><ChevronLeftIcon size={22} /></button>
                  <button type="button" className="tc-nav next" onClick={() => stepImage(1)} aria-label="Next image"><ChevronRightIcon size={22} /></button>
                  <div className="tc-dots">
                    {gallery.map((g, i) => (
                      <button type="button" key={g.src} className={`tc-dot ${i === idx ? 'on' : ''}`} onClick={() => goTo(i)} aria-label={`Image ${i + 1}`} />
                    ))}
                  </div>
                </>
              )}

              {product?.video_url && (
                <a className="tc-video" href={product.video_url} target="_blank" rel="noopener noreferrer">
                  <PlayIcon size={18} fill="#fff" color="#fff" /> Video
                </a>
              )}
            </div>
          </div>

          {/* ── INFO ── */}
          <div className="tc-right">
            <div className="tc-price">{money(unitPrice)}</div>
            {isCustomizing && (customBaseFee + placementFee) > 0 && (
              <div className="tc-fee">Includes {money(customBaseFee + placementFee)} customization.</div>
            )}

            <div className="tc-zip">
              <span>Delivery to {DELIVERY_ZIP}</span>
              <button type="button" className="tc-link" onClick={() => setContactOpen(true)}>More options</button>
            </div>
            <div className="tc-ship">
              <TruckFastIcon size={26} strokeWidth={1.6} />
              <b>{delivery.fast}</b>
              <span className="p">{money(expressFee)}</span>
              <span className="n">Fastest delivery</span>

              <TruckIcon size={26} strokeWidth={1.6} />
              <b>{delivery.std}</b>
              <span className="p">{qualifiesFree ? <><span className="st">{money(standardFee)}</span>$0.00</> : money(standardFee)}</span>
              <span className="n g">Free on orders over {money(freeOver)}</span>
            </div>

            <hr className="tc-hr" />

            {(product?.listDescription || detailHtml) && (
              <div>
                <div className={`tc-desc ${descOpen ? '' : `clamp ${detailHtml ? 'multi' : ''}`}`}>
                  {product?.listDescription && <p>{product.listDescription}</p>}
                  {detailHtml && <div className="tc-rich" dangerouslySetInnerHTML={{ __html: detailHtml }} />}
                </div>
                {hasMore && (
                  <button type="button" className="tc-more" onClick={() => setDescOpen((o) => !o)}>
                    {descOpen ? 'Show less' : 'Read more'} {descOpen ? <ChevronUpIcon size={16} /> : <ChevronDownIcon size={16} />}
                  </button>
                )}
              </div>
            )}

            {/* Color */}
            <h3 className="tc-h">Color</h3>
            <div className="tc-swatches">
              {colors.map((c, i) => (
                <button key={`${c.hex}-${i}`} type="button" title={c.name} aria-label={c.name} aria-pressed={i === activeColor} className={`tc-sw ${i === activeColor ? 'on' : ''}`} onClick={() => setActiveColor(i)}>
                  <span className="tc-sw-dot" style={{ background: c.hex }} />
                </button>
              ))}
            </div>

            {/* Quantity */}
            <div className="tc-qbox">
              <div className="tc-qhead">
                <span className="tc-qtitle">Quantity</span>
                <span className="tc-qmin">(min {minOrder} pieces)</span>
                {hasChart && (
                  <button type="button" className="tc-chart-link" onClick={() => setChartOpen(true)}>Size Chart</button>
                )}
              </div>
              <div className="tc-qgrid">
                {sizes.map((s, i) => (
                  <label key={s} className="tc-qcell" htmlFor={`tc-qty-${i}`}>
                    <span>{s}</span>
                    <input
                      id={`tc-qty-${i}`}
                      type="number"
                      inputMode="numeric"
                      min="0"
                      className={(quantities[s] || 0) > 0 ? 'has' : ''}
                      value={quantities[s] || ''}
                      placeholder="0"
                      onChange={(e) => { const v = Math.max(0, parseInt(e.target.value || '0', 10) || 0); setQuantities((q) => ({ ...q, [s]: v })); }}
                    />
                    {sizeExtra(s) > 0 && <em>+ {money(sizeExtra(s))}</em>}
                  </label>
                ))}
              </div>
              <div className="tc-qsum">
                <div><span>Unit Price:</span><b>{money(unitPrice)}</b></div>
                <i aria-hidden="true" />
                <div><span>Total:</span><b>{money(estTotal)}</b></div>
              </div>
            </div>

            {/* Decoration type */}
            <h3 className="tc-h">Decoration Method</h3>
            <div className="tc-method" role="radiogroup" aria-label="Decoration method">
              {[...decorations].sort((a, b) => (a === 'DTF' ? -1 : b === 'DTF' ? 1 : 0)).map((d) => (
                <button key={d} type="button" role="radio" aria-checked={decoration === d}
                  className={`tc-opt ${decoration === d ? 'on' : ''}`} onClick={() => setDecoration(d)}>
                  <i aria-hidden="true" />
                  <span>
                    <b>{d}</b>
                    <small>{d === 'DTF' ? 'Full Color Print' : d === 'Embroidery' ? 'Premium Stitch' : 'Bulk Print'}</small>
                  </span>
                </button>
              ))}
            </div>

            {/* Location */}
            <div className="tc-loc">
              <label htmlFor="tc-location">{DECORATION_LABEL[decoration] === 'DTF Printing' ? 'DTF' : decoration} Location</label>
              <div className="tc-select">
                <select id="tc-location" value={placement} onChange={(e) => onPlacementChange(e.target.value)}>
                  {placement === 'Custom' && <option value="Custom">Custom position</option>}
                  {availablePlacements.map((p) => (
                    <option key={p.id} value={p.id}>{p.label}{num(p.extra_fee) > 0 ? ` (+${money(p.extra_fee)})` : ''}</option>
                  ))}
                </select>
                <ChevronDownIcon size={20} strokeWidth={2.6} />
              </div>
            </div>



            {logo && <DesignAttached logo={logo} onRemove={removeLogo} />}

            {/* Actions */}
            <section className="tc-actions">
              <button type="button" className="tc-act up" onClick={handleOpenEditor}>
                <CloudUploadIcon size={40} strokeWidth={1.6} />
                <span><b style={{ justifyContent: 'flex-start' }}>Upload Your Design</b><small>&amp; Proceed to Checkout</small></span>
              </button>

              <button type="button" className="tc-act out" onClick={handleProceed}>
                <b><CartIcon size={28} /> Checkout</b>
                <small>{logo ? 'With Your Design' : 'Without Customization'}</small>
              </button>
            </section>
          </div>
        </div>

        {/* ── BOTTOM STRIP ── */}
        <div className="tc-perks">
          {BOTTOM_STRIP.map((f) => {
            const inner = (
              <>
                <f.icon size={36} />
                <span>{f.lines[0]}<br />{f.lines[1]}</span>
              </>
            );
            return f.help
              ? <button key={f.lines.join(' ')} type="button" className="tc-perk" onClick={() => setContactOpen(true)}>{inner}</button>
              : <div key={f.lines.join(' ')} className="tc-perk">{inner}</div>;
          })}
        </div>
      </main>

      <ContactModal open={contactOpen} onClose={() => setContactOpen(false)} productName={productName} />
      <SizeChartDrawer
        open={chartOpen}
        onClose={() => setChartOpen(false)}
        sizes={sizeChartRows} chartImage={chartImage} />
      {toast && (
        <div role="status" style={{ position: 'fixed', bottom: 24, left: '50%', transform: 'translateX(-50%)', maxWidth: 'calc(100vw - 32px)', background: '#0b1033', color: '#fff', padding: '12px 20px', borderRadius: 12, fontSize: 13, fontWeight: 600, zIndex: 9999, boxShadow: '0 8px 24px rgba(0,0,0,0.2)' }}>
          {toast}
        </div>
      )}
    </div>
  );
}