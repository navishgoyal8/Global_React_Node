// server/src/controllers/orderController.js
const db = require('../config/db');
const bcrypt = require('bcrypt');
const crypto = require('crypto');
const { priceCoverLine, membershipItem, toPlacement, saveExtras } = require('./seatCoverOrderController');

const SHARED_SECRET = 'GlobalLimosSeatCoversSecret12345';

// Helper function to map frontend strings into your PHP Database Codes
const mapVariantCode = (val, type) => {
  if (!val) return '';
  const str = val.toLowerCase().trim();
  if (type === 'color') {
    const map = { 'black': 'BLK', 'grey': 'GRY', 'brown': 'BRN', 'beige': 'BEI', 'white': 'WHT', 'red': 'RED', 'navy': 'NVY', 'blue': 'BLU', 'gold': 'GLD', 'silver': 'SLV' };
    return map[str] || val;
  }
  if (type === 'pattern') {
    const map = { 'diamond': 'DIA', 'hexagon': 'HEX', 'v': 'V', 'plain': 'PLN', 'quilted': 'QLT' };
    return map[str] || val;
  }
  return val;
};

// Storefront items use selected*, invoice-loaded items use leatherColor/stitchColor/pattern.
const getSeatVariant = (item) => ({
  color: item.selectedColor || item.leatherColor || '',
  stitching: item.selectedStitching || item.stitchColor || '',
  pattern: item.selectedPattern || item.pattern || '',
});

const fs = require('fs');
const path = require('path');

const APPAREL_UPLOAD_DIR = path.join(__dirname, '../../uploads/apparel');

// Base64 data URL -> file on disk, returns the public path.
// Normal URLs are returned as-is. SVG is intentionally not accepted (XSS risk when served).
const persistLogo = (logoUrl) => {
  if (!logoUrl) return null;
  const m = /^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/.exec(logoUrl);
  if (!m) {
    if (logoUrl.startsWith('data:')) throw new Error('Unsupported logo file type. Use PNG, JPG or WEBP.');
    return String(logoUrl).slice(0, 500);
  }
  const ext = m[1] === 'jpeg' ? 'jpg' : m[1];
  fs.mkdirSync(APPAREL_UPLOAD_DIR, { recursive: true });
  const fileName = `${crypto.randomBytes(12).toString('hex')}.${ext}`;
  fs.writeFileSync(path.join(APPAREL_UPLOAD_DIR, fileName), Buffer.from(m[2], 'base64'));
  return `/uploads/apparel/${fileName}`;
};

// Inserts the apparel detail row + one row per size. Runs inside the checkout transaction.
const insertApparelDetails = async (connection, { orderId, orderItemId, productId, item }) => {
  const cfg = item.apparel || {};

  const sizes = Object.entries(cfg.sizes || {})
    .map(([s, q]) => [String(s).trim().slice(0, 10), parseInt(q, 10) || 0])
    .filter(([s, q]) => s && q > 0);

  const totalPieces = sizes.reduce((t, [, q]) => t + q, 0);
  if (totalPieces === 0) throw new Error('Custom apparel must have at least one piece in a size.');

  const logoPath = persistLogo(cfg.logoUrl);
  const designJson = JSON.stringify({
    design: cfg.design || null,
    area: cfg.area || null,
    bgImage: cfg.bgImage || item.image || null
  }); // editState is intentionally not stored

  const [apparelResult] = await connection.query(
    `INSERT INTO order_item_apparel
     (order_id, order_item_id, product_id, color, decoration, placement, total_pieces,
      notes, design_json, logo_url, production_status, created_on)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NOW())`,
    [
      orderId, orderItemId, productId,
      String(cfg.color || 'Standard').slice(0, 50),
      String(cfg.decoration || '').slice(0, 50),
      String(cfg.placement || '').slice(0, 50),
      totalPieces,
      cfg.notes || null,
      designJson,
      logoPath
    ]
  );

  await connection.query(
    'INSERT INTO order_item_apparel_sizes (apparel_id, size, qty) VALUES ?',
    [sizes.map(([size, qty]) => [apparelResult.insertId, size, qty])]
  );
};

// =========================================================================
// PUBLIC CHECKOUT (STOREFRONT ROUTE)
// =========================================================================

const round2 = (n) => Math.round(n * 100) / 100;

const createPhysicalOrder = async (connection, { userId, customerData, items, shipping, orderGroupRef, promoRate = 0 }) => {

  const subtotal = round2(items.reduce((s, it) => s + it.lineUnit * it.qty, 0));
  const discount = round2(subtotal * promoRate);
  const tax = round2((subtotal - discount) * 0.08);
  const total = round2(subtotal - discount + tax + shipping);

  const busDetail = items.map(item => {
    if (item.isCustomApparel) {
      const cfg = item.apparel || {};
      const sizes = Object.entries(cfg.sizes || {})
        .filter(([, q]) => Number(q) > 0)
        .map(([s, q]) => `${s} x${q}`)
        .join(', ');
      const bits = ['Custom', cfg.color, cfg.decoration, item.qty === 1 && sizes].filter(Boolean);
      return `${item.dbName} x${item.qty} (${bits.join(' · ')})`;
    }
    const v = getSeatVariant(item);
    return `${item.dbName} x${item.qty} (Leather: ${v.color || 'Standard'}, Stitch: ${v.stitching || 'Standard'}, Pattern: ${v.pattern || 'Standard'})`;
  }).join(' | ');

  const [orderResult] = await connection.query(
    `INSERT INTO orders 
    (user_id, type, business_name, firstname, lastname, email, phone_code, cellnumber, alt_phone,
     bus_detail, bus_detail_2, broker, city_id, state_id, country_id, city, state, country, 
     address, zipcode, order_city, order_state, order_country, order_zipcode, order_address, 
     total_price, order_amount, payment_status, paid_amount, order_from, website_id, orders_status, status, is_deleted, created_on, created_by, modified_on) 
    VALUES (?, 1, '', ?, ?, ?, 0, ?, 0, ?, ?, '', 0, 0, 0, ?, ?, '', ?, ?, ?, ?, '', ?, ?, ?, ?, 1, ?, 'website', 1, 1, 1, 0, NOW(), ?, NOW())`,
    [
      userId, customerData.firstName || '', customerData.lastName || '', customerData.email, customerData.phone || '',
      busDetail, busDetail, customerData.city || '', customerData.state || '', customerData.address || '', customerData.zip || '',
      customerData.city || '', customerData.state || '', customerData.zip || '', customerData.address || '',
      subtotal.toString(), total, total, userId
    ]
  );
  const orderId = orderResult.insertId;

  await connection.query(
    `UPDATE orders SET tax_amount = ?, shipping_amount = ?, discount_amount = ?, order_group_ref = ? WHERE id = ?`,
    [tax, shipping, discount, orderGroupRef, orderId]
  );

  for (const item of items) {
    const isCover = !item.isCustomApparel;
    const covers = isCover ? item.count * item.qty : item.qty;
    const unit = isCover ? item.coverUnit / item.count : item.actualPrice;
    const totalValue = isCover ? item.coverUnit * item.qty : item.actualPrice * item.qty;
    let lColor, sColor, patternCode, description;
    if (item.isCustomApparel) {
      const cfg = item.apparel || {};
      description = `Custom · ${cfg.color || 'Standard'} · ${cfg.decoration || 'Decoration'} · ${cfg.placement || ''}`.slice(0, 250);
      lColor = String(cfg.color || 'Standard').toLowerCase();
      sColor = String(cfg.decoration || '').toLowerCase();
      patternCode = String(cfg.placement || '').toLowerCase();
    } else {
      const v = getSeatVariant(item);
      description = `${v.color || 'Standard'} - ${v.pattern || 'Standard'}`;
      lColor = mapVariantCode(v.color, 'color');
      sColor = mapVariantCode(v.stitching, 'color');
      patternCode = mapVariantCode(v.pattern, 'pattern');
    }

    const [itemResult] = await connection.query(
      `INSERT INTO order_items 
       (order_id, category, product, leather_color, stitch_color, pattern, description, ndr, discount, disc_price, qty, total_price, created_at) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, NOW())`,
      [orderId, item.categoryId, item.productId, lColor, sColor, patternCode, description,
        Math.round(unit), Math.round(unit), covers, Math.round(totalValue)]
    );

    if (item.isCustomApparel) {
      await insertApparelDetails(connection, { orderId, orderItemId: itemResult.insertId, productId: item.productId, item });
    } else {
      await connection.query('UPDATE products SET qty = qty - ?, modified_on = NOW() WHERE id = ?', [covers, item.productId]);
      await saveExtras(connection, orderId, itemResult.insertId, item);
      if (item.embroidery && (item.embroidery.placements || []).length) {

        const placements = item.embroidery.placements.map(p => toPlacement(p, persistLogo));
        await connection.query(
          `INSERT INTO order_item_embroidery (order_id, order_item_id, thread_color, fee_per_cover, placements_json, created_on)
           VALUES (?, ?, ?, ?, ?, NOW())`,
          [orderId, itemResult.insertId, String(item.embroidery.threadColor || '').slice(0, 60), item.embFee || 0, JSON.stringify(placements)]);
      }
    }
  }

  return { orderId, subtotal, tax, shipping, total };
};

exports.processCheckout = async (req, res) => {

  const { cart, paymentMethod, customerData, promoCode, expectedTotal } = req.body;
  // console.log("cart",cart)
  const ip_address = req.ip || req.connection.remoteAddress || '127.0.0.1';

  const connection = await db.getConnection();

  try {
    await connection.beginTransaction();

    // ==========================================
    // 1. RESOLVE ACCOUNT
    // ==========================================
    let userId = null;
    if (customerData && customerData.email) {
      const [existingUsers] = await connection.query('SELECT id FROM global_limo_user WHERE email = ?', [customerData.email]);
      if (existingUsers.length > 0) {
        userId = existingUsers[0].id;
      } else {
        const generatedPassword = crypto.randomBytes(4).toString('hex');
        const hashedPassword = await bcrypt.hash(generatedPassword, 10);

        // FIXED: Added username (copies email) and set password_status = 1
        const [newUser] = await connection.query(
          `INSERT INTO global_limo_user 
          (firstname, lastname, email, username, cellnumber, address, password, group_id, lang_id, created_on, password_status, active, is_verified, acceptance) 
          VALUES (?, ?, ?, ?, ?, ?, ?, 4, 1, NOW(), 1, 1, 1, 1)`,
          [
            customerData.firstName || '',
            customerData.lastName || '',
            customerData.email,
            customerData.email, // Assign email to the username column
            customerData.phone || '',
            customerData.address || '',
            hashedPassword
          ]
        );
        userId = newUser.insertId;
      }
    }
    if (!userId) throw new Error("Could not resolve or create user account. Email is required.");

    const algorithm = 'aes-256-cbc';
    const key = Buffer.from(SHARED_SECRET, 'utf8');
    const iv = crypto.randomBytes(16);
    const payload = `${userId}|${Date.now()}`;
    const cipher = crypto.createCipheriv(algorithm, key, iv);
    let encrypted = cipher.update(payload, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    const loginToken = `${iv.toString('hex')}:${encrypted}`;

    const orderReference = `ORD-${Date.now()}`;
    let physicalSubtotal = 0;
    let digitalSubtotal = 0;
    let totalPhysicalItems = 0;
    const physicalItems = [];
    const digitalItems = [];

    // ==========================================
    // 2. QUERY REAL DB PRODUCTS
    // ==========================================
    for (let item of cart) {
      const isDigital = (item.type === 'M' || item.type === 'L');
      if (isDigital) {
        const saleType = item.type === 'M' ? 2 : 1;
        const [saleProducts] = await connection.query(
          'SELECT id, display_name, price, listing_count, type FROM sale_products WHERE type = ? ORDER BY ABS(price - ?) ASC LIMIT 1',
          [saleType, item.price]
        );
        if (saleProducts.length > 0) {
          const product = saleProducts[0];
          digitalSubtotal += (parseFloat(product.price || 0) * item.qty);
          digitalItems.push({
            ...item,
            productId: product.id,
            dbName: product.display_name,
            actualPrice: parseFloat(product.price || 0),
            listingCount: product.listing_count || 0
          });
        }
      } else {
        const rawProductId = item.isCustomApparel
          ? (item.apparel?.productId ?? item.productId ?? item.id)
          : item.id;

        const productId = String(rawProductId ?? '').replace(/[^0-9]/g, '');

        if (!productId) {
          throw new Error(`Cart item "${item.id}" has no valid product id`);
        }
        const [productRows] = await connection.query('SELECT id, display_name, name, qty, dp, ndr, category_id FROM products WHERE id = ? FOR UPDATE', [productId]);

        if (productRows.length === 0) {
          throw new Error(`Product not found for cart item "${item.id}" (looked up id "${productId}")`);
        }

        const product = productRows[0];
        // Custom apparel (tee configurator) keeps its own price and bundle qty;
        // it is not repriced from the seat-cover dp/ndr columns.
        const isApparel = !!item.isCustomApparel;
        const actualPrice = isApparel
          ? parseFloat(item.price || 0)
          : parseFloat(product.dp > 0 ? product.dp : (product.ndr || 0));
        // embroidery is a STYLE-level setting (shared by display_name), not per variant row
        let embFee = 0;
        const embPlacements = (item.embroidery && item.embroidery.placements) || [];
        if (!isApparel && embPlacements.length) {
          const style = String(product.display_name || '').trim();
          const [[styleRow]] = await connection.query(
            `SELECT MAX(is_customizable) AS is_customizable, MAX(custom_base_fee) AS custom_base_fee
             FROM products
             WHERE TRIM(display_name) = ? AND COALESCE(product_type, '') <> 'apparel' AND is_deleted = 0`,
            [style]
          );
          if (!styleRow || Number(styleRow.is_customizable) !== 1) {
            throw new Error(`"${style}" does not support embroidery`);
          }
          const ids = [...new Set(embPlacements.map(p => parseInt(p.id, 10)).filter(Number.isFinite))];
          if (!ids.length) throw new Error('Invalid embroidery placement');
          const [areaRows] = await connection.query(
            `SELECT id, extra_fee FROM product_print_areas
             WHERE id IN (?) AND (style_name = ? OR (style_name IS NULL AND product_id = ?))
             ORDER BY sort_order, id`,
            [ids, style, product.id]
          );
          if (areaRows.length !== ids.length) throw new Error('Invalid embroidery placement');
          embFee = round2(
            (parseFloat(styleRow.custom_base_fee) || 25) +
            areaRows.slice(1).reduce((s, a) => s + (parseFloat(a.extra_fee) || 0), 0)
          );
        }
        const line = isApparel ? {} : await priceCoverLine(connection, product, item, actualPrice);
        const lineUnit = isApparel ? actualPrice : line.coverUnit + (embFee + line.installPerCover) * line.count;
        physicalSubtotal += lineUnit * item.qty;
        totalPhysicalItems += item.qty;
        physicalItems.push({
          ...item,
          productId: product.id,
          dbName: product.display_name || product.name,
          actualPrice: actualPrice,
          embFee,
          ...line, lineUnit,
          isCustomApparel: isApparel,
          stockAfter: isApparel ? null : product.qty - item.qty,
          categoryId: product.category_id || 0
        });
      }
    }

    if (physicalItems.length === 0 && digitalItems.length === 0) {
      throw new Error('No valid items found in cart.');
    }

    // Shipping Math
    let shipping = 0;
    if (totalPhysicalItems === 1) shipping = 60;
    else if (totalPhysicalItems === 2) shipping = 80;
    else if (totalPhysicalItems === 3) shipping = 120;
    else if (totalPhysicalItems === 4) shipping = 150;
    else if (totalPhysicalItems === 5) shipping = 180;
    else if (totalPhysicalItems === 6) shipping = 190;
    else if (totalPhysicalItems === 7) shipping = 200;
    else if (totalPhysicalItems >= 8) shipping = totalPhysicalItems * 29;

    if (physicalItems.some(i => i.member) && !digitalItems.some(i => i.type === 'M')) {
      const m = await membershipItem(connection);
      digitalItems.push(m);
      digitalSubtotal += m.actualPrice;
    }

    const promoRate = String(promoCode || '').toUpperCase() === 'SAVE10' ? 0.1 : 0;
    const serverTotal = physicalSubtotal * (1 - promoRate) * 1.08 + shipping + digitalSubtotal;
    if (Math.abs(serverTotal - Number(expectedTotal)) > 0.05) {
      throw new Error('Your cart total has changed. Please review your cart and try again.');
    }

    // ==========================================
    // 3. ACTIVATE MEMBERSHIPS & LISTINGS 
    // ==========================================
    for (let dItem of digitalItems) {
      const saleType = dItem.type === 'M' ? 2 : 1;
      const [saleOrderResult] = await connection.query(`
        INSERT INTO sale_order (user_id, type, firstname, lastname, email, cellnumber, total, payment_status, status, is_deleted, created_on, created_by)
        VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1, 0, NOW(), ?)
      `, [userId, saleType, customerData.firstName || '', customerData.lastName || '', customerData.email || '', customerData.phone || '', dItem.actualPrice, userId]);

      const saleOrderId = saleOrderResult.insertId;

      await connection.query(`
        INSERT INTO sale_order_product (order_id, product_id, name, display_name, listing_count, price, created_on) 
        VALUES (?, ?, ?, ?, ?, ?, NOW())
      `, [saleOrderId, dItem.productId, dItem.dbName, dItem.dbName, dItem.listingCount, dItem.actualPrice]);

      if (dItem.type === 'M') {
        const [subResult] = await connection.query(`
          INSERT INTO user_subscription_package (user_id, order_id, product_id, amount, base_total, start_date, end_date, status, is_deleted, created_on) 
          VALUES (?, ?, ?, ?, ?, NOW(), DATE_ADD(NOW(), INTERVAL 1 YEAR), 1, 0, NOW())
        `, [userId, saleOrderId, dItem.productId, dItem.actualPrice, dItem.actualPrice]);

        await connection.query(`
          INSERT INTO user_subscription_payments (subscription_id, amount, status, payment_status, is_deleted, created_on) 
          VALUES (?, ?, 1, 1, 0, NOW())
        `, [subResult.insertId, dItem.actualPrice]);
      } else if (dItem.type === 'L') {
        await connection.query(`
          INSERT INTO user_subscription_package (user_id, order_id, product_id, amount, base_total, start_date, status, is_deleted, created_on) 
          VALUES (?, ?, ?, ?, ?, NOW(), 1, 0, NOW())
        `, [userId, saleOrderId, dItem.productId, dItem.actualPrice, dItem.actualPrice]);
      }
    }

    const createdOrders = [];
    if (physicalItems.length > 0) {
      const groups = [
        physicalItems.filter(i => !i.isCustomApparel),   // seat covers
        physicalItems.filter(i => i.isCustomApparel),    // apparel
      ].filter(items => items.length > 0);

      let shippingLeft = shipping;
      for (let i = 0; i < groups.length; i++) {
        const items = groups[i];
        const qty = items.reduce((s, it) => s + it.qty, 0);
        const isLast = i === groups.length - 1;
        const share = isLast ? shippingLeft : round2(shipping * qty / totalPhysicalItems);
        shippingLeft = round2(shippingLeft - share);

        createdOrders.push(await createPhysicalOrder(connection, {
          userId, customerData, items, shipping: share, orderGroupRef: orderReference, promoRate
        }));
      }
    }

    await connection.commit();
    res.status(200).json({
      success: true,
      message: "Order processed successfully",
      orderId: orderReference,
      orderIds: createdOrders.map(o => o.orderId),
      autoLoginToken: loginToken
    });
  } catch (error) {
    await connection.rollback();
    console.error("Checkout Error:", error);
    res.status(400).json({ success: false, message: error.message });
  } finally {
    connection.release();
  }
};

// =========================================================================
// CHARGE INVOICE (CRM ADMIN ROUTE)
// =========================================================================
exports.chargeInvoice = async (req, res) => {
  const { invoiceId, invoiceNumber, userId: reqUserId, customerData, cart, subtotal, discountAmount, shippingCost, totalDue, amountPaid, paymentType } = req.body;
  const connection = await db.getConnection();

  try {
    await connection.beginTransaction();

    // ==========================================
    // 1. RESOLVE ACCOUNT (STRICT EMAIL MATCHING)
    // ==========================================
    let userId = null;

    if (customerData && customerData.email) {
      const [existingUsers] = await connection.query('SELECT id FROM global_limo_user WHERE email = ?', [customerData.email]);

      if (existingUsers.length > 0) {
        userId = existingUsers[0].id;
      } else {
        const generatedPassword = crypto.randomBytes(4).toString('hex');
        const hashedPassword = await bcrypt.hash(generatedPassword, 10);

        // FIXED: Added username (copies email) and set password_status = 1
        const [newUser] = await connection.query(
          `INSERT INTO global_limo_user 
          (firstname, lastname, email, username, cellnumber, address, password, group_id, lang_id, created_on, password_status, active, is_verified, acceptance) 
          VALUES (?, ?, ?, ?, ?, ?, ?, 4, 1, NOW(), 1, 1, 1, 1)`,
          [
            customerData.firstName || '',
            customerData.lastName || '',
            customerData.email,
            customerData.email, // Assign email to the username column
            customerData.phone || '',
            customerData.address || '',
            hashedPassword
          ]
        );
        userId = newUser.insertId;
      }
    }

    if (!userId) userId = reqUserId;
    if (!userId) throw new Error("Could not resolve or create user account for this invoice.");

    const physicalItems = [];
    const digitalItems = [];

    for (let item of cart) {
      const isDigital = (item.type === 'M' || item.type === 'L');
      if (isDigital) {
        const saleType = item.type === 'M' ? 2 : 1;
        const [saleProducts] = await connection.query(
          'SELECT id, display_name, price, listing_count, type FROM sale_products WHERE type = ? ORDER BY ABS(price - ?) ASC LIMIT 1',
          [saleType, item.price]
        );
        if (saleProducts.length > 0) {
          const product = saleProducts[0];
          digitalItems.push({
            ...item,
            productId: product.id,
            dbName: product.display_name,
            actualPrice: parseFloat(product.price || 0),
            listingCount: product.listing_count || 0
          });
        }
      } else {
        const productId = item.id.toString().replace(/[^0-9]/g, '');
        const [productRows] = await connection.query('SELECT id, display_name, name, qty, dp, ndr, category_id, is_customizable, custom_base_fee FROM products WHERE id = ? FOR UPDATE', [productId]); if (productRows.length > 0) {
          const product = productRows[0];
          physicalItems.push({
            ...item,
            productId: product.id,
            dbName: product.display_name || product.name,
            actualPrice: parseFloat(product.dp > 0 ? product.dp : (product.ndr || 0)),
            stockAfter: product.qty - (item.quantity || item.qty || 1),
            categoryId: product.category_id || 0
          });
        }
      }
    }

    for (let dItem of digitalItems) {
      const saleType = dItem.type === 'M' ? 2 : 1;
      const [saleOrderResult] = await connection.query(`
        INSERT INTO sale_order (user_id, type, firstname, lastname, email, cellnumber, total, payment_status, status, is_deleted, created_on, created_by)
        VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1, 0, NOW(), ?)
      `, [userId, saleType, customerData.firstName || '', customerData.lastName || '', customerData.email || '', customerData.phone || '', dItem.actualPrice, userId]);

      const saleOrderId = saleOrderResult.insertId;

      await connection.query(`
        INSERT INTO sale_order_product (order_id, product_id, name, display_name, listing_count, price, created_on) 
        VALUES (?, ?, ?, ?, ?, ?, NOW())
      `, [saleOrderId, dItem.productId, dItem.dbName, dItem.dbName, dItem.listingCount, dItem.actualPrice]);

      if (dItem.type === 'M') {
        const [subResult] = await connection.query(`
          INSERT INTO user_subscription_package (user_id, order_id, product_id, amount, base_total, start_date, end_date, status, is_deleted, created_on) 
          VALUES (?, ?, ?, ?, ?, NOW(), DATE_ADD(NOW(), INTERVAL 1 YEAR), 1, 0, NOW())
        `, [userId, saleOrderId, dItem.productId, dItem.actualPrice, dItem.actualPrice]);

        await connection.query(`
          INSERT INTO user_subscription_payments (subscription_id, amount, status, payment_status, is_deleted, created_on) 
          VALUES (?, ?, 1, 1, 0, NOW())
        `, [subResult.insertId, dItem.actualPrice]);
      } else if (dItem.type === 'L') {
        await connection.query(`
          INSERT INTO user_subscription_package (user_id, order_id, product_id, amount, base_total, start_date, status, is_deleted, created_on) 
          VALUES (?, ?, ?, ?, ?, NOW(), 1, 0, NOW())
        `, [userId, saleOrderId, dItem.productId, dItem.actualPrice, dItem.actualPrice]);
      }
    }

    if (physicalItems.length > 0) {
      const busDetail = physicalItems.map(item => {
        const v = getSeatVariant(item);
        return `${item.dbName} x${item.quantity || item.qty} (Leather: ${v.color || 'Standard'}, Stitch: ${v.stitching || 'Standard'}, Pattern: ${v.pattern || 'Standard'})`;
      }).join(' | '); const payStatus = paymentType === 'deposit' ? 2 : 1;

      const [orderResult] = await connection.query(
        `INSERT INTO orders 
        (user_id, type, business_name, firstname, lastname, email, phone_code, cellnumber, alt_phone,
         bus_detail, bus_detail_2, broker, city_id, state_id, country_id, city, state, country, 
         address, zipcode, order_city, order_state, order_country, order_zipcode, order_address, 
         total_price, order_amount, payment_status, paid_amount, order_from, website_id, orders_status, status, is_deleted, created_on, created_by, modified_on) 
        VALUES (?, 1, '', ?, ?, ?, 0, ?, 0, ?, ?, '', 0, 0, 0, ?, ?, '', ?, ?, ?, ?, '', ?, ?, ?, ?, ?, ?, 'crm', 1, 1, 1, 0, NOW(), ?, NOW())`,
        [
          userId, customerData.firstName || '', customerData.lastName || '', customerData.email, customerData.phone || '',
          busDetail, busDetail, customerData.city || '', customerData.state || '', customerData.address || '', customerData.zip || '',
          customerData.city || '', customerData.state || '', customerData.zip || '', customerData.address || '',
          totalDue.toString(), totalDue, payStatus, amountPaid, userId
        ]
      );

      const physicalOrderId = orderResult.insertId;

      for (let item of physicalItems) {
        const qty = item.quantity || item.qty || 1;
        const totalValue = item.actualPrice * qty;
        const v = getSeatVariant(item);
        const variantDesc = `${v.color || 'Standard'} - ${v.pattern || 'Standard'}`;
        const lColor = mapVariantCode(v.color, 'color');
        const sColor = mapVariantCode(v.stitching, 'color');
        const patternCode = mapVariantCode(v.pattern, 'pattern');
        await connection.query(
          `INSERT INTO order_items 
          (order_id, category, product, leather_color, stitch_color, pattern, description, ndr, discount, disc_price, qty, total_price, created_at) 
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, NOW())`,
          [
            physicalOrderId,
            item.categoryId,
            item.productId,
            lColor,
            sColor,
            patternCode,
            variantDesc,
            Math.round(item.actualPrice),
            Math.round(item.actualPrice),
            qty,
            Math.round(totalValue)
          ]
        );

        await connection.query(`UPDATE products SET qty = ?, modified_on = NOW() WHERE id = ?`, [item.stockAfter, item.productId]);
      }
    }

    await connection.commit();
    res.status(200).json({ success: true, message: "Invoice successfully charged and distributed." });

  } catch (error) {
    await connection.rollback();
    console.error("Invoice Charge Error:", error);
    res.status(500).json({ success: false, message: error.message });
  } finally {
    connection.release();
  }
};