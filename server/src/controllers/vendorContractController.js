const crypto = require('crypto');
const db = require('../config/db');
const twilio = require('twilio');
const client = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
const MY_TWILIO_NUMBER = '+13239907701';
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';

const sendSms = async (to, body) => client.messages.create({ body, from: MY_TWILIO_NUMBER, to });
const sendEmail = async (to, subject, body) => { console.log('[vendor] EMAIL ->', to, subject); };

const getIp = (req) => (req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').toString().split(',')[0].trim() || null;
const getUserId = (req) => req.user?.id || req.body?.agentId || null;
const parseJson = (v) => { if (v && typeof v === 'object') return v; try { return JSON.parse(v || '{}'); } catch { return {}; } };
const stampOf = (d) => { const dt = new Date(d); return `${String(dt.getMonth() + 1).padStart(2, '0')}/${String(dt.getDate()).padStart(2, '0')}`; };
const signLink = (t) => `${FRONTEND_URL}/sales/crm/vendor-contract/${t}`;
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const ACTIVE = 'is_deleted = 0 AND status = 1';

// Vendor price per line: explicit vendorCost wins, otherwise vendorRate ($/sq ft) x total sq ft.
// Always recomputed on the server.
const computeTotals = (form) => {
  const buses = (form.buses || []).map((b, i) => {
    const qty = Math.max(1, parseInt(b.qty, 10) || 1);
    const sqftPerBus = Number(b.sqftPerBus) || 0;
    const totalSqft = sqftPerBus * qty;
    const hasCost = b.vendorCost !== '' && b.vendorCost != null && Number(b.vendorCost) > 0;
    const vendorCost = hasCost ? r2(b.vendorCost) : r2((Number(b.vendorRate) || 0) * totalSqft);
    return { label: `Bus ${i + 1}`, qty, sqftPerBus, totalSqft, vendorCost, graphicsUrl: b.graphicsUrl || '', imageUrl: b.imageUrl || '' };
  });
  return {
    buses,
    totalArea: buses.reduce((s, b) => s + b.totalSqft, 0),
    contractTotal: r2(buses.reduce((s, b) => s + b.vendorCost, 0)),
  };
};

// Agent-side shape (includes vendor details, never the customer).
const toClient = (r) => ({
  id: r.id,
  status: r.contract_status,
  stamp: stampOf(r.created_on),
  signedAt: r.signed_at,
  link: signLink(r.sign_token),
  vendor: { company: r.vendor_company, contact: r.vendor_contact, email: r.vendor_email, phone: r.vendor_phone },
  globalSignerName: r.global_signer_name,
  form: parseJson(r.contract_json),
  totals: computeTotals(parseJson(r.contract_json)),
});

// POST /vendor-contracts
exports.saveAndSend = async (req, res) => {
  try {
    const { invoiceId, contractId, form, vendor, globalSigner, sendMethod } = req.body || {};
    const method = ['sms', 'email', 'both', 'manual'].includes(sendMethod) ? sendMethod : 'both';
    const wantSms = method === 'sms' || method === 'both';
    const wantEmail = method === 'email' || method === 'both';

    if (!invoiceId || !form || !Array.isArray(form.buses) || !form.buses.length) {
      return res.status(400).json({ success: false, message: 'invoiceId and at least one bus are required.' });
    }
    const company = (vendor?.company || '').trim();
    const contact = (vendor?.contact || '').trim() || null;
    const email = (vendor?.email || '').trim() || null;
    const phone = (vendor?.phone || '').trim() || null;
    if (!company) return res.status(400).json({ success: false, message: 'Vendor company is required.' });
    if (wantSms && !phone) return res.status(400).json({ success: false, message: 'No phone number for this vendor.' });
    if (wantEmail && !email) return res.status(400).json({ success: false, message: 'No email for this vendor.' });

    const gName = (globalSigner?.name || '').trim();
    if (!gName) return res.status(400).json({ success: false, message: 'Global Customs signer name is required.' });
    const gSig = globalSigner?.signatureData || null; // optional drawn image; page falls back to typed name

    const totals = computeTotals(form);
    if (!(totals.contractTotal > 0)) return res.status(400).json({ success: false, message: 'Enter the vendor cost for at least one bus.' });

    const [inv] = await db.query('SELECT id FROM crm_invoices WHERE id = ?', [invoiceId]);
    if (!inv.length) return res.status(404).json({ success: false, message: 'Invoice not found.' });

    const ip = getIp(req); const userId = getUserId(req);
    const json = JSON.stringify({ contractDate: form.contractDate || new Date().toISOString().slice(0, 10), buses: form.buses });

    let id;
    if (contractId) {
      const [rows] = await db.query(`SELECT contract_status FROM vendor_wrap_contracts WHERE id = ? AND crm_invoice_id = ? AND ${ACTIVE}`, [contractId, invoiceId]);
      if (!rows.length) return res.status(404).json({ success: false, message: 'Contract not found.' });
      if (rows[0].contract_status === 'signed') return res.status(409).json({ success: false, message: 'Already signed; it can no longer be edited.' });
      await db.query(
        `UPDATE vendor_wrap_contracts SET vendor_company=?, vendor_contact=?, vendor_email=?, vendor_phone=?, contract_json=?,
           global_signer_name=?, global_signer_signature=?, global_signed_at=NOW(),
           contract_status='sent', sent_at=NOW(), viewed_at=NULL, modified_by=?, ip_address=? WHERE id=?`,
        [company, contact, email, phone, json, gName, gSig, userId, ip, contractId]);
      id = contractId;
    } else {
      const token = crypto.randomBytes(32).toString('hex');
      const [ins] = await db.query(
        `INSERT INTO vendor_wrap_contracts (crm_invoice_id, vendor_company, vendor_contact, vendor_email, vendor_phone, contract_json,
           contract_status, sign_token, global_signer_name, global_signer_signature, global_signed_at, sent_at, modified_by, ip_address)
         VALUES (?,?,?,?,?,?,'sent',?,?,?,NOW(),NOW(),?,?)`,
        [invoiceId, company, contact, email, phone, json, token, gName, gSig, userId, ip]);
      id = ins.insertId;
    }

    const [fresh] = await db.query('SELECT * FROM vendor_wrap_contracts WHERE id = ?', [id]);
    const c = fresh[0];

    // The message must never mention the customer.
    const text = `Hi${contact ? ' ' + contact.split(' ')[0] : ''}, Global Customs sent you a Vendor Installation Agreement to review and sign: ${signLink(c.sign_token)}`;
    const delivery = { sms: null, email: null };
    if (wantSms) { try { await sendSms(phone, text); delivery.sms = true; } catch (e) { delivery.sms = false; console.error('[vendor] SMS failed', e); } }
    if (wantEmail) { try { await sendEmail(email, 'Vendor Installation Agreement', text); delivery.email = true; } catch (e) { delivery.email = false; console.error('[vendor] email failed', e); } }

    if (method !== 'manual' && delivery.sms !== true && delivery.email !== true) {
      return res.status(502).json({ success: false, message: 'Saved, but the link could not be delivered. Use "Copy link" or try again.' });
    }
    res.json({ success: true, contract: toClient(c), delivery });
  } catch (err) {
    console.error('saveAndSend vendor error:', err);
    res.status(500).json({ success: false, message: 'Server error while saving the vendor contract.' });
  }
};

// GET /vendor-contracts?invoiceId=123
exports.listByInvoice = async (req, res) => {
  try {
    const invoiceId = parseInt(req.query.invoiceId, 10);
    if (!invoiceId) return res.status(400).json({ success: false, message: 'invoiceId is required.' });
    const [rows] = await db.query(`SELECT * FROM vendor_wrap_contracts WHERE crm_invoice_id = ? AND ${ACTIVE} ORDER BY id ASC`, [invoiceId]);
    res.json({ success: true, contracts: rows.map(toClient) });
  } catch (err) { console.error(err); res.status(500).json({ success: false, message: 'Server error.' }); }
};

// DELETE /vendor-contracts/:id
exports.remove = async (req, res) => {
  try {
    const [rows] = await db.query('SELECT contract_status FROM vendor_wrap_contracts WHERE id = ? AND is_deleted = 0', [req.params.id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Not found.' });
    if (rows[0].contract_status === 'signed') return res.status(409).json({ success: false, message: 'A signed contract cannot be removed.' });
    await db.query('UPDATE vendor_wrap_contracts SET is_deleted = 1, modified_by = ?, ip_address = ? WHERE id = ?', [getUserId(req), getIp(req), req.params.id]);
    res.json({ success: true });
  } catch (err) { console.error(err); res.status(500).json({ success: false, message: 'Server error.' }); }
};

// ── PUBLIC (vendor) ─────────────────────────────────────────────────────────
// GET /vendor-contracts/public/:token
// Vendor-safe: NO customer name/email/phone/company, NO customer prices, NO invoice id.
exports.getByToken = async (req, res) => {
  try {
    const [rows] = await db.query(`SELECT * FROM vendor_wrap_contracts WHERE sign_token = ? AND ${ACTIVE}`, [req.params.token]);
    const c = rows[0];
    if (!c) return res.status(404).json({ success: false, message: 'Contract not found or no longer valid.' });
    if (c.contract_status === 'sent') {
      await db.query(`UPDATE vendor_wrap_contracts SET contract_status='viewed', viewed_at=NOW() WHERE id=? AND contract_status='sent'`, [c.id]);
      c.contract_status = 'viewed';
    }
    const form = parseJson(c.contract_json);
    const t = computeTotals(form);
    res.json({
      success: true,
      contract: {
        status: c.contract_status,
        contractDate: form.contractDate || c.sent_at,
        party: 'Global Customs',
        vendor: { company: c.vendor_company, contact: c.vendor_contact },
        buses: t.buses.map(({ label, qty, sqftPerBus, graphicsUrl, imageUrl }) => ({ label, qty, sqftPerBus, graphicsUrl, imageUrl })),
        totalArea: t.totalArea,
        contractTotal: t.contractTotal,
        globalSigner: { name: c.global_signer_name, signatureData: c.global_signer_signature, date: c.global_signed_at },
        vendorSigned: c.contract_status === 'signed'
          ? { name: c.signed_name, signatureData: c.signature_image, date: c.signed_at }
          : undefined,
      },
    });
  } catch (err) { console.error(err); res.status(500).json({ success: false, message: 'Server error.' }); }
};

// POST /vendor-contracts/public/:token/sign { name, signatureData }
exports.sign = async (req, res) => {
  try {
    const { name, signatureData } = req.body || {};
    if (!String(name || '').trim() || !signatureData) {
      return res.status(400).json({ success: false, message: 'Please enter your name and sign.' });
    }
    if (!String(signatureData).startsWith('data:image/png;base64,') || signatureData.length > 1_500_000) {
      return res.status(400).json({ success: false, message: 'Invalid signature.' });
    }
    const ip = getIp(req);
    const ua = String(req.headers['user-agent'] || '').slice(0, 255);
    const [r] = await db.query(
      `UPDATE vendor_wrap_contracts SET contract_status='signed', signed_at=NOW(), signed_name=?, signature_image=?,
         signed_ip=?, signed_user_agent=?, ip_address=?
       WHERE sign_token=? AND contract_status IN ('sent','viewed') AND ${ACTIVE}`,
      [String(name).trim(), signatureData, ip, ua, ip, req.params.token]);
    if (!r.affectedRows) return res.status(409).json({ success: false, message: 'This contract is already signed or no longer valid.' });
    res.json({ success: true });
  } catch (err) { console.error(err); res.status(500).json({ success: false, message: 'Server error.' }); }
};