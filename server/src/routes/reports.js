const express = require('express');
const { ah, badRequest } = require('../utils/http');
const { buildReport, TYPES, ALLOWED } = require('../services/reports');
const { toCSV, toXLSX, toPDF } = require('../services/exporters');
const { audit } = require('../services/audit');

const router = express.Router();

router.get('/types', (req, res) => {
  res.json({ items: ALLOWED[req.user.role].map((k) => ({ key: k, label: TYPES[k] })) });
});

router.get(
  '/:type',
  ah(async (req, res) => {
    const { format = 'json', ...query } = req.query;
    const report = await buildReport(req.user, req.params.type, query);
    if (format === 'json') return res.json(report);

    const safe = `${report.type}-report-${String(report.period).replace(/[^\w-]+/g, '_')}`;
    await audit(req, { action: 'REPORT_EXPORT', targetType: 'Report', newValues: { type: report.type, format, period: report.period } });
    if (format === 'csv') {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${safe}.csv"`);
      return res.send(toCSV(report));
    }
    if (format === 'xlsx') {
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="${safe}.xlsx"`);
      return res.send(Buffer.from(await toXLSX(report)));
    }
    if (format === 'pdf') {
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${safe}.pdf"`);
      return res.send(await toPDF(report));
    }
    throw badRequest('Format must be json, csv, xlsx or pdf');
  })
);

module.exports = router;
