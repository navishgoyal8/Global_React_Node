const router = require('express').Router();
const c = require('../controllers/vendorContractController');

router.post('/', c.saveAndSend);
router.get('/', c.listByInvoice);
router.delete('/:id', c.remove);

router.get('/public/:token', c.getByToken);
router.post('/public/:token/sign', c.sign);

module.exports = router;
// app.use('/api/vendor-contracts', require('./routes/vendorContractRoutes'));