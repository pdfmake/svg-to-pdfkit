import assert from 'node:assert/strict'
import { buffer } from 'node:stream/consumers'
import PDFDocument from 'pdfkit'
import { SVGtoPDF } from '..'

async function render(content) {
  const doc = new PDFDocument({ compress: false });
  const output = buffer(doc);
  try {
    SVGtoPDF(doc, `<svg width="100" height="80">${content}</svg>`, 0, 0, { assumePt: true });
  } finally {
    doc.end();
  }
  return (await output).toString('latin1');
}

function renderMask(attributes) {
  return render(`<defs><mask id="mask" ${attributes}>` +
    '<rect width="100" height="80" fill="white"/></mask></defs>' +
    '<rect x="10" y="20" width="40" height="20" mask="url(#mask)"/>');
}

describe('SVGtoPDF rendering', () => {
  it('applies class selectors to SVG strings', async () => {
    const pdf = await render('<style>.sample { fill: blue; }</style>' +
      '<rect class="sample" width="10" height="10" fill="red"/>');

    assert.match(pdf, /^0 0 1 scn$/m);
  });

  it('gives inline styles precedence over stylesheet rules', async () => {
    const pdf = await render('<style>#sample { fill: blue; }</style>' +
      '<rect id="sample" width="10" height="10" style="fill: lime"/>');

    assert.match(pdf, /^0 1 0 scn$/m);
  });

  it('scales around the percentage transform origin', async () => {
    const pdf = await render('<rect width="10" height="10" transform="scale(2)" transform-origin="25% 50%"/>');

    assert.match(pdf, /^2 0 0 2 -25 -40 cm$/m);
  });

  it('emits an alpha soft mask for mask-type="alpha"', async () => {
    const pdf = await renderMask('mask-type="alpha"');

    assert.match(pdf, /\/SMask <<\s*\/S \/Alpha\b/);
  });

  it('clips an objectBoundingBox mask relative to the masked shape', async () => {
    const pdf = await renderMask('maskUnits="objectBoundingBox" x="25%" y="50%" width="50%" height="25%"');

    assert.match(pdf, /^20 30 20 5 re\r?\nW n$/m);
  });

  it('clips a userSpaceOnUse mask relative to the viewport', async () => {
    const pdf = await renderMask('maskUnits="userSpaceOnUse" x="25%" y="50%" width="50%" height="25%"');

    assert.match(pdf, /^25 40 50 20 re\r?\nW n$/m);
  });

  it('passes the original image-loading error to warningCallback', () => {
    const doc = new PDFDocument();
    doc.resume();
    const originalError = new Error('Image decoder failed');
    doc.openImage = () => { throw originalError; };
    const warnings = [];

    try {
      SVGtoPDF(doc, '<svg width="10" height="10"><image href="image.png" width="10" height="10"/></svg>', 0, 0, {
        warningCallback: (...args) => warnings.push(args)
      });
    } finally {
      doc.end();
    }

    assert.equal(warnings.length, 1);
    const [[message, error]] = warnings;
    assert.match(message, /failed to open image "image\.png"/);
    assert.equal(error, originalError);
  });
});
