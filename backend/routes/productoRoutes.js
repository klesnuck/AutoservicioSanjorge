const express = require('express');
const router = express.Router();
const {
  getProductos,
  getCategoriasProducto,
  createProducto,
  updateProducto,
  deleteProducto,
  quitarEquivalencia,
} = require('../controllers/productoController');

router.get('/', getProductos);
router.get('/categorias', getCategoriasProducto);
router.post('/', createProducto);
router.put('/:id', updateProducto);
router.delete('/:id/equivalencia', quitarEquivalencia);
router.delete('/:id', deleteProducto);

module.exports = router;
