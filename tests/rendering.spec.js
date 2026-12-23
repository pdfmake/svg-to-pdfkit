import assert from 'node:assert/strict'
import { buffer } from 'node:stream/consumers'
import PDFDocument from 'pdfkit'
import { SVGtoPDF } from '..'

async function render(content, doc = new PDFDocument({ compress: false })) {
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

  it('applies class selectors in a stylesheet selector list with whitespace', async () => {
    const pdf = await render('<style>circle { fill: black; }\n\tpath , \n .sample \t, ellipse { fill: blue; }</style>' +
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

  it('reverses the start marker and follows the path direction at the end', async () => {
    const pdf = await render('<defs><marker id="tip" orient="auto-start-reverse" ' +
      'markerUnits="userSpaceOnUse" markerWidth="4" markerHeight="4">' +
      '<path d="M0 0 L4 2 L0 4Z"/></marker></defs>' +
      '<path d="M10 10 V50" stroke="black" marker-start="url(#tip)" marker-end="url(#tip)"/>');

    assert.match(pdf, /^0 -1 1 0 10 10 cm$/m);
    assert.match(pdf, /^0 1 -1 0 10 50 cm$/m);
  });

  it('applies the blend mode when compositing an SVG group', async () => {
    const pdf = await render('<rect width="20" height="20" fill="blue"/>' +
      '<g style="mix-blend-mode: multiply"><rect width="10" height="10" fill="red"/></g>' +
      '<rect x="10" width="10" height="10" fill="lime"/>');

    assert.match(pdf, /^\/BM \/Multiply$/m);
    assert.match(pdf, /^\/BMMultiply gs\r?\n\/G\d+ Do\r?\nQ$/m);
  });

  it('paints with a PDFKit spot color registered by name', async () => {
    const doc = new PDFDocument({ compress: false });
    doc.addSpotColor('Brand Orange', 0, 60, 100, 0);

    const pdf = await render('<rect width="10" height="10" fill="Brand Orange"/>', doc);

    assert.match(pdf, /\/Separation \/Brand#20Orange \/DeviceCMYK\b/);
    assert.match(pdf, /^\/CS\d+ cs\r?\n1 scn$/m);
  });

  it('inherits gradient stops and coordinates while retaining local overrides', async () => {
    const pdf = await render('<defs><linearGradient id="base" gradientUnits="userSpaceOnUse" x1="5" x2="20">' +
      '<stop offset="0" stop-color="red"/><stop offset="1" stop-color="blue"/></linearGradient>' +
      '<linearGradient id="derived" href="#base" x2="40"/></defs>' +
      '<rect width="90" height="50" fill="url(#derived)"/>');

    assert.match(pdf, /^\/Coords \[5 0 40 0\]$/m);
    assert.match(pdf, /^\/C0 \[1 0 0\]$/m);
    assert.match(pdf, /^\/C1 \[0 0 1\]$/m);
  });

  it('inherits pattern content and height while overriding the tile width', async () => {
    const pdf = await render('<defs xmlns:xlink="http://www.w3.org/1999/xlink">' +
      '<pattern id="base" patternUnits="userSpaceOnUse" width="8" height="6">' +
      '<rect width="4" height="3" fill="blue"/></pattern>' +
      '<pattern id="derived" xlink:href="#base" width="12"/></defs>' +
      '<rect width="90" height="50" fill="url(#derived)"/>');

    assert.match(pdf, /^\/XStep 12$/m);
    assert.match(pdf, /^\/YStep 6$/m);
    assert.match(pdf, /^0 0 1 scn$/m);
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
