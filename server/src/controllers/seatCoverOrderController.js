// server/src/controllers/seatCoverOrder.js
const MEMBERSHIP_FEE = 345;
const round2 = (n) => Math.round(n * 100) / 100;

// TODO: return this style's saved packages (the same source your products API uses for style_extras.packages)
const getStylePackages = async (connection, product) => [];

const defaultPackages = (price) => [
  { id: 'single', title: 'Individual Cover', price, memberPrice: Math.max(0, price - 6), qty: 1 },
  { id: 'without', title: 'All 39 Covers · No Installation', price: 6981, memberPrice: 6591, qty: 39 },
  { id: 'with', title: 'All 39 Covers + Installation', price: 11895, memberPrice: 9750, qty: 39, install: true },
  { id: 'large', title: '57-Cover + Install Package', price: 14995, memberPrice: 14995, qty: 57, install: true },
];

// server-side price of one seat cover cart line (before embroidery)
const priceCoverLine = async (connection, product, item, basePrice) => {
  if (!item.packageId) {
    return { coverUnit: basePrice, count: 1, installPerCover: 0, member: false, packageId: null, title: null };
  }
  const custom = await getStylePackages(connection, product);
  const pkg = (custom.length ? custom : defaultPackages(basePrice)).find((k) => k.id === item.packageId);
  if (!pkg) throw new Error('This package is no longer available.');

  const price = Number(pkg.price ?? basePrice);
  const memberPrice = Number(pkg.memberPrice ?? (pkg.id === 'single' ? Math.max(0, price - 6) : price));
  const member = !!item.member;

  // NOTE: the rate comes from the browser. Replace with your InstallModal rate table.
  const installPerCover = pkg.install ? 0 : Number(item.installPerCover) || 0;
  if (installPerCover < 0) throw new Error('Invalid installation price.');

  return {
    coverUnit: member ? memberPrice : price,
    count: Number(pkg.qty) || 1,
    installPerCover, member, packageId: pkg.id, title: pkg.title,
  };
};

// the membership product that the existing activation code will process
const membershipItem = async (connection) => {
  const [[row]] = await connection.query(
    'SELECT id, display_name, listing_count FROM sale_products WHERE type = 2 AND price = ? LIMIT 1',
    [MEMBERSHIP_FEE]
  );
  if (!row) throw new Error('Membership product is not set up. Please contact us.');
  return { type: 'M', qty: 1, productId: row.id, dbName: row.display_name, actualPrice: MEMBERSHIP_FEE, listingCount: row.listing_count || 0 };
};

// keeps the text, colours, fonts and sizes, not only the image
const toPlacement = (p, persistLogo) => ({
  id: p.id,
  areaId: p.areaId ?? p.id,
  type: p.type === 'text' ? 'text' : 'logo',
  label: String(p.label || '').slice(0, 60),
  row1: String(p.row1 || '').slice(0, 60),
  row2: String(p.row2 || '').slice(0, 60),
  styles: p.styles || null,
  logoUrl: persistLogo(p.logoUrl),
  area: p.area || null,
  design: p.design || null,
  bgImage: p.bgImage || null,
});

const saveExtras = (connection, orderId, orderItemId, item) => {
  const covers = item.count * item.qty;
  return connection.query(
    `INSERT INTO order_item_extras
     (order_id, order_item_id, package_id, package_title, covers, is_member, cover_total,
      embroidery_total, install_per_cover, install_total, fitment)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [orderId, orderItemId, item.packageId, item.title, covers, item.member ? 1 : 0,
      round2(item.coverUnit * item.qty), round2((item.embFee || 0) * covers),
      item.installPerCover, round2(item.installPerCover * covers),
      String(item.selectedFitment || '').slice(0, 120)]
  );
};

module.exports = { priceCoverLine, membershipItem, toPlacement, saveExtras, round2 };