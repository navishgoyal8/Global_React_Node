const router = require('express').Router();
const c = require('../controllers/wrapContractController');

// Agent (CRM) routes
router.post('/', c.saveAndSend);
router.get('/', c.listByInvoice);
router.delete('/:id', c.remove);

// Public customer routes (the token is the credential)
router.get('/public/:token', c.getByToken);
router.post('/public/:token/sign', c.sign);

module.exports = router;
// app.use('/api/wrap-contracts', require('./routes/wrapContractRoutes'));  // same prefix style as consignments