const ExcelJS = require('exceljs');
const PDFDocument = require('pdfkit');

const NAVY = '#0B2A5B';
const BLUE = '#1E88E5';

const fmt = (v) => (v === null || v === undefined ? '' : v);

function totalsLine(t) {
  if (!t) return '';
  return `Present: ${t.presentDays}  |  Half Days: ${t.halfDays}  |  Absent: ${t.absentDays}  |  Leave: ${t.leaveDays}  |  Working Days: ${t.workingDays}  |  Regular Hrs: ${t.regularHours}  |  Overtime Hrs: ${t.overtimeHours}  |  Total Hrs: ${t.totalHours}`;
}

/* ---------- CSV ---------- */
function csvCell(v) {
  let s = String(fmt(v));
  // Prevent CSV/formula injection in spreadsheet apps
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function toCSV(report) {
  const lines = [];
  lines.push(csvCell(report.companyName));
  lines.push(csvCell(`${report.title} — ${report.period}`));
  lines.push('');
  lines.push(report.columns.map((c) => csvCell(c.label)).join(','));
  for (const r of report.rows) lines.push(report.columns.map((c) => csvCell(r[c.key])).join(','));
  lines.push('');
  lines.push(csvCell(totalsLine(report.totals)));
  return `\uFEFF${lines.join('\r\n')}`;
}

/* ---------- Excel ---------- */
async function toXLSX(report) {
  const wb = new ExcelJS.Workbook();
  wb.creator = report.companyName;
  const ws = wb.addWorksheet('Report', { views: [{ state: 'frozen', ySplit: 5 }] });
  const n = report.columns.length;
  ws.mergeCells(1, 1, 1, n);
  ws.getCell(1, 1).value = report.companyName;
  ws.getCell(1, 1).font = { bold: true, size: 16, color: { argb: 'FF0B2A5B' } };
  ws.mergeCells(2, 1, 2, n);
  ws.getCell(2, 1).value = `${report.title} — ${report.period}`;
  ws.getCell(2, 1).font = { bold: true, size: 12, color: { argb: 'FF1E88E5' } };
  ws.mergeCells(3, 1, 3, n);
  ws.getCell(3, 1).value = `Generated: ${new Date(report.generatedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST`;
  ws.getCell(3, 1).font = { size: 9, color: { argb: 'FF64748B' } };

  const header = ws.getRow(5);
  report.columns.forEach((c, i) => {
    const cell = header.getCell(i + 1);
    cell.value = c.label;
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B2A5B' } };
    cell.alignment = { vertical: 'middle', horizontal: c.type === 'number' ? 'right' : 'left' };
  });
  header.height = 20;
  report.rows.forEach((r, ri) => {
    const row = ws.getRow(6 + ri);
    report.columns.forEach((c, i) => {
      const cell = row.getCell(i + 1);
      cell.value = c.type === 'number' ? Number(r[c.key]) || 0 : fmt(r[c.key]);
      if (ri % 2 === 1) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F6FC' } };
    });
  });
  const tRow = ws.getRow(7 + report.rows.length);
  ws.mergeCells(tRow.number, 1, tRow.number, n);
  tRow.getCell(1).value = totalsLine(report.totals);
  tRow.getCell(1).font = { bold: true, color: { argb: 'FF0B2A5B' } };
  report.columns.forEach((c, i) => {
    const max = Math.max(c.label.length, ...report.rows.map((r) => String(fmt(r[c.key])).length));
    ws.getColumn(i + 1).width = Math.min(40, Math.max(10, max + 2));
  });
  return wb.xlsx.writeBuffer();
}

/* ---------- PDF ---------- */
function toPDF(report) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 32 });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageW = doc.page.width - 64;
    const header = () => {
      doc.rect(0, 0, doc.page.width, 64).fill(NAVY);
      doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(16).text(report.companyName, 32, 16);
      doc.font('Helvetica').fontSize(10).fillColor('#BFDBFE').text(`${report.title}  •  ${report.period}`, 32, 38);
      doc.fillColor('#BFDBFE').fontSize(8).text(
        `Generated ${new Date(report.generatedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST`,
        32,
        38,
        { width: pageW, align: 'right' }
      );
      doc.y = 80;
    };
    header();

    // Column widths weighted by content length
    const weights = report.columns.map((c) => {
      const max = Math.max(c.label.length, ...report.rows.slice(0, 200).map((r) => String(fmt(r[c.key])).length));
      return Math.min(28, Math.max(5, max));
    });
    const sum = weights.reduce((a, b) => a + b, 0);
    const widths = weights.map((w) => (w / sum) * pageW);
    const fontSize = report.columns.length > 11 ? 7 : 8;

    const drawRow = (cells, { bold = false, fill = null, color = '#0F172A' } = {}) => {
      doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(fontSize);
      const heights = cells.map((c, i) => doc.heightOfString(String(fmt(c)), { width: widths[i] - 6 }));
      const h = Math.max(...heights) + 8;
      if (doc.y + h > doc.page.height - 40) {
        doc.addPage();
        header();
      }
      const y = doc.y;
      if (fill) doc.rect(32, y, pageW, h).fill(fill);
      let x = 32;
      cells.forEach((c, i) => {
        const num = report.columns[i]?.type === 'number';
        doc.fillColor(color).text(String(fmt(c)), x + 3, y + 4, { width: widths[i] - 6, align: num ? 'right' : 'left' });
        x += widths[i];
      });
      doc.moveTo(32, y + h).lineTo(32 + pageW, y + h).strokeColor('#E2E8F0').lineWidth(0.5).stroke();
      doc.y = y + h;
    };

    drawRow(report.columns.map((c) => c.label), { bold: true, fill: BLUE, color: '#FFFFFF' });
    if (!report.rows.length) {
      doc.moveDown().font('Helvetica-Oblique').fontSize(10).fillColor('#64748B').text('No attendance records for this period.', 32);
    }
    report.rows.forEach((r, i) => drawRow(report.columns.map((c) => r[c.key]), { fill: i % 2 ? '#F1F6FC' : null }));

    doc.moveDown(1);
    if (doc.y > doc.page.height - 70) {
      doc.addPage();
      header();
    }
    doc.font('Helvetica-Bold').fontSize(9).fillColor(NAVY).text('Totals', 32);
    doc.font('Helvetica').fontSize(8.5).fillColor('#334155').text(totalsLine(report.totals), 32, doc.y + 2, { width: pageW });
    doc.end();
  });
}

module.exports = { toCSV, toXLSX, toPDF };
