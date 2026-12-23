import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useSearchParams, useNavigate, useLocation } from 'react-router-dom';
import { API_BASE_URL, FRONTEND_URL } from '../config';
import './Storefront.css';
import ProductDetail from '../components/Shared/ProductDetail';
import StoreFilters, { StoreTabs, PromoBanner, SortChevron, AdvanceFilters } from '../components/Shared/StoreFilters';
import Header from '../components/Shared/Header';
import ProductCard from '../components/Shared/ProductCard';
import WishlistDrawer from '../components/Shared/WishlistDrawer';
import ApparelSection from '../components/Shared/ApparelSection';
import { CartIcon } from '../components/Shared/Icons';
import InstallModal from '../components/Shared/InstallModal';
import SeatCoverCard from '../components/Shared/SeatCoverCard';
import CartStickyBar from '../components/Shared/CartStickyBar';
import WrapCard, { WrapsPromo } from '../components/Shared/WrapCard';
import WrapDetail from '../components/Shared/WrapDetail';

const PALETTE = { bg: '#ffffff' };

const EMPTY_FILTERS = { category: '', yearFrom: '', yearTo: '', make: '', model: '', builder: '', subCategory: '', conversionType: '', apparelTypes: [] };
// which tab a product belongs to, from its category name
const kindOf = (p) => {
  const c = (p.category || '').toLowerCase();
  if (c.includes('apparel')) return 'apparel';
  if (c.includes('conversion')) return 'conversions';
  if (c.includes('wrap')) return 'wraps';
  return 'covers';
};
const MEMBERSHIP_FEE = 345;
const SHIPPING_PER_COVER = 27;
const ASSOCIATIONS = ['NLA', 'WMA', 'ABA', 'CalAct'];
const DEFAULT_PACKAGE = "without";
const usd = (n) => '$' + Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });


const linePrice = (i) => {
  const n = i.coversCount || 1;
  const unit = i.member && i.pkgMemberPrice != null ? i.pkgMemberPrice : i.pkgPrice;
  return unit + (i.embroidery ? i.embroidery.fee * n : 0) + (i.installPerCover || 0) * n;
};

const buildPackages = (p) => {

  if (kindOf(p) !== 'covers') return [];
  if (Array.isArray(p.packages) && p.packages.length > 0) {
    return p.packages.map(k => k.id === 'single'
      ? { ...k, price: k.price ?? p.price, memberPrice: k.memberPrice ?? Math.max(0, (k.price ?? p.price) - 6) }
      : k);
  }

  return [
    { id: 'single', title: 'Individual Cover', sub: 'Per Seat', price: p.price, memberPrice: Math.max(0, p.price - 6), qty: 1 },
    { id: 'without', title: 'All 39 Covers · No Installation', sub: '37 Passenger + 2 Driver', price: 6981, memberPrice: 6591, qty: 39 },
    { id: 'with', title: 'All 39 Covers + Installation', sub: '37 Passenger + 2 Driver', price: 11895, memberPrice: 9750, qty: 39, install: true, badge: 'Save $2,145' },
    { id: 'large', title: '57-Cover + Install Package', sub: 'Includes entrance & bathroom panels', price: 14995, memberPrice: 14995, qty: 57, install: true, hidden: true },
  ];
}

const fitmentLabel = (f) =>
  [f.year_start && f.year_end ? `${f.year_start}-${f.year_end}` : (f.year_start || ''), f.make_name, f.model_name]
    .filter(Boolean).join(' ');

const pkgKey = (s) => (s ? `-pk${s.pkg}-${s.member ? 'm' : 'n'}${s.install ? `-i${s.install.covers}` : ''}` : '');

const readSel = (id) => {
  try {
    return JSON.parse(sessionStorage.getItem('pd_sel_' + id)) || {};
  } catch {
    console.error('Failed to read selection from sessionStorage for product id:', id);
    return {};
  }
};

const writeSel = (id, patch) => {
  try {
    sessionStorage.setItem('pd_sel_' + id, JSON.stringify({ ...readSel(id), ...patch }));
  }
  catch {
    console.error('Failed to write selection to sessionStorage for product id:', id);
  }

};

// one card per seat-cover style; every other kind stays as it is
const groupByStyle = (list) => {
  const out = [];
  const byStyle = new Map();
  for (const p of list) {
    if (kindOf(p) !== 'covers') { out.push(p); continue; }
    const key = String(p.name || '').trim().toLowerCase();
    const variant = {
      id: p.id, sku: p.sku, materialColor: p.materialColor, image: p.image,
      stitchColor: p.stitchColorName, pattern: p.patternName,
      qty: p.stockQty, price: p.price,
    };
    const head = byStyle.get(key);
    if (!head) {
      const g = { ...p, variants: [variant], variantIds: [p.id], fitments: [...(p.fitments || [])] };
      byStyle.set(key, g);
      out.push(g);
    } else {
      head.variants.push(variant);
      head.variantIds.push(p.id);
      head.stockQty += p.stockQty;
      if (!head.listDescription && p.listDescription) {
        head.listDescription = p.listDescription;
      }
      for (const f of p.fitments || []) {
        if (!head.fitments.some((x) => x.id === f.id)) head.fitments.push(f);
      }
      // keep logo/embroidery support if ANY variant has it
      const headHasLogo = head.isCustomizable && head.printAreas && head.printAreas.length > 0;
      const thisHasLogo = p.isCustomizable && p.printAreas && p.printAreas.length > 0;
      if (!headHasLogo && thisHasLogo) {
        head.isCustomizable = true;
        head.printAreas = p.printAreas;
        head.customFee = p.customFee;
      }
    }
  }
  return out;
};

const Storefront = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const productId = searchParams.get('id');
  const [detailEmbroidery, setDetailEmbroidery] = useState(null);
  const [detailInstall, setDetailInstall] = useState(null);
  const [barHidden, setBarHidden] = useState(false);
  const [barInstallFor, setBarInstallFor] = useState(null);
  const [linkedId, setLinkedId] = useState(null);

  const path = location.pathname;
  const tabParam = searchParams.get('tab');
  const activeTab = path.includes('/sales/crm/apparel') ? 'apparel'
    : path.endsWith('/sales/crm/all') ? 'all'
      : (tabParam === 'conversions' || tabParam === 'wraps') ? tabParam
        : 'covers';

  const handleTabChange = (tabId) => {
    if (tabId === 'apparel') navigate('/sales/crm/apparel');
    else if (tabId === 'all') navigate('/sales/crm/all');
    else if (tabId === 'conversions' || tabId === 'wraps') navigate(`/sales/crm/seat-covers?tab=${tabId}`);
    else navigate('/sales/crm/seat-covers');
  };

  useEffect(() => {
    if (path.endsWith('/sales/crm/seat-covers') && searchParams.get('tab') === 'all') {
      navigate('/sales/crm/all', { replace: true });
    }
  }, [path, searchParams, navigate]);

  const [cart, setCart] = useState(() => {
    const saved = localStorage.getItem('seatcover_cart');
    return saved ? JSON.parse(saved) : [];
  });
  const [wishlist, setWishlist] = useState(() => {
    const saved = localStorage.getItem('seatcover_wishlist');
    return saved ? JSON.parse(saved) : {};
  });

  const [products, setProducts] = useState([]);

  const byId = (id) => products.find((x) =>
    String(x.id) === String(id) || (x.variantIds || []).some((v) => String(v) === String(id)));
  const [isLoading, setIsLoading] = useState(true);
  const [isWishlistOpen, setIsWishlistOpen] = useState(false);

  // ── FILTERS (applied when the customer presses Search) ──
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [sortBy, setSortBy] = useState('popular');
  const resultsRef = useRef(null);
  const hasApplied = Object.values(filters).some((v) => (Array.isArray(v) ? v.length > 0 : Boolean(v)));
  const [filtersOpen, setFiltersOpen] = useState(false);
  const activeCount = Object.values(filters).reduce((n, v) => n + (Array.isArray(v) ? v.length : v ? 1 : 0), 0);

  // each tab starts with clean filters
  useEffect(() => { setFilters(EMPTY_FILTERS); }, [activeTab]);

  const applyFilters = (next) => {
    setFilters(next);
    setFiltersOpen(false);
    setTimeout(() => resultsRef.current && resultsRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };
  const clearFilters = () => setFilters(EMPTY_FILTERS);

  // ── DYNAMIC DB STATE ──
  const [masterFilters, setMasterFilters] = useState({ makes: [], models: [], categories: [], builders: [], apparelSubcategories: [] });
  // Detail Variants
  const [detailColor, setDetailColor] = useState('black');
  const [detailStitching, setDetailStitching] = useState('black');
  const [detailPattern, setDetailPattern] = useState('Diamond');
  const [detailPackage, setDetailPackage] = useState(() => readSel(searchParams.get('id')).pkg || DEFAULT_PACKAGE);
  const [detailMember, setDetailMember] = useState(() => !!readSel(searchParams.get('id')).member);
  const [detailFitment, setDetailFitment] = useState(0);
  const [currentImageIdx, setCurrentImageIdx] = useState(0);

  const choosePackage = (id) => { setDetailPackage(id); setDetailInstall(null); writeSel(productId, { pkg: id }); };
  const chooseMember = (v) => { setDetailMember(v); writeSel(productId, { member: v }); };

  useEffect(() => localStorage.setItem('seatcover_cart', JSON.stringify(cart)), [cart]);
  useEffect(() => localStorage.setItem('seatcover_wishlist', JSON.stringify(wishlist)), [wishlist]);
  useEffect(() => {
    setBarHidden(false);

  }, [cart.reduce((t, i) => t + i.qty, 0)]);

  const cartCount = cart.reduce((t, i) => t + i.qty, 0);
  const membershipTotal = cart.some(i => i.member) ? MEMBERSHIP_FEE : 0;
  const cartTotal = cart.reduce((t, i) => t + (i.price * i.qty), 0) + membershipTotal;
  const wishlistCount = Object.values(wishlist).filter(Boolean).length;
  const wishlistItems = products.filter(p => wishlist[p.id]);

  // ── FETCH PRODUCTS & FILTERS ──
  useEffect(() => {
    const fetchStoreData = async () => {
      try {
        // Fetch Filter Metadata
        const filterRes = await fetch(`${API_BASE_URL}/products/store-filters`).catch(() => null);
        if (filterRes && filterRes.ok) {
          const filterData = await filterRes.json();
          if (filterData.success) {
            setMasterFilters({
              makes: filterData.makes || [],
              models: filterData.models || [],
              categories: filterData.categories || [],
              builders: filterData.builders || [],
              apparelSubcategories: filterData.apparelSubcategories || []
            });
          }
        }

        // Fetch Products
        const response = await fetch(`${API_BASE_URL}/products`);
        const data = await response.json();
        const items = data.data || data.products || data;

        if (items && Array.isArray(items)) {
          const formattedProducts = items.map((p, index) => {
            let imagesArray = [];
            if (p.image && p.image !== '[]') {
              try {
                const parsed = JSON.parse(p.image);
                if (Array.isArray(parsed)) imagesArray = parsed;
                else if (typeof parsed === 'string') imagesArray = [parsed];
              } catch {
                if (typeof p.image === 'string' && p.image.length > 4) imagesArray = [p.image];
              }
            }

            let finalGallery = imagesArray.map(imgStr => {
              let str = imgStr.replace(/['"\[\]]+/g, '').trim();
              return str.startsWith('http') ? str : `${FRONTEND_URL}/sales/uploads/products/${str}`;
            });

            if (finalGallery.length === 0) finalGallery = ['https://placehold.co/800x600/f3f4f6/9ca3af?text=No+Img'];
            if (finalGallery.length === 1 && finalGallery[0] !== 'https://placehold.co/800x600/f3f4f6/9ca3af?text=No+Img') {
              finalGallery = [finalGallery[0], finalGallery[0], finalGallery[0], finalGallery[0]];
            }

            let dynamicBadge = null;
            if (index === 0) dynamicBadge = { text: 'New Arrival', color: 'green' };

            let price = parseFloat(p.dp || p.ndr || p.price || 185.00);
            let orig = parseFloat(p.ndr) > parseFloat(p.dp) ? parseFloat(p.ndr) : null;
            if (!orig && price < 200) orig = 400.00;

            const baseName = p.display_name || p.name || 'various models';
            const rawFitment = p.fitment || p.fitment_details || '';
            const dynamicFitment = rawFitment.trim() !== '' ? rawFitment : `Precision fit designed for ${baseName}.`;
            const rawShortFitment = p.short_fitment || '';
            const dynamicShortFitment = rawShortFitment.trim() !== '' ? rawShortFitment : 'Custom Fit for Your Vehicle';
            const rating = Number(p.rating) || 0;
            const reviewCount = Number(p.review_count) || 0;

            return {
              id: p.id,
              name: baseName,
              category: p.category_name || 'Bus & Coach',
              // used by the Conversions tab filters (adjust the API field names if yours differ)
              subCategory: String(p.sub_category_name || p.subcategory_name || p.sub_category || '').trim(),
              conversionType: String(p.conversion_type_name || p.conversion_type || '').trim(),
              builder: p.manufacturer_name || '',
              fitments: p.fitments || [],
              price,
              originalPrice: orig,
              badge: dynamicBadge,
              image: finalGallery[0],
              gallery: finalGallery,
              description: p.list_page_description || 'Premium quality seat cover with luxury finish and superior comfort.',
              fitment: dynamicFitment,
              shortFitment: dynamicShortFitment,
              materials: ['Leatherette'],
              stockQty: parseInt(p.qty || 100),
              storeOptions: p.store_options || { leather: [], stitch: [], patterns: [] },
              listDescription: (p.list_page_description || '').trim(),
              detailDescription: (p.detail_page_description || '').trim(),
              rating,
              reviewCount,
              isCustomizable: Number(p.is_customizable) === 1,
              sku: p.sku || '',
              materialColor: p.material_color || '',
              stitchColorName: p.color_name || '',
              patternName: p.pattern_name || '',
              packages: Array.isArray(p.style_extras?.packages) ? p.style_extras.packages : [],
              shippingPerCover: p.style_extras?.shipping_per_cover ?? null,
              productionDays: p.style_extras?.production_days ?? null,
              shippingDays: p.style_extras?.shipping_days ?? null,
              associations: p.style_extras?.associations || [],
              videoUrl: p.style_extras?.video_url || '',
              customFee: parseFloat(p.custom_base_fee) || 0,
              coverage: String(p.wrap_coverage || '').trim(),
              coverageLabel: p.wrap_coverage_label || 'Coverage',
              colors: (() => {
                try { const a = p.wrap_colors ? JSON.parse(p.wrap_colors) : []; return Array.isArray(a) ? a : []; }
                catch { return []; }
              })(),
              priceUnit: p.wrap_price_unit || 'sq ft',
              printAreas: (p.print_areas || []).map(a => ({
                id: a.id, label: a.label, view: a.view,
                x: parseFloat(a.x), y: parseFloat(a.y), w: parseFloat(a.w), h: parseFloat(a.h),
                extraFee: parseFloat(a.extra_fee) || 0,
                maxW: parseFloat(a.max_width_in) || 0,
                maxH: parseFloat(a.max_height_in) || 0,
                image: a.image,
                textBoxes: (() => {
                  try {
                    return (typeof a.text_boxes === 'string' ? JSON.parse(a.text_boxes) : a.text_boxes) || [];
                  }
                  catch {
                    return [];
                  }
                })(),
              })),
            };
          });
          setProducts(groupByStyle(formattedProducts));
        }
      } catch (error) {
        console.error('Failed to fetch store data:', error);
      } finally {
        setIsLoading(false);
      }
    };
    fetchStoreData();
  }, []);

  useEffect(() => {
    if (productId) {
      const p = byId(productId);
      const so = (p && p.storeOptions) || {};
      const sel = readSel(productId);
      setDetailColor(sel.color || so.leather?.[0]?.name || 'black');
      setDetailStitching(so.stitch?.[0]?.name || 'black');
      setDetailPattern(so.patterns?.[0] || 'Diamond');
      setDetailEmbroidery((location.state && location.state.embroidery) || null);
      setDetailInstall(null);
      setDetailPackage(sel.pkg || DEFAULT_PACKAGE);
      setDetailMember(!!sel.member);
      setDetailFitment(0);
      setCurrentImageIdx(0);
      window.scrollTo(0, 0);
      const item = p && cart.find(i => i.cartItemId === location.state?.cartItemId);
      setLinkedId(item ? item.cartItemId : null);
      if (item) {
        setDetailColor(item.selectedColor);
        setDetailStitching(item.selectedStitching);
        setDetailPattern(item.selectedPattern);
        setDetailEmbroidery(item.embroidery || null);
        setDetailPackage(item.packageId || DEFAULT_PACKAGE);
        setDetailMember(!!item.member);
        setDetailInstall(item.installPerCover ? {
          covers: item.installCovers ?? ((item.coversCount || 1) > 1 ? item.coversCount : item.qty),
          perCover: item.installPerCover,
        } : null);
        setDetailFitment(Math.max(0, (p.fitments || []).map(fitmentLabel).filter(Boolean).indexOf(item.selectedFitment)));
      }
    }
  }, [productId, products]);

  // ── OPTIONS FOR THE FILTER SELECTS ──
  const years = useMemo(() => {
    let min = null, max = null;
    products.forEach(p => (p.fitments || []).forEach(f => {
      if (f.year_start) { const y = parseInt(f.year_start, 10); if (min === null || y < min) min = y; }
      if (f.year_end) { const y = parseInt(f.year_end, 10); if (max === null || y > max) max = y; }
    }));
    if (min === null || max === null) return [];
    const list = [];
    for (let y = min; y <= max; y++) list.push(y);
    return list;
  }, [products]);

  const conversionProducts = useMemo(() => products.filter(p => kindOf(p) === 'conversions'), [products]);
  const subCategories = useMemo(() => [...new Set(conversionProducts.map(p => p.subCategory).filter(Boolean))].sort(), [conversionProducts]);
  const conversionTypes = useMemo(() => [...new Set(conversionProducts.map(p => p.conversionType).filter(Boolean))].sort(), [conversionProducts]);

  // ── FILTER + SORT ──
  const filteredProducts = useMemo(() => {
    const f = filters;
    const list = products.filter(p => {
      const kind = kindOf(p);
      if (activeTab === 'all' ? kind === 'apparel' : kind !== activeTab) return false;

      const fits = p.fitments || [];
      if (f.category && !(p.category || '').toLowerCase().includes(f.category.toLowerCase())) return false;
      if (f.make && !fits.some(x => x.make_name === f.make)) return false;
      if (f.model && !fits.some(x => x.model_name === f.model)) return false;
      if (f.builder && !fits.some(x => x.builder_name === f.builder)) return false;
      if (f.subCategory && p.subCategory !== f.subCategory) return false;
      if (f.conversionType && p.conversionType !== f.conversionType) return false;

      // Year range: matches if ANY fitment's years overlap the chosen range.
      // A fitment with no years is treated as "fits all years".
      if (f.yearFrom || f.yearTo) {
        const from = f.yearFrom ? parseInt(f.yearFrom, 10) : -Infinity;
        const to = f.yearTo ? parseInt(f.yearTo, 10) : Infinity;
        const ok = fits.some(x => {
          const s = x.year_start ? parseInt(x.year_start, 10) : null;
          const e = x.year_end ? parseInt(x.year_end, 10) : null;
          if (!s && !e) return true;
          const lo = s !== null ? s : -Infinity;
          const hi = e !== null ? e : Infinity;
          return lo <= to && hi >= from;
        });
        if (!ok) return false;
      }
      return true;
    });

    if (sortBy === 'price-asc') list.sort((a, b) => a.price - b.price);
    else if (sortBy === 'price-desc') list.sort((a, b) => b.price - a.price);
    else if (sortBy === 'name') list.sort((a, b) => a.name.localeCompare(b.name));
    return list;
  }, [products, filters, activeTab, sortBy]);

  // ── ACTIONS ──
  const goHome = () => { searchParams.delete('id'); setSearchParams(searchParams); window.scrollTo(0, 0); };
  const goToProduct = (id) => {
    searchParams.set('id', id);
    setSearchParams(searchParams);
    window.scrollTo(0, 0);
  };
  const goToCart = () => { navigate('/sales/crm/cart'); window.scrollTo(0, 0); };

  const goToEmbroidery = () => {
    if (!viewingProduct) return;
    navigate(`/sales/crm/seat-covers/customize/${viewingProduct.id}`, {
      state: {
        product: viewingProduct,
        returnTo: location.pathname + location.search,
        saved: detailEmbroidery,
        initial: { color: detailColor, stitching: detailStitching, pattern: detailPattern },
        editingCartItemId: linkedId,
        initialQty: currentVariantQty || 1
      },
    });
  };
  const toggleWishlist = (id) => setWishlist(prev => ({ ...prev, [id]: !prev[id] }));

  const embKey = (e) => {
    if (!e) return '';
    const s = JSON.stringify((e.placements || []).map(p => [p.id, p.logoUrl, p.design]));
    let h = 0;
    for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
    return '-emb' + Math.abs(h).toString(36);
  };

  const getVariantQty = (productId, color, arg3, arg4, emb, sel) => {
    const stitching = arg4 !== undefined ? arg3 : 'black';
    const pattern = arg4 !== undefined ? arg4 : arg3;
    const cartItemId = `${productId}-${color}-${stitching}-${pattern}${embKey(emb)}${pkgKey(sel)}`;
    const item = cart.find(i => i.cartItemId === cartItemId);
    return item ? item.qty : 0;
  };

  const handleAddToCart = (product, color, arg3, arg4, emb, sel) => {
    const stitching = arg4 !== undefined ? arg3 : 'black';
    const pattern = arg4 !== undefined ? arg4 : arg3;
    const cartItemId = `${product.id}-${color}-${stitching}-${pattern}${embKey(emb)}${pkgKey(sel)}`;
    const pkg = sel ? buildPackages(product).find(k => k.id === sel.pkg) : null;
    const count = pkg ? pkg.qty : 1;
    const unit = pkg ? (sel.member && pkg.memberPrice != null ? pkg.memberPrice : pkg.price) : product.price;
    const ins = pkg && !pkg.install && sel.install ? sel.install : null;
    const perCover = ins ? ins.perCover : 0;

    setCart(prev => {
      const existing = prev.find(i => i.cartItemId === cartItemId);
      if (existing) return prev.map(i => i.cartItemId === cartItemId ? { ...i, qty: i.qty + 1 } : i);
      return [...prev, {
        ...product, cartItemId,
        price: unit + (emb ? emb.fee * count : 0) + perCover * count,
        selectedColor: color, selectedStitching: stitching, selectedPattern: pattern,
        embroidery: emb || null,
        qty: ins && count === 1 ? ins.covers : 1,
        pkgPrice: pkg ? pkg.price : null,
        pkgMemberPrice: pkg && pkg.memberPrice != null ? pkg.memberPrice : null,
        installPerCover: perCover,
        // package / membership info for the cart + checkout pages
        packageId: pkg ? pkg.id : null,
        packageTitle: pkg ? pkg.title : null,
        coversCount: count,
        installIncluded: !!(pkg && pkg.install) || !!ins,
        member: !!(sel && sel.member),
        membershipFee: sel && sel.member ? MEMBERSHIP_FEE : 0,
        shippingPerCover: product.shippingPerCover ?? SHIPPING_PER_COVER,
        selectedFitment: (sel && sel.fitment) || '',
      }];
    });
  };

  const handleUpdateQty = (product, color, arg3, arg4, arg5, emb, sel) => {
    let stitching = 'black', pattern = 'Diamond', delta = 1;
    if (arg5 !== undefined) { stitching = arg3; pattern = arg4; delta = arg5; }
    else { pattern = arg3; delta = arg4; }
    const cartItemId = `${product.id}-${color}-${stitching}-${pattern}${embKey(emb)}${pkgKey(sel)}`;
    setCart(prev => {
      const existing = prev.find(i => i.cartItemId === cartItemId);
      if (!existing) return prev;
      const newQty = existing.qty + delta;
      if (newQty <= 0) return prev.filter(i => i.cartItemId !== cartItemId);
      return prev.map(i => i.cartItemId === cartItemId ? { ...i, qty: newQty } : i);
    });
  };

  const applyInstallToCartItem = (cartItemId, choice) => {
    setCart(prev => prev.map(i => {
      if (i.cartItemId !== cartItemId || i.pkgPrice == null) return i;
      let next;
      if (choice.large) {
        const big = buildPackages(i).find(k => k.id === 'large');
        if (!big) return i;
        next = {
          ...i, packageId: 'large', packageTitle: big.title, coversCount: big.qty, pkgPrice: big.price,
          pkgMemberPrice: big.memberPrice != null ? big.memberPrice : null, installPerCover: 0, installIncluded: true, qty: 1
        };
      } else {
        next = { ...i, installPerCover: choice.perCover, installIncluded: true, qty: (i.coversCount || 1) > 1 ? i.qty : choice.covers };
      }
      return { ...next, price: linePrice(next) };
    }));
  };

  const changeCartItemQty = (item, delta) => {
    setCart(prev => prev.map(i =>
      i.cartItemId === item.cartItemId ? { ...i, qty: Math.max(1, i.qty + delta) } : i
    ));
  };

  const removeInstallFromCartItem = (cartItemId) => {
    setCart(prev => prev.map(i => {
      if (i.cartItemId !== cartItemId) return i;
      const next = { ...i, installPerCover: 0, installCovers: null, installIncluded: false };
      return { ...next, price: linePrice(next) };
    }));
  };

  const setCartMember = (v) => setCart(prev => prev.map(i => {
    if (i.pkgPrice == null) return i;
    const next = { ...i, member: v, membershipFee: v ? MEMBERSHIP_FEE : 0 };
    return { ...next, price: linePrice(next) };
  }));

  const goToEmbroideryForItem = (it) => {
    const product = byId(it.id);
    if (!product || !(product.isCustomizable && product.printAreas.length)) { goToProduct(it.id); return; }
    writeSel(product.id, { pkg: it.packageId, member: !!it.member });
    navigate(`/sales/crm/seat-covers/customize/${product.id}`, {
      state: {
        product,
        returnTo: `${location.pathname}?id=${product.id}`,
        saved: it.embroidery || null,
        initial: { color: it.selectedColor, stitching: it.selectedStitching, pattern: it.selectedPattern },
        editingCartItemId: it.cartItemId,
        initialQty: it.qty,
      },
    });
  };

  const handleApparelAdd = (product, colorName, sizeName, qty) => {
    const count = Math.max(0, parseInt(qty, 10) || 0);
    if (count <= 0) return;
    const cartItemId = `${product.id}-${colorName}-${sizeName}`;
    setCart(prevCart => {
      const existing = prevCart.find(item => item.cartItemId === cartItemId);
      if (existing) return prevCart.map(item => item.cartItemId === cartItemId ? { ...item, qty: item.qty + count } : item);
      return [...prevCart, {
        ...product, cartItemId, selectedColor: colorName, selectedStitching: sizeName, selectedPattern: sizeName,
        type: product.type || 'Apparel', qty: count,
      }];
    });
  };

  // Custom tee (configurator) → deterministic cart line so identical configs replace instead of duplicating.
  const handleCustomTeeAdd = (product, config) => {
    const sig = JSON.stringify(config || {});
    let hash = 0;
    for (let i = 0; i < sig.length; i++) {
      hash = (Math.imul(31, hash) + sig.charCodeAt(i)) | 0;
    }
    const cartItemId = `tee-${product.id}-${Math.abs(hash).toString(36)}`;
    const bundlePrice = Number(config && config.estTotal) || 0;
    setCart(prevCart => {
      const existing = prevCart.find(item => item.cartItemId === cartItemId);
      if (existing) return prevCart;
      return [...prevCart, {
        ...product,
        name: product.name || 'Custom Tee',
        image: product.image || '',
        cartItemId,
        price: bundlePrice,
        originalPrice: 0,
        qty: 1,
        type: 'A',
        isCustomApparel: true,
        totalPieces: (config && config.totalPieces) || 0,
        apparel: config || {},
      }];
    });
  };

  const handleWrapAdd = (product, q) => {
    const cartItemId = `wrap-${product.id}-${JSON.stringify(q)}`;
    setCart(prev => prev.some(i => i.cartItemId === cartItemId) ? prev : [...prev, {
      ...product, cartItemId, price: q.total, originalPrice: null, qty: 1, type: 'Wrap',
      selectedColor: q.graphic,
      selectedStitching: `${q.area} sq ft`,
      selectedPattern: q.design,
      wrapQuote: q,
    }]);
  };

  const viewingProduct = productId ? byId(productId) : null;

  const detailPackages = viewingProduct ? buildPackages(viewingProduct) : [];
  const detailFitments = viewingProduct ? (viewingProduct.fitments || []).map(fitmentLabel).filter(Boolean) : [];
  const selNow = detailPackages.length
    ? { pkg: detailPackage, member: detailMember, fitment: detailFitments[detailFitment] || '', install: detailInstall }
    : undefined;
  const linked = viewingProduct ? cart.find(i => i.cartItemId === linkedId) : null;
  const currentVariantQty = linked ? linked.qty : viewingProduct
    ? getVariantQty(viewingProduct.id, detailColor, detailStitching, detailPattern, detailEmbroidery, selNow) : 0;

  useEffect(() => {
    if (!linked || !selNow) return;
    const pkg = detailPackages.find(k => k.id === selNow.pkg);
    if (!pkg) return;
    const count = pkg.qty;
    const ins = !pkg.install ? selNow.install : null;
    setCart(prev => prev.map(i => {
      if (i.cartItemId !== linkedId) return i;
      const next = {
        ...i,
        selectedColor: detailColor, selectedStitching: detailStitching, selectedPattern: detailPattern,
        embroidery: detailEmbroidery,
        packageId: pkg.id, packageTitle: pkg.title, coversCount: count,
        pkgPrice: pkg.price, pkgMemberPrice: pkg.memberPrice ?? null,
        installPerCover: ins ? ins.perCover : 0,
        installCovers: ins ? ins.covers : null,
        installIncluded: !!pkg.install || !!ins,
        member: selNow.member, membershipFee: selNow.member ? MEMBERSHIP_FEE : 0,
        selectedFitment: selNow.fitment,
        qty: ins && count === 1 && i.installCovers !== ins.covers ? ins.covers
          : (i.coversCount || 1) === count ? i.qty : 1,
      };
      return { ...next, price: linePrice(next) };
    }));
  }, [linkedId, detailColor, detailStitching, detailPattern, detailEmbroidery, detailPackage, detailMember, detailInstall, detailFitment]);

  const renderDefaultCard = (product) => (
    <ProductCard
      key={product.id}
      product={product}
      wishlist={wishlist}
      getVariantQty={getVariantQty}
      handleUpdateQty={handleUpdateQty}
      toggleWishlist={toggleWishlist}
      handleAddToCart={handleAddToCart}
      onClickImage={() => goToProduct(product.id)}
    />
  );

  const renderCard = (product) => {
    const kind = kindOf(product);
    if (kind === 'wraps') {
      return (
        <WrapCard
          key={product.id}
          product={product}
          wished={wishlist[product.id]}
          onToggleWish={toggleWishlist}
          onOpen={goToProduct}
        />
      );
    }
    return kind !== 'covers' ? renderDefaultCard(product) : (
      <SeatCoverCard
        key={product.id}
        product={product}
        wished={wishlist[product.id]}
        onToggleWish={toggleWishlist}
        onOpen={(id, color) => { if (color) writeSel(id, { color }); goToProduct(id); }}
      />
    );
  };

  const filterPanel = (
    <AdvanceFilters open={filtersOpen} onToggle={() => setFiltersOpen((o) => !o)} activeCount={activeCount}>
      <StoreFilters
        tab={activeTab}
        masterFilters={masterFilters}
        years={years}
        subCategories={subCategories}
        conversionTypes={conversionTypes}
        applied={filters}
        onSearch={applyFilters}
        onTabChange={handleTabChange}
      />
    </AdvanceFilters>
  );

  const barItem = barInstallFor ? cart.find(i => i.cartItemId === barInstallFor) : null;
  const barBig = barItem ? buildPackages(barItem).find(k => k.id === 'large') : null;

  return (
    <div style={{ backgroundColor: PALETTE.bg, minHeight: '100vh', fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif", letterSpacing: '-0.01em', paddingBottom: cartCount > 0 && !barHidden ? '320px' : '80px' }}>

      <Header
        cartCount={cartCount} cartTotal={cartTotal}
        wishlistCount={wishlistCount} onBrandClick={goHome}
        onCartClick={goToCart} onWishlistClick={() => setIsWishlistOpen(true)}
      />
      <WishlistDrawer
        isOpen={isWishlistOpen} onClose={() => setIsWishlistOpen(false)}
        wishlistItems={wishlistItems} toggleWishlist={toggleWishlist} goToProduct={goToProduct}
      />

      {viewingProduct && kindOf(viewingProduct) === 'wraps' ? (
        <WrapDetail
          key={viewingProduct.id}
          product={viewingProduct}
          onBack={goHome}
          onAdd={(q) => handleWrapAdd(viewingProduct, q)}
          onBuyNow={(q) => { handleWrapAdd(viewingProduct, q); goToCart(); }}
        />
      ) : viewingProduct ? (
        // ── PRODUCT DETAIL PAGE ──
        <ProductDetail
          product={viewingProduct}
          wishlist={wishlist}
          toggleWishlist={toggleWishlist}
          color={detailColor} setColor={setDetailColor}
          stitching={detailStitching} setStitching={setDetailStitching}
          pattern={detailPattern} setPattern={setDetailPattern}
          imageIdx={currentImageIdx} setImageIdx={setCurrentImageIdx}
          qty={currentVariantQty}
          embroidery={detailEmbroidery} setEmbroidery={setDetailEmbroidery}
          embroideryEnabled={!!(viewingProduct.isCustomizable && viewingProduct.printAreas && viewingProduct.printAreas.length)}
          embroideryFee={viewingProduct.customFee || 0}
          onCustomize={goToEmbroidery}
          packages={detailPackages}
          packageId={detailPackage}
          onPackageChange={choosePackage}
          member={detailMember}
          onMemberChange={chooseMember}
          membershipFee={MEMBERSHIP_FEE}
          fitments={detailFitments}
          fitmentIndex={detailFitment}
          onFitmentChange={setDetailFitment}
          shippingPerCover={viewingProduct.shippingPerCover ?? SHIPPING_PER_COVER}
          productionDays={viewingProduct.productionDays ?? undefined}
          shippingDays={viewingProduct.shippingDays ?? undefined}
          associations={viewingProduct.associations?.length ? viewingProduct.associations : ASSOCIATIONS}
          onWatchVideo={viewingProduct.videoUrl ? () => window.open(viewingProduct.videoUrl, '_blank', 'noopener') : undefined}
          install={detailInstall}
          onApplyInstall={setDetailInstall}
          onAdd={() => handleAddToCart(viewingProduct, detailColor, detailStitching, detailPattern, detailEmbroidery, selNow)}
          onUpdateQty={(d) => linked
            ? setCart(prev => prev.map(i => i.cartItemId === linkedId ? { ...i, qty: i.qty + d } : i).filter(i => i.qty > 0))
            : handleUpdateQty(viewingProduct, detailColor, detailStitching, detailPattern, d, detailEmbroidery, selNow)}
          onBuyNow={() => {
            // plain cover: no embroidery, no add-on installation
            handleAddToCart(
              viewingProduct, detailColor, detailStitching, detailPattern,
              null,
              selNow ? { ...selNow, install: null } : selNow
            );
            goToCart();
          }}
          onBack={goHome}

        />
      ) : (
        // ── MAIN STOREFRONT LIST VIEW ──
        <div className="container">
          <StoreTabs active={activeTab} onChange={handleTabChange} />
          {activeTab === 'wraps' ? <WrapsPromo /> : <PromoBanner />}

          {activeTab === 'apparel' ? (
            <>
              {filterPanel}

              <ApparelSection types={filters.apparelTypes} cart={cart} handleApparelAdd={handleApparelAdd} handleCustomTeeAdd={handleCustomTeeAdd} goToCart={goToCart} />
            </>
          ) : (
            <>
              {filterPanel}

              <div className="sf-results" ref={resultsRef}>
                <span className="sf-count">
                  {filteredProducts.length} {activeTab === 'wraps' ? 'result' : 'product'}{filteredProducts.length === 1 ? '' : 's'} found
                </span>
                {hasApplied && <button type="button" className="sf-clear" onClick={clearFilters}>Clear filters</button>}
                <label className="sf-sort">
                  Sort by:
                  <span className="sf-sort-val">
                    <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} aria-label="Sort products">
                      <option value="popular">Popular</option>
                      <option value="price-asc">Price: Low to High</option>
                      <option value="price-desc">Price: High to Low</option>
                      <option value="name">Name</option>
                    </select>
                    <SortChevron dir="down" size={16} />
                  </span>
                </label>
              </div>

              <div className={activeTab === 'wraps' ? 'wc-grid' : `product-grid ${activeTab === 'covers' || activeTab === 'all' ? 'scc-grid' : ''}`}>
                {isLoading ? (
                  <div style={{ padding: '40px', width: '100%', textAlign: 'center', gridColumn: '1 / -1', color: '#6b7280' }}>
                    Loading products…
                  </div>
                ) : filteredProducts.length === 0 && activeTab !== 'all' ? (
                  <div style={{ padding: '60px 20px', width: '100%', textAlign: 'center', gridColumn: '1 / -1', color: '#6b7280', background: '#f8fafc', borderRadius: '16px', border: '1px dashed #e2e8f0' }}>
                    <div style={{ fontSize: '16px', fontWeight: 700, color: '#1e293b', marginBottom: '8px' }}>No exact matches found</div>
                    <div style={{ fontSize: '14px' }}>Try adjusting your filters to see more products.</div>
                    {hasApplied && (
                      <button
                        onClick={clearFilters}
                        style={{ marginTop: '16px', background: '#fff', border: '1.5px solid #cbd5e1', padding: '8px 16px', borderRadius: '8px', cursor: 'pointer', fontWeight: 600, color: '#334155' }}>
                        Clear All Filters
                      </button>
                    )}
                  </div>
                ) : (
                  filteredProducts.map(renderCard)
                )}

                {activeTab === 'all' && !isLoading && (
                  <ApparelSection embedded cart={cart} handleApparelAdd={handleApparelAdd} handleCustomTeeAdd={handleCustomTeeAdd} goToCart={goToCart} />
                )}
              </div>
            </>
          )}
        </div>
      )}

      {cartCount > 0 && !barHidden && !(viewingProduct && kindOf(viewingProduct) === 'wraps') && (
        <CartStickyBar
          cart={cart} cartCount={cartCount} cartTotal={cartTotal}
          membershipFee={MEMBERSHIP_FEE}
          onViewCart={goToCart} onClose={() => setBarHidden(true)}
          onUploadLogo={goToEmbroideryForItem}
          onInstall={(it) => setBarInstallFor(it.cartItemId)}
          onJoin={() => { setCartMember(true); if (linked) chooseMember(true); }}
          onQty={changeCartItemQty}
        />
      )}
      {barItem && (() => {
        const unit = barItem.member && barItem.pkgMemberPrice != null ? barItem.pkgMemberPrice : barItem.pkgPrice;
        const labels = [...new Set((barItem.embroidery?.placements || []).map(p => p.label).filter(Boolean))].join(', ');
        return (
          <InstallModal
            startCount={(barItem.coversCount || 1) > 1 ? barItem.coversCount : Math.max(10, barItem.qty)}
            fixed={(barItem.coversCount || 1) > 1}
            largeAvailable={!!barBig}
            largePrice={barBig ? (barItem.member && barBig.memberPrice != null ? barBig.memberPrice : barBig.price) : 0}
            coverPrice={unit / (barItem.coversCount || 1)}
            originalQty={barItem.installPerCover ? 1 : barItem.qty}
            embroideryFee={barItem.embroidery?.fee || 0}
            embroideryLabel={labels}
            hasInstall={!!barItem.installPerCover}
            onRemove={() => {
              removeInstallFromCartItem(barItem.cartItemId);
              if (barItem.cartItemId === linkedId) setDetailInstall(null);
            }}
            onWatchVideo={viewingProduct?.videoUrl ? () => window.open(viewingProduct.videoUrl, '_blank', 'noopener') : undefined}
            onClose={() => setBarInstallFor(null)}
            onApply={(c) => {
              applyInstallToCartItem(barItem.cartItemId, c);
              if (barItem.cartItemId !== linkedId) return;
              if (c.large) { setDetailPackage('large'); setDetailInstall(null); }
              else setDetailInstall({ covers: c.covers, perCover: c.perCover });
            }}
          />
        );
      })()}

      {/* {barItem && (
        <InstallModal
          startCount={(barItem.coversCount || 1) > 1 ? barItem.coversCount : Math.max(10, barItem.qty)}
          fixed={(barItem.coversCount || 1) > 1}
          largeAvailable={!!barBig}
          largePrice={barBig ? (barItem.member && barBig.memberPrice != null ? barBig.memberPrice : barBig.price) : 0}
          onClose={() => setBarInstallFor(null)}
          onApply={(c) => applyInstallToCartItem(barItem.cartItemId, c)}
        />
      )} */}
    </div>
  );
};

export default Storefront;