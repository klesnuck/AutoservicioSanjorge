/**
 * Genera e imprime (Guardar como PDF) el Formato Oficial de Cotización
 * de Auto Servicio San Jorge usando un iframe oculto para evitar bloqueo de popups.
 */

const escapeHtml = (val) =>
  String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const formatMoney = (num) => {
  const n = Number(num || 0);
  if (!n) return '';
  return n.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

const formatDate = (date) => {
  const d = String(date.getDate()).padStart(2, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const y = date.getFullYear();
  return `${d}/${m}/${y}`;
};

const box = (checked) =>
  `<span class="cb ${checked ? 'checked' : ''}">${checked ? '✓' : ''}</span>`;

function detectCheckedServices(serviciosSeleccionados = []) {
  const lowerList = serviciosSeleccionados.map((s) => String(s || '').toLowerCase());
  const has = (...keywords) =>
    lowerList.some((s) => keywords.every((k) => s.includes(k)));

  const checks = {
    inyectores: has('afinacion', 'integral') || has('afinacion', 'premium') || has('inyector'),
    inyectoresBoya: has('afinacion', 'integral') || has('boya'),
    inyectoresUltrasonido: has('afinacion', 'premium') || has('ultrasonido'),
    aceiteFiltro: has('aceite') || has('afinacion'),
    niveles: has('aceite') || has('afinacion') || has('niveles'),
    transmision: has('transmision'),
    transmisionTA: false,
    transmisionTM: false,
    anticongelante: has('anticongelante'),
    afinacion: has('afinacion'),
    cuerpoAceleracion: has('cuerpo', 'aceleracion'),
    progrCuerpo: has('progr', 'aceleracion'),

    frenosRev: has('frenos'),
    frenosDel: has('frenos'),
    frenosTras: has('frenos', 'plus'),
    balatas: has('frenos') || has('balatas'),
    balatasDel: has('frenos') || has('balatas'),
    balatasTras: has('frenos', 'plus'),
    baleros: has('balero'),
    balerosDel: false,
    balerosTras: false,
    amortiguadores: has('amortiguador'),
    amortDel: false,
    amortTras: false,
    suspension: has('suspension'),
    direccion: has('direccion'),
    alternador: has('alternador'),
    marcha: has('arranque') || has('marcha'),

    diagnostico: has('diagnostico') || has('revision') || has('agendar cita'),
    escanear: has('escan') || has('codigo'),
    bandaDistribucion: has('banda'),
    enfriamiento: has('anticongelante') || has('enfriamiento'),
    clutch: has('clutch'),
    rectificados: has('frenos') || has('rectific'),
    rectDiscos: has('frenos') || has('disco'),
    rectTambores: has('frenos', 'plus') || has('tambor'),
    tot: has('t.o.t'),
    otros: false,
    otrosTexto: '',
  };

  const conocidos = ['aceite', 'afinacion', 'frenos', 'anticongelante', 'agendar cita', 'suspension', 'clutch', 'banda', 'diagnostico'];
  const otrosItems = serviciosSeleccionados.filter(
    (s) => !conocidos.some((k) => String(s || '').toLowerCase().includes(k))
  );
  if (otrosItems.length > 0) {
    checks.otros = true;
    checks.otrosTexto = otrosItems.join(', ');
  }

  return checks;
}

export function exportCotizacionPdf({
  clienteNombre = '',
  clienteTelefono = '',
  marcaNombre = '',
  modeloNombre = '',
  anioLabel = '',
  kilometraje = '',
  motorLabel = '',
  placas = '',
  vin = '',
  serviciosSeleccionados = [],
  itemsTabla = [],
  manoObra = 0,
  refacciones = 0,
  total = 0,
  notas = '',
}) {
  const hoy = new Date();
  const vigencia = new Date(hoy);
  vigencia.setDate(hoy.getDate() + 15);
  const folio = `COT-${hoy.getFullYear()}${String(hoy.getMonth() + 1).padStart(2, '0')}${String(hoy.getDate()).padStart(2, '0')}-${String(hoy.getHours()).padStart(2, '0')}${String(hoy.getMinutes()).padStart(2, '0')}`;

  const c = detectCheckedServices(serviciosSeleccionados);

  const TOTAL_ROWS = 10;
  const paddedRows = [...itemsTabla.slice(0, TOTAL_ROWS)];
  while (paddedRows.length < TOTAL_ROWS) {
    paddedRows.push({ cantidad: '', descripcion: '', precioUnitario: '', importe: '' });
  }

  const rowsHtml = paddedRows
    .map(
      (r) => `
      <tr>
        <td class="col-cant">${escapeHtml(r.cantidad)}</td>
        <td class="col-desc">${escapeHtml(r.descripcion)}</td>
        <td class="col-num">${r.precioUnitario !== '' && r.precioUnitario != null ? '$' + formatMoney(r.precioUnitario) : ''}</td>
        <td class="col-num">${r.importe !== '' && r.importe != null ? '$' + formatMoney(r.importe) : ''}</td>
      </tr>`
    )
    .join('');

  const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>Cotización de Servicio - ${escapeHtml(folio)}</title>
  <style>
    @page {
      size: letter portrait;
      margin: 10mm 12mm;
    }
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    body {
      font-family: Arial, Helvetica, sans-serif;
      color: #111827;
      font-size: 9.5px;
      line-height: 1.3;
      background: #ffffff;
    }
    .page {
      width: 100%;
      max-width: 760px;
      margin: 0 auto;
    }

    /* Header */
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 10px;
      gap: 16px;
    }
    .brand {
      display: flex;
      align-items: stretch;
      gap: 10px;
      padding-top: 8px;
    }
    .brand-bar {
      width: 4px;
      background: #B91C1C;
      border-radius: 1px;
    }
    .brand-eyebrow {
      font-size: 9px;
      letter-spacing: 1.5px;
      color: #475569;
      font-weight: 600;
    }
    .brand-name {
      font-size: 22px;
      font-weight: 900;
      color: #0D1B3E;
      line-height: 1.05;
      margin: 2px 0 3px;
      letter-spacing: 0.3px;
    }
    .brand-sub {
      font-size: 8.5px;
      font-weight: 700;
      color: #B91C1C;
      letter-spacing: 0.4px;
    }

    .folio-box {
      width: 300px;
      border-collapse: collapse;
      border: 1px solid #64748B;
    }
    .folio-box th {
      background: #0D1B3E;
      color: #ffffff;
      font-size: 11px;
      font-weight: 700;
      padding: 5px 8px;
      text-align: center;
      letter-spacing: 0.6px;
    }
    .folio-box td {
      border: 1px solid #8A9BB0;
      padding: 4px 7px;
      font-size: 8.5px;
    }
    .folio-label {
      background: #EEF2F6;
      font-weight: 700;
      color: #0D1B3E;
      width: 46%;
    }
    .folio-val {
      font-weight: 700;
      color: #111827;
    }
    .folio-num {
      color: #B91C1C;
      font-weight: 700;
    }

    /* Section Bars */
    .sec-bar-dark {
      background: #0D1B3E;
      color: #ffffff;
      font-weight: 700;
      font-size: 9.5px;
      padding: 4.5px 8px;
      letter-spacing: 0.4px;
      border: 1px solid #0D1B3E;
    }
    .sec-bar-light {
      background: #EEF2F6;
      color: #0D1B3E;
      font-weight: 700;
      font-size: 9.5px;
      padding: 4.5px 8px;
      letter-spacing: 0.4px;
      border: 1px solid #64748B;
      border-bottom: 2px solid #0D1B3E;
    }

    /* Client & Vehicle Table */
    .info-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 10px;
    }
    .info-table td {
      border: 1px solid #8A9BB0;
      padding: 4px 6px;
      vertical-align: top;
      height: 28px;
    }
    .field-lbl {
      font-size: 7.5px;
      font-weight: 700;
      color: #0D1B3E;
      display: block;
      margin-bottom: 2px;
    }
    .field-val {
      font-size: 9.5px;
      font-weight: 600;
      color: #111827;
    }

    /* Services Checklist Grid */
    .serv-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 10px;
      border: 1px solid #64748B;
      border-top: none;
    }
    .serv-table td {
      border-bottom: 1px solid #CBD5E1;
      border-right: 1px solid #E2E8F0;
      padding: 3.5px 6px;
      width: 33.33%;
      vertical-align: middle;
      font-size: 8.2px;
      color: #111827;
    }
    .serv-table td:last-child { border-right: none; }
    .serv-table tr:last-child td { border-bottom: none; }
    .serv-title { font-weight: 700; }

    .cb {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 9.5px;
      height: 9.5px;
      border: 1px solid #334155;
      margin-right: 3px;
      vertical-align: middle;
      font-size: 7.5px;
      line-height: 1;
      font-weight: 900;
      background: #ffffff;
    }
    .cb.checked {
      background: #0D1B3E;
      border-color: #0D1B3E;
      color: #ffffff;
    }

    /* Items Table */
    .items-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 10px;
    }
    .items-table th {
      background: #0D1B3E;
      color: #ffffff;
      font-size: 8.5px;
      font-weight: 700;
      padding: 5px 6px;
      border: 1px solid #0D1B3E;
      text-align: left;
    }
    .items-table th.col-cant { width: 9%; text-align: center; }
    .items-table th.col-desc { width: 61%; }
    .items-table th.col-num { width: 15%; text-align: right; }

    .items-table td {
      border: 1px solid #8A9BB0;
      padding: 4px 6px;
      height: 20px;
      font-size: 8.5px;
    }
    .items-table td.col-cant { text-align: center; font-weight: 600; }
    .items-table td.col-num { text-align: right; font-variant-numeric: tabular-nums; }

    /* Bottom Row */
    .bottom-grid {
      display: flex;
      gap: 12px;
      align-items: stretch;
      margin-bottom: 22px;
    }
    .notes-box {
      flex: 1.35;
      border: 1px solid #8A9BB0;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .notes-head {
      background: #EEF2F6;
      color: #0D1B3E;
      font-weight: 700;
      font-size: 8.5px;
      padding: 4px 7px;
      border-bottom: 1px solid #8A9BB0;
    }
    .notes-body {
      padding: 6px 8px;
      flex: 1;
    }
    .note-line {
      border-bottom: 1px dashed #94A3B8;
      min-height: 15px;
      font-size: 8.2px;
      color: #1F2937;
      margin-bottom: 4px;
    }
    .conditions {
      padding: 5px 8px 7px;
      font-size: 7.2px;
      color: #334155;
      line-height: 1.35;
      border-top: 1px solid #E2E8F0;
    }
    .conditions strong { color: #0D1B3E; }

    .totals-table {
      flex: 1;
      border-collapse: collapse;
    }
    .totals-table td {
      border: 1px solid #8A9BB0;
      padding: 4px 7px;
      font-size: 8.3px;
    }
    .tot-lbl {
      background: #EEF2F6;
      font-weight: 700;
      color: #0D1B3E;
      width: 58%;
    }
    .tot-val {
      text-align: right;
      font-variant-numeric: tabular-nums;
      font-weight: 600;
      color: #111827;
    }
    .tot-val .curr {
      float: left;
      color: #64748B;
      font-weight: 600;
    }
    .totals-table tr.grand-total td {
      background: #0D1B3E;
      color: #ffffff;
      font-weight: 800;
      font-size: 9.5px;
      border-color: #0D1B3E;
      padding: 5px 7px;
    }
    .totals-table tr.grand-total .curr {
      color: #ffffff;
    }

    /* Signatures */
    .signatures {
      display: flex;
      justify-content: space-around;
      gap: 40px;
      margin: 26px 20px 14px;
    }
    .sig-col {
      flex: 1;
      text-align: center;
    }
    .sig-line {
      border-top: 1.2px solid #0D1B3E;
      padding-top: 4px;
      font-size: 8px;
      font-weight: 700;
      color: #0D1B3E;
      letter-spacing: 0.3px;
    }

    /* Footer */
    .doc-footer {
      display: flex;
      justify-content: space-between;
      font-size: 8px;
      color: #64748B;
      margin-top: 8px;
    }
  </style>
</head>
<body>
  <div class="page">
    <!-- Encabezado -->
    <div class="header">
      <div class="brand">
        <div class="brand-bar"></div>
        <div>
          <div class="brand-eyebrow">AUTO SERVICIO</div>
          <div class="brand-name">SAN JORGE</div>
          <div class="brand-sub">SINCE 1993 &bull; TALLER MECÁNICO AUTOMOTRIZ</div>
        </div>
      </div>

      <table class="folio-box">
        <thead>
          <tr><th colspan="2">COTIZACIÓN DE SERVICIO</th></tr>
        </thead>
        <tbody>
          <tr>
            <td class="folio-label">COTIZACIÓN N°:</td>
            <td class="folio-num">${escapeHtml(folio)}</td>
          </tr>
          <tr>
            <td class="folio-label">FECHA EMISIÓN:</td>
            <td class="folio-val">${escapeHtml(formatDate(hoy))}</td>
          </tr>
          <tr>
            <td class="folio-label">VIGENCIA:</td>
            <td class="folio-val">${escapeHtml(formatDate(vigencia))}</td>
          </tr>
          <tr>
            <td class="folio-label">REQUIERE FACTURA:</td>
            <td class="folio-val">${box(false)} SÍ &nbsp;&nbsp; ${box(false)} NO</td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- 1. Datos del cliente y vehículo -->
    <div class="sec-bar-dark">1. DATOS DEL CLIENTE Y DEL VEHÍCULO</div>
    <table class="info-table">
      <tr>
        <td colspan="4">
          <span class="field-lbl">CLIENTE:</span>
          <span class="field-val">${escapeHtml(clienteNombre)}</span>
        </td>
        <td colspan="2">
          <span class="field-lbl">TEL / CEL.:</span>
          <span class="field-val">${escapeHtml(clienteTelefono)}</span>
        </td>
      </tr>
      <tr>
        <td style="width:17%"><span class="field-lbl">MARCA:</span><span class="field-val">${escapeHtml(marcaNombre)}</span></td>
        <td style="width:17%"><span class="field-lbl">MODELO:</span><span class="field-val">${escapeHtml(modeloNombre)}</span></td>
        <td style="width:13%"><span class="field-lbl">AÑO:</span><span class="field-val">${escapeHtml(anioLabel)}</span></td>
        <td style="width:17%"><span class="field-lbl">KM:</span><span class="field-val">${escapeHtml(kilometraje ? `${kilometraje} km` : '')}</span></td>
        <td style="width:18%"><span class="field-lbl">MOTOR:</span><span class="field-val">${escapeHtml(motorLabel)}</span></td>
        <td style="width:18%"><span class="field-lbl">PLACAS:</span><span class="field-val">${escapeHtml(placas)}</span></td>
      </tr>
      <tr>
        <td colspan="6" style="height:24px;">
          <span class="field-lbl">VIN / SERIE:</span>
          <span class="field-val">${escapeHtml(vin)}</span>
        </td>
      </tr>
    </table>

    <!-- 2. Servicios solicitados / cotizados -->
    <div class="sec-bar-light">2. SERVICIOS SOLICITADOS / COTIZADOS</div>
    <table class="serv-table">
      <tr>
        <td>${box(c.inyectores)} <span class="serv-title">Limp. de Inyectores:</span> ${box(c.inyectoresBoya)} Boya ${box(c.inyectoresUltrasonido)} Ultrasonido</td>
        <td>${box(c.frenosRev)} <span class="serv-title">Rev. Limpieza y Ajuste de Frenos:</span> ${box(c.frenosDel)} Del. ${box(c.frenosTras)} Tras.</td>
        <td>${box(c.diagnostico)} <span class="serv-title">Revisión y Diagnóstico</span></td>
      </tr>
      <tr>
        <td>${box(c.aceiteFiltro)} <span class="serv-title">Cambio de Aceite y Filtro</span></td>
        <td>${box(c.balatas)} <span class="serv-title">Cambio Balatas:</span> ${box(c.balatasDel)} Del. ${box(c.balatasTras)} Tras.</td>
        <td>${box(c.escanear)} <span class="serv-title">Escanear y Borrar Códigos</span></td>
      </tr>
      <tr>
        <td>${box(c.niveles)} <span class="serv-title">Revisión de Niveles</span></td>
        <td>${box(c.baleros)} <span class="serv-title">Cambio Baleros:</span> ${box(c.balerosDel)} Del. ${box(c.balerosTras)} Tras.</td>
        <td>${box(c.bandaDistribucion)} <span class="serv-title">Cambio de Banda de Distribución</span></td>
      </tr>
      <tr>
        <td>${box(c.transmision)} <span class="serv-title">Cambio Aceite Transmisión:</span> ${box(c.transmisionTA)} T/A ${box(c.transmisionTM)} T/M</td>
        <td>${box(c.amortiguadores)} <span class="serv-title">Amortiguadores:</span> ${box(c.amortDel)} Del. ${box(c.amortTras)} Tras.</td>
        <td>${box(c.enfriamiento)} <span class="serv-title">Sistema de Enfriamiento</span></td>
      </tr>
      <tr>
        <td>${box(c.anticongelante)} <span class="serv-title">Inst. Anticongelante</span></td>
        <td>${box(c.suspension)} <span class="serv-title">Reparación Suspensión</span></td>
        <td>${box(c.clutch)} <span class="serv-title">Reparar Clutch</span></td>
      </tr>
      <tr>
        <td>${box(c.afinacion)} <span class="serv-title">Afinación</span></td>
        <td>${box(c.direccion)} <span class="serv-title">Reparar Dirección</span></td>
        <td>${box(c.rectificados)} <span class="serv-title">Rectificados:</span> ${box(c.rectDiscos)} Discos ${box(c.rectTambores)} Tambores</td>
      </tr>
      <tr>
        <td>${box(c.cuerpoAceleracion)} <span class="serv-title">Limp. Cuerpo de Aceleración</span></td>
        <td>${box(c.alternador)} <span class="serv-title">Rep. Alternador / Sist. de Carga</span></td>
        <td>${box(c.tot)} <span class="serv-title">T.O.T. (Trabajos en Otros Talleres)</span></td>
      </tr>
      <tr>
        <td>${box(c.progrCuerpo)} <span class="serv-title">Progr. Cuerpo Aceleración Elect.</span></td>
        <td>${box(c.marcha)} <span class="serv-title">Motor de Arranque</span></td>
        <td>${box(c.otros)} <span class="serv-title">Otros:</span> ${escapeHtml(c.otrosTexto || '______________________')}</td>
      </tr>
    </table>

    <!-- Tabla de partidas -->
    <table class="items-table">
      <thead>
        <tr>
          <th class="col-cant">CANT.</th>
          <th class="col-desc">DESCRIPCIÓN DE REFACCIONES / LO QUE LLEVA EL VEHÍCULO / MANO DE OBRA</th>
          <th class="col-num">P. UNITARIO</th>
          <th class="col-num">IMPORTE</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>

    <!-- Notas y Totales -->
    <div class="bottom-grid">
      <div class="notes-box">
        <div class="notes-head">NOTAS Y OBSERVACIONES DE LA COTIZACIÓN</div>
        <div class="notes-body">
          <div class="note-line">${escapeHtml(notas)}</div>
          <div class="note-line"></div>
          <div class="note-line"></div>
          <div class="note-line"></div>
        </div>
        <div class="conditions">
          <strong>CONDICIONES:</strong> Precios sujetos a cambio sin previo aviso y disponibilidad de refacciones.
          En caso de detectarse daños adicionales al desarmar, se notificará al cliente para su previa autorización.
          No nos hacemos responsables por pérdidas ocasionadas por explosión, incendio, robo, accidentes o cualquier otra causa fuera de nuestro control.
        </div>
      </div>

      <table class="totals-table">
        <tr>
          <td class="tot-lbl">SERVICIO DE ARRASTRE</td>
          <td class="tot-val"><span class="curr">$</span></td>
        </tr>
        <tr>
          <td class="tot-lbl">REFACCIONES</td>
          <td class="tot-val"><span class="curr">$</span>${formatMoney(refacciones)}</td>
        </tr>
        <tr>
          <td class="tot-lbl">RECTIFICADOS</td>
          <td class="tot-val"><span class="curr">$</span></td>
        </tr>
        <tr>
          <td class="tot-lbl">T.O.T.</td>
          <td class="tot-val"><span class="curr">$</span></td>
        </tr>
        <tr>
          <td class="tot-lbl">MANO DE OBRA</td>
          <td class="tot-val"><span class="curr">$</span>${formatMoney(manoObra)}</td>
        </tr>
        <tr>
          <td class="tot-lbl">SUBTOTAL / IVA</td>
          <td class="tot-val"><span class="curr">$</span>${formatMoney(total)}</td>
        </tr>
        <tr>
          <td class="tot-lbl">ANTICIPO REQUERIDO</td>
          <td class="tot-val"><span class="curr">$</span></td>
        </tr>
        <tr class="grand-total">
          <td>TOTAL COTIZADO</td>
          <td class="tot-val"><span class="curr">$</span>${formatMoney(total)}</td>
        </tr>
      </table>
    </div>

    <!-- Firmas -->
    <div class="signatures">
      <div class="sig-col"><div class="sig-line">ELABORÓ COTIZACIÓN (AUTO SERVICIO SAN JORGE)</div></div>
      <div class="sig-col"><div class="sig-line">AUTORIZACIÓN DEL CLIENTE</div></div>
    </div>

    <!-- Pie de página -->
    <div class="doc-footer">
      <span>Auto Servicio San Jorge &bull; Since 1993</span>
      <span>Page 1 of 1</span>
    </div>
  </div>
</body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow.document;
  doc.open();
  doc.write(html);
  doc.close();

  iframe.onload = () => {
    setTimeout(() => {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
      setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 1500);
    }, 200);
  };
}
