const db = require('../config/db');

// GET /contract-terms
exports.list = async (req, res) => {
  try {
    const [rows] = await db.query('SELECT id, name, body FROM wrap_contract_terms WHERE is_deleted = 0 ORDER BY id DESC');
    res.json({ success: true, data: rows });
  } catch (err) {
    console.error('list terms error:', err);
    res.status(500).json({ success: false, message: 'Could not load terms.' });
  }
};

// POST /contract-terms { name, body }
exports.create = async (req, res) => {
  try {
    const name = String(req.body?.name || '').trim();
    const body = String(req.body?.body || '').trim();
    if (!name || !body) return res.status(400).json({ success: false, message: 'Name and terms text are required.' });
    if (name.length > 150) return res.status(400).json({ success: false, message: 'Name is too long (150 characters max).' });
    if (Buffer.byteLength(body, 'utf8') > 65535) return res.status(400).json({ success: false, message: 'Terms text is too long.' });

    const [ins] = await db.query(
      'INSERT INTO wrap_contract_terms (name, body, created_by) VALUES (?, ?, ?)',
      [name, body, req.user?.id || null]);
    res.json({ success: true, data: { id: ins.insertId, name, body } });
  } catch (err) {
    console.error('create terms error:', err);
    res.status(500).json({ success: false, message: 'Could not save terms.' });
  }
};