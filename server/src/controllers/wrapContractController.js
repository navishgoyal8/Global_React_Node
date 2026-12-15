const crypto = require('crypto');
const db = require('../config/db');
const twilio = require('twilio');
const client = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
const MY_TWILIO_NUMBER = '+13239907701';
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';
const bcrypt = require('bcrypt');

const makeLoginToken = (userId) => {
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv('aes-256-cbc', Buffer.from(process.env.LOGIN_TOKEN_SECRET), iv);
  const enc = cipher.update(`${userId}|${Date.now()}`, 'utf8', 'hex') + cipher.final('hex');
  return `${iv.toString('hex')}:${enc}`;
};

const isEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);

const findUser = async (email) => {
  const [[u]] = await db.query(
    'SELECT id, group_id, active FROM global_limo_user WHERE email = ? AND is_deleted = 0 LIMIT 1', [email]);
  return u || null;
};

const loginUrl = (userId) => `${process.env.PHP_SITE_URL}/orders/all?token=${makeLoginToken(userId)}`;

const createCustomer = async ({ name, email, phone, address, password }) => {
  const [first, ...last] = String(name || '').trim().split(/\s+/);
  const hash = await bcrypt.hash(password, 10);
  const [u] = await db.query(
    `INSERT INTO global_limo_user
     (firstname, lastname, email, username, cellnumber, address, password, group_id, lang_id,
      created_on, password_status, password_change_popup, active, is_verified, acceptance)
     VALUES (?,?,?,?,?,?,?,4,1,NOW(),1,0,1,1,1)`,
    [first || '', last.join(' '), email, email, phone || '', String(address || '').slice(0, 255), hash]);
  return u.insertId;
};

const sendSms = async (to, body) => client.messages.create({ body, from: MY_TWILIO_NUMBER, to });
const sendEmail = async (to, subject, body) => { console.log('[wrap] EMAIL ->', to, subject); };

const getIp = (req) => (req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').toString().split(',')[0].trim() || null;
const getUserId = (req) => req.user?.id || req.body?.agentId || null;
const parseJson = (v) => { if (v && typeof v === 'object') return v; try { return JSON.parse(v || '{}'); } catch { return {}; } };
const stampOf = (d) => { const dt = new Date(d); return `${String(dt.getMonth() + 1).padStart(2, '0')}/${String(dt.getDate()).padStart(2, '0')}`; };
const signLink = (t) => `${FRONTEND_URL}/sales/crm/wrap-contract/${t}`;
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const ACTIVE = 'is_deleted = 0 AND status = 1';

// Totals are always recomputed on the server, never trusted from the client.
// Tax applies to the wrap cost only; installation is not taxed.
const computeTotals = (c) => {
  const buses = (c.buses || []).map((b) => {
    const qty = Math.max(1, parseInt(b.qty, 10) || 1);
    const sqft = Number(b.sqftPerBus) || 0;
    const wrapCost = r2(b.wrapCost);
    const installCost = r2(b.installCost);
    return { ...b, qty, sqftPerBus: sqft, totalSqft: sqft * qty, wrapCost, installCost, total: r2(wrapCost + installCost) };
  });
  const wrapMaterials = r2(buses.reduce((s, b) => s + b.wrapCost, 0));
  const installation = r2(buses.reduce((s, b) => s + b.installCost, 0));
  const taxRate = Number(c.taxRate) || 0;
  const tax = r2(wrapMaterials * taxRate / 100);
  return { buses, wrapMaterials, installation, taxRate, tax, contractTotal: r2(wrapMaterials + tax + installation) };
};

const toClient = (r) => ({
  id: r.id,
  status: r.contract_status,
  stamp: stampOf(r.created_on),
  signedAt: r.signed_at,
  paymentMethod: r.payment_method,
  link: signLink(r.sign_token),
  form: parseJson(r.contract_json),
});

// POST /wrap-contracts
exports.saveAndSend = async (req, res) => {
  try {
    const { invoiceId, contractId, form, customer, sendMethod, draft } = req.body || {};
    const isDraft = draft === true;
    const method = isDraft ? 'manual'
      : ['sms', 'email', 'both', 'manual'].includes(sendMethod) ? sendMethod : 'both';
    const newStatus = isDraft ? 'draft' : 'sent';
    const sentAt = isDraft ? null : new Date();
    const wantSms = method === 'sms' || method === 'both';
    const wantEmail = method === 'email' || method === 'both';
    if (!invoiceId || !form || !Array.isArray(form.buses) || !form.buses.length) {
      return res.status(400).json({ success: false, message: 'invoiceId and at least one bus are required.' });
    }

    

    const [inv] = await db.query('SELECT id FROM crm_invoices WHERE id = ?', [invoiceId]);
    if (!inv.length) return res.status(404).json({ success: false, message: 'Invoice not found.' });

    const name = (customer?.name || '').trim() || null;
    const email = (customer?.email || '').trim() || null;
    const phone = (customer?.phone || '').trim() || null;

    if (!isDraft && !email) return res.status(400).json({ success: false, message: 'Customer email is required.' });

    if (wantSms && !phone) return res.status(400).json({ success: false, message: 'No phone number for this customer.' });
    if (wantEmail && !email) return res.status(400).json({ success: false, message: 'No email for this customer.' });

    const ip = getIp(req); const userId = getUserId(req);
    const json = JSON.stringify(form);
    let id;
    if (contractId) {
      const [rows] = await db.query(`SELECT contract_status FROM vehicle_wrap_contracts WHERE id = ? AND crm_invoice_id = ? AND ${ACTIVE}`, [contractId, invoiceId]);
      if (!rows.length) return res.status(404).json({ success: false, message: 'Contract not found.' });
      if (rows[0].contract_status === 'signed') return res.status(409).json({ success: false, message: 'Already signed; it can no longer be edited.' });
      if (isDraft && rows[0].contract_status !== 'draft') return res.status(409).json({ success: false, message: 'Already sent; use Generate & Send to update it.' });
      await db.query(
        `UPDATE vehicle_wrap_contracts SET contract_json=?, customer_name=?, customer_email=?, customer_phone=?,
         contract_status=?, sent_at=?, viewed_at=NULL, modified_by=?, ip_address=? WHERE id=?`,
        [json, name, email, phone, newStatus, sentAt, userId, ip, contractId]);
      id = contractId;
    } else {
      const token = crypto.randomBytes(32).toString('hex');
      const [ins] = await db.query(
        `INSERT INTO vehicle_wrap_contracts (crm_invoice_id, customer_name, customer_email, customer_phone, contract_json,
         contract_status, sign_token, sent_at, modified_by, ip_address) VALUES (?,?,?,?,?,?,?,?,?,?)`,
        [invoiceId, name, email, phone, json, newStatus, token, sentAt, userId, ip]);
      id = ins.insertId;
    }
    const [fresh] = await db.query('SELECT * FROM vehicle_wrap_contracts WHERE id = ?', [id]);
    const c = fresh[0];

    const text = `Hi${name ? ' ' + name.split(' ')[0] : ''}, please review and sign your vehicle wrap contract: ${signLink(c.sign_token)}`;
    const delivery = { sms: null, email: null };
    if (wantSms) { try { await sendSms(phone, text); delivery.sms = true; } catch (e) { delivery.sms = false; console.error('[wrap] SMS failed', e); } }
    if (wantEmail) { try { await sendEmail(email, 'Vehicle wrap contract', text); delivery.email = true; } catch (e) { delivery.email = false; console.error('[wrap] email failed', e); } }

    if (method !== 'manual' && delivery.sms !== true && delivery.email !== true) {
      return res.status(502).json({ success: false, message: 'Saved, but the link could not be delivered. Use "Copy link" or try again.' });
    }
    res.json({ success: true, contract: toClient(c), delivery });
  } catch (err) {
    console.error('saveAndSend wrap error:', err);
    res.status(500).json({ success: false, message: 'Server error while saving the wrap contract.' });
  }
};

// GET /wrap-contracts?invoiceId=123
exports.listByInvoice = async (req, res) => {
  try {
    const invoiceId = parseInt(req.query.invoiceId, 10);
    if (!invoiceId) return res.status(400).json({ success: false, message: 'invoiceId is required.' });
    const [rows] = await db.query(`SELECT * FROM vehicle_wrap_contracts WHERE crm_invoice_id = ? AND ${ACTIVE} ORDER BY id ASC`, [invoiceId]);
    res.json({ success: true, contracts: rows.map(toClient) });
  } catch (err) { console.error(err); res.status(500).json({ success: false, message: 'Server error.' }); }
};

// DELETE /wrap-contracts/:id
exports.remove = async (req, res) => {
  try {
    const [rows] = await db.query('SELECT contract_status FROM vehicle_wrap_contracts WHERE id = ? AND is_deleted = 0', [req.params.id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Not found.' });
    if (rows[0].contract_status === 'signed') return res.status(409).json({ success: false, message: 'A signed contract cannot be removed.' });
    await db.query('UPDATE vehicle_wrap_contracts SET is_deleted = 1, modified_by = ?, ip_address = ? WHERE id = ?', [getUserId(req), getIp(req), req.params.id]);
    res.json({ success: true });
  } catch (err) { console.error(err); res.status(500).json({ success: false, message: 'Server error.' }); }
};

// ── PUBLIC (customer) ───────────────────────────────────────────────────────
// GET /wrap-contracts/public/:token
exports.getByToken = async (req, res) => {
  try {
    const [rows] = await db.query(`SELECT * FROM vehicle_wrap_contracts WHERE sign_token = ? AND ${ACTIVE}`, [req.params.token]);
    const c = rows[0];
    if (!c || c.contract_status === 'draft') return res.status(404).json({ success: false, message: 'Contract not found or no longer valid.' });
    if (c.contract_status === 'sent') {
      await db.query(`UPDATE vehicle_wrap_contracts SET contract_status='viewed', viewed_at=NOW() WHERE id=? AND contract_status='sent'`, [c.id]);
      c.contract_status = 'viewed';
    }
    const form = parseJson(c.contract_json);
    res.json({
      success: true,
      contract: {
        id: c.id,
        status: c.contract_status,
        customerName: c.customer_name,
        attention: form.attention || '',
        warranty: form.warranty || '',
        termsUrl: form.termsUrl || '',
        termsText: form.termsText || '',
        billingAddress: form.billingAddress || '',
        signerName: form.signerName || '',
        signerTitle: form.signerTitle || '',
        installLocation: form.installLocation || '',
        installDate: form.installDate || '',
        specialInstructions: form.specialInstructions || '',
        vehicles: (form.buses || []).map(b => ({
          label: b.label,
          brand: b.brand,
          sides: b.sides || [],
          vehicleDesc: b.vehicleDesc,
          plateOrVin: b.plateOrVin,
        })),
        contractDate: form.contractDate || c.sent_at,
        totals: computeTotals(form),
        signedAt: c.signed_at,
        signedName: c.signed_name,
        signature: c.signature_image,
        paymentMethod: c.payment_method,
        needsInstall: (form.buses || []).some((b) => b.service !== 'print'),
      },
    });
  } catch (err) { console.error(err); res.status(500).json({ success: false, message: 'Server error.' }); }
};

// POST /wrap-contracts/public/:token/sign
exports.sign = async (req, res) => {
  try {
    const { signedName, signature, signedDate, paymentMethod, agree, addresses, account } = req.body || {};

    if (!agree || !String(signedName || '').trim() || !signature)
      return res.status(400).json({ success: false, message: 'Please accept the contract and sign.' });
    if (!['card', 'zelle', 'check'].includes(paymentMethod))
      return res.status(400).json({ success: false, message: 'Please choose a payment method.' });

    // account
    const mode = account?.mode === 'existing' ? 'existing' : 'new';
    const acctEmail = String(account?.email || '').trim().toLowerCase();
    const password = String(account?.password || '');
    if (!isEmail(acctEmail))
      return res.status(400).json({ success: false, message: 'Please enter a valid email.' });
    if (mode === 'new' && password.length < 8)
      return res.status(400).json({ success: false, message: 'Password must be at least 8 characters.' });

    // contract
    const [rows] = await db.query(`SELECT * FROM vehicle_wrap_contracts WHERE sign_token=? AND ${ACTIVE}`, [req.params.token]);
    const c = rows[0];
    if (!c || c.contract_status === 'draft') return res.status(404).json({ success: false, message: 'Contract not found.' });
    if (!['sent', 'viewed'].includes(c.contract_status))
      return res.status(409).json({ success: false, message: 'This contract is already signed or no longer valid.' });

    const form = parseJson(c.contract_json);
    const needsInstall = (form.buses || []).some((b) => b.service !== 'print');

    // addresses (install only required when the contract has installation)
    const clean = {};
    for (const k of needsInstall ? ['billing', 'install', 'shipping'] : ['billing', 'shipping']) {
      const a = addresses?.[k] || {};
      if (['line1', 'city', 'state', 'zip'].some((f) => !String(a[f] || '').trim()))
        return res.status(400).json({ success: false, message: `Please complete the ${k} address.` });
      clean[k] = Object.fromEntries(['line1', 'line2', 'city', 'state', 'zip'].map((f) => [f, String(a[f] || '').trim().slice(0, 200)]));
    }

    // check the account BEFORE signing so the customer can fix it and retry
    const user = await findUser(acctEmail);
    if (mode === 'existing' && !user)
      return res.status(404).json({ success: false, code: 'NO_ACCOUNT', message: 'No account found with this email. Please use the "New user" tab.' });
    if (mode === 'new' && user)
      return res.status(409).json({ success: false, code: 'ACCOUNT_EXISTS', message: 'An account with this email already exists. Please use the "Existing user" tab.' });

    // sign
    const ip = getIp(req);
    const ua = String(req.headers['user-agent'] || '').slice(0, 255);
    const json = JSON.stringify({ ...form, customerAddresses: clean, accountEmail: acctEmail });
    const [r] = await db.query(
      `UPDATE vehicle_wrap_contracts SET contract_status='signed', contract_json=?, signed_at=NOW(), signed_name=?, signature_image=?,
         signed_date=?, payment_method=?, signed_ip=?, signed_user_agent=?, ip_address=?
       WHERE sign_token=? AND contract_status IN ('sent','viewed') AND ${ACTIVE}`,
      [json, String(signedName).trim(), signature, signedDate || null, paymentMethod, ip, ua, ip, req.params.token]);
    if (!r.affectedRows)
      return res.status(409).json({ success: false, message: 'This contract is already signed or no longer valid.' });

    // log the customer in
    let redirectUrl = null;
    let notice = null;
    try {
      if (mode === 'new') {
        const b = clean.billing;
        const address = [b.line1, b.line2, b.city, `${b.state} ${b.zip}`].filter(Boolean).join(', ');
        const userId = await createCustomer({
          name: String(signedName).trim(), email: acctEmail, phone: c.customer_phone, address, password,
        });
        redirectUrl = loginUrl(userId);
      } else if (
        user.group_id === 4 && user.active === 1 &&
        acctEmail === String(c.customer_email || '').trim().toLowerCase()
      ) {
        redirectUrl = loginUrl(user.id);
      } else {
        notice = 'Contract signed. Please log in to your account to see your orders.';
      }
    } catch (e) {
      console.error('[wrap] account/login step failed', e);
      notice = 'Contract signed, but we could not log you in automatically. Please log in to see your orders.';
    }

    res.json({ success: true, redirectUrl, notice });
  } catch (err) { console.error(err); res.status(500).json({ success: false, message: 'Server error.' }); }
};