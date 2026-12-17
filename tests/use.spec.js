import assert from 'node:assert/strict'
import PDFDocument from 'pdfkit'
import { SVGtoPDF } from '..'

function renderNestedUse(depth) {
  const definitions = ['<rect id="level-0" width="1" height="1"/>'];
  for (let level = 1; level < depth; level++) {
    definitions.push(`<g id="level-${level}"><use href="#level-${level - 1}"/></g>`);
  }
  const svg = '<svg width="100" height="100">' +
    `<defs>${definitions.join('')}</defs><use href="#level-${depth - 1}"/></svg>`;

  const doc = new PDFDocument({ compress: false });
  doc.resume();
  try {
    SVGtoPDF(doc, svg, 0, 0);
    return Buffer.concat(doc.page.content.buffer).toString();
  } finally {
    doc.end();
  }
}

describe('nested <use> references', () => {
  it('draws the referenced rectangle at the depth limit', () => {
    assert.match(renderNestedUse(64), /^f$/m);
  });

  it('rejects references beyond the depth limit', () => {
    assert.throws(() => renderNestedUse(65), {
      message: 'SVGtoPDF: <use> reference depth limit exceeded (64)'
    });
  });
});
