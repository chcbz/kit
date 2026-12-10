'use strict';
const { PDFDocument, StandardFonts, rgb } = require('../tools/vendor/pdf-lib-1.17.1/pdf-lib.min.js');
const { writeFileSync } = require('node:fs');
const { join } = require('node:path');

const out = process.argv[2] || join(__dirname, '../public/collections/print');
const textX = { code: 44, description: 150, rate: 365 };

async function build(name, continuationX) {
  const pdf = await PDFDocument.create({ updateMetadata: false });
  pdf.setTitle('Fictional fee schedule - ' + name + ' wrap');
  const page = pdf.addPage([450, 270]);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const draw = (text, x, y, font = regular) => page.drawText(text, { x, y, size: 12, font });

  draw('Fictional fee schedule (not for billing)', 44, 230, bold);
  draw('Code', textX.code, 190, bold);
  draw('Description', textX.description, 190, bold);
  draw('Rate (USD)', textX.rate, 190, bold);
  page.drawLine({ start: { x: 44, y: 185 }, end: { x: 425, y: 185 }, color: rgb(.2, .2, .2), thickness: .6 });
  draw('001', textX.code, 167);
  draw('Annual safety inspection', textX.description, 167);
  draw('12.50', textX.rate, 167);
  // Keep the control and edge case identical except for this line's x coordinate.
  draw('includes basic follow-up', continuationX, 152);
  draw('002', textX.code, 130);
  draw('Calibration', textX.description, 130);
  draw('27.50', textX.rate, 130);
  writeFileSync(join(out, 'pdf-wrap-' + name + '.pdf'), await pdf.save());
}

(async () => {
  await build('indented', textX.description);
  await build('left-edge', textX.code);
})().catch(error => { console.error(error); process.exitCode = 1; });
