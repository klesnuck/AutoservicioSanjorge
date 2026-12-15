const express = require('express');
const router = express.Router();
const { getCompras, createCompra, getBajoStock, pagarCompra } = require('../controllers/compraController');

router.get('/', getCompras);
router.post('/', createCompra);
router.put('/:id/pagar', pagarCompra);
router.get('/bajo-stock', getBajoStock);

module.exports = router;
