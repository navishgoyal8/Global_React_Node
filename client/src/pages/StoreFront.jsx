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
import { getRating } from '../utils/ratings';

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

// ── STICKY CART BAR ───────────────────────────────────────────────────────────
const CartStickyBar = ({ cartCount, cartTotal, onCheckoutClick }) => (
  <div className="sticky-cart-bar" style={{ boxShadow: '0 -4px 20px rgba(0,0,0,0.08)', zIndex: 100 }}>
    <div className="cart-info">
      <div className="cart-icon-wrapper" style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '8px' }}>
        <CartIcon size={24} />
        <span className="cart-badge" style={{ top: '-5px', right: '-5px' }}>{cartCount}</span>
      </div>
      <div className="cart-info-text">
        <div className="title" style={{ fontSize: '13px', fontWeight: 800 }}>{cartCount} Items in Cart</div>
        <div className="subtitle" style={{ fontSize: '12px' }}>Total: <span className="price" style={{ fontSize: '15px', fontWeight: 800 }}>${cartTotal.toFixed(2)}</span></div>
        <div style={{ fontSize: '10px', color: '#64748b', marginTop: '2px', fontWeight: '600', lineHeight: '1.2', letterSpacing: '-0.01em', maxWidth: '160px' }}>
          Discounts apply at checkout
        </div>
      </div>
    </div>
    <button className="btn-checkout" onClick={onCheckoutClick} style={{ padding: '12px 24px', fontSize: '14px', borderRadius: '30px' }}>View Cart →</button>
  </div>
);

const Storefront = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const productId = searchParams.get('id');
  const [detailEmbroidery, setDetailEmbroidery] = useState(null);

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
  const [currentImageIdx, setCurrentImageIdx] = useState(0);

  useEffect(() => localStorage.setItem('seatcover_cart', JSON.stringify(cart)), [cart]);
  useEffect(() => localStorage.setItem('seatcover_wishlist', JSON.stringify(wishlist)), [wishlist]);

  const cartCount = cart.reduce((t, i) => t + i.qty, 0);
  const cartTotal = cart.reduce((t, i) => t + (i.price * i.qty), 0);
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
            const { rating, reviewCount } = getRating(p.id, p.rating, p.review_count);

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
              customFee: parseFloat(p.custom_base_fee) || 0,
              printAreas: (p.print_areas || []).map(a => ({
                id: a.id, label: a.label, view: a.view,
                x: parseFloat(a.x), y: parseFloat(a.y), w: parseFloat(a.w), h: parseFloat(a.h),
                extraFee: parseFloat(a.extra_fee) || 0,
                maxW: parseFloat(a.max_width_in) || 0,
                maxH: parseFloat(a.max_height_in) || 0,
                image: a.image,
              })),
            };
          });
          setProducts(formattedProducts);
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
    const p = products.find(x => x.id.toString() === productId);
    const so = (p && p.storeOptions) || {};
    setDetailColor(so.leather?.[0]?.name || 'black');
    setDetailStitching(so.stitch?.[0]?.name || 'black');
    setDetailPattern(so.patterns?.[0] || 'Diamond');
        setDetailEmbroidery((location.state && location.state.embroidery) || null);
    setCurrentImageIdx(0);
    setDetailEmbroidery(null);
    window.scrollTo(0, 0);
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

const getVariantQty = (productId, color, arg3, arg4, emb) => {
  const stitching = arg4 !== undefined ? arg3 : 'black';
  const pattern = arg4 !== undefined ? arg4 : arg3;
  const cartItemId = `${productId}-${color}-${stitching}-${pattern}${embKey(emb)}`;
  const item = cart.find(i => i.cartItemId === cartItemId);
  return item ? item.qty : 0;
};

const handleAddToCart = (product, color, arg3, arg4, emb) => {
  const stitching = arg4 !== undefined ? arg3 : 'black';
  const pattern = arg4 !== undefined ? arg4 : arg3;
  const cartItemId = `${product.id}-${color}-${stitching}-${pattern}${embKey(emb)}`;
  setCart(prev => {
    const existing = prev.find(i => i.cartItemId === cartItemId);
    if (existing) return prev.map(i => i.cartItemId === cartItemId ? { ...i, qty: i.qty + 1 } : i);
    return [...prev, {
      ...product, cartItemId,
      price: product.price + (emb ? emb.fee : 0),
      selectedColor: color, selectedStitching: stitching, selectedPattern: pattern,
      embroidery: emb || null, qty: 1,
    }];
  });
};

// delta is arg5, embroidery is arg6
const handleUpdateQty = (product, color, arg3, arg4, arg5, emb) => {
  let stitching = 'black', pattern = 'Diamond', delta = 1;
  if (arg5 !== undefined) { stitching = arg3; pattern = arg4; delta = arg5; }
  else { pattern = arg3; delta = arg4; }
  const cartItemId = `${product.id}-${color}-${stitching}-${pattern}${embKey(emb)}`;
  setCart(prev => {
    const existing = prev.find(i => i.cartItemId === cartItemId);
    if (!existing) return prev;
    const newQty = existing.qty + delta;
    if (newQty <= 0) return prev.filter(i => i.cartItemId !== cartItemId);
    return prev.map(i => i.cartItemId === cartItemId ? { ...i, qty: newQty } : i);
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

  const viewingProduct = productId ? products.find(p => p.id.toString() === productId) : null;
  const currentVariantQty = viewingProduct
    ? getVariantQty(viewingProduct.id, detailColor, detailStitching, detailPattern, detailEmbroidery) : 0;

  const renderCard = (product) => (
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

  return (
    <div style={{ backgroundColor: PALETTE.bg, minHeight: '100vh', fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif", letterSpacing: '-0.01em', paddingBottom: '80px' }}>

      <Header
        cartCount={cartCount} cartTotal={cartTotal}
        wishlistCount={wishlistCount} onBrandClick={goHome}
        onCartClick={goToCart} onWishlistClick={() => setIsWishlistOpen(true)}
      />
      <WishlistDrawer
        isOpen={isWishlistOpen} onClose={() => setIsWishlistOpen(false)}
        wishlistItems={wishlistItems} toggleWishlist={toggleWishlist} goToProduct={goToProduct}
      />

      {viewingProduct ? (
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
          onAdd={() => handleAddToCart(viewingProduct, detailColor, detailStitching, detailPattern, detailEmbroidery)}
          onUpdateQty={(d) => handleUpdateQty(viewingProduct, detailColor, detailStitching, detailPattern, d, detailEmbroidery)}
          onBuyNow={() => {
            if (currentVariantQty === 0) handleAddToCart(viewingProduct, detailColor, detailStitching, detailPattern, detailEmbroidery);
            goToCart();
          }}
          onBack={goHome}
          shippingPerCover={27}
        />
      ) : (
        // ── MAIN STOREFRONT LIST VIEW ──
        <div className="container">
          <StoreTabs active={activeTab} onChange={handleTabChange} />
          <PromoBanner />

          {activeTab === 'apparel' ? (
            <>
              {filterPanel}

              <ApparelSection types={filters.apparelTypes} cart={cart} handleApparelAdd={handleApparelAdd} handleCustomTeeAdd={handleCustomTeeAdd} goToCart={goToCart} />
            </>  
                    ) : (
            <>
              {filterPanel}

              <div className="sf-results" ref={resultsRef}>
                <span className="sf-count">{filteredProducts.length} product{filteredProducts.length === 1 ? '' : 's'} found</span>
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

              <div className="product-grid">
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

      {cartCount > 0 && <CartStickyBar cartCount={cartCount} cartTotal={cartTotal} onCheckoutClick={goToCart} />}
    </div>
  );
};

export default Storefront;