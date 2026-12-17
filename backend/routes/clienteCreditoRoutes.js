const express = require('express');
const router = express.Router();
const {
  getClientesCredito,
  getTicketsPendientes,
  getHistorialPagos,
  createClienteCredito,
  updateClienteCredito,
  deleteClienteCredito,
  registrarAbono,
} = require('../controllers/clienteCreditoController');

router.get('/', getClientesCredito);
router.post('/', createClienteCredito);
router.put('/:id', updateClienteCredito);
router.delete('/:id', deleteClienteCredito);
router.get('/:id/tickets', getTicketsPendientes);
router.get('/:id/historial', getHistorialPagos);
router.post('/:id/abonos', registrarAbono);

module.exports = router;
