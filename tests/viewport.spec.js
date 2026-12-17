import assert from 'node:assert/strict'
import PDFDocument from 'pdfkit'
import { getSVGDimensions, SVGtoPDF } from '..'
import { parseXml } from '../src/xml.js'

const rectangle = '<svg width="100" height="50"><rect width="100" height="50"/></svg>';
const viewportOverride = { width: 200, height: 100 };

function render(svg, options) {
  const doc = new PDFDocument({ compress: false });
  SVGtoPDF(doc, svg, 0, 0, options);
  const content = Buffer.concat(doc.page.content.buffer).toString();
  doc.end();
  return content;
}

describe('viewport', () => {
  it('preserves root dimension units and falls back to the viewBox per axis', () => {
    const svg = '<?xml version="1.0"?><!-- <svg width="12"/> -->' +
      '<svg width="100%" viewBox=" 10,20,300,40.5 " />';
    assert.deepEqual(getSVGDimensions(svg), { width: '100%', height: '40.5' });
    assert.deepEqual(getSVGDimensions('<svg width=" 10cm "/>'), { width: '10cm', height: undefined });
    assert.deepEqual(getSVGDimensions('<svg width="auto" height="2em" viewBox="10 20 300 40"/>'),
      { width: '300', height: '2em' });
    assert.deepEqual(getSVGDimensions('<svg viewBox="10 20 300 40"/>'), { width: '300', height: '40' });
    assert.deepEqual(getSVGDimensions(rectangle), { width: '100', height: '50' });
  });

  it('rejects invalid SVG input', () => {
    assert.throws(() => getSVGDimensions('<rect/>'), /expected <svg>/);
    assert.throws(() => getSVGDimensions('<svg><rect></svg>'), /Invalid SVG document/);
    assert.throws(() => getSVGDimensions('<svg viewBox="0 0 100"/>'), /viewBox/);
  });

  it('scales a fixed-size root without a viewBox', () => {
    const actual = render(rectangle, { assumePt: true, viewportOverride });
    const expected = render('<svg width="200" height="100" viewBox="0 0 100 50">' +
      '<rect width="100" height="50"/></svg>', { assumePt: true });
    assert.equal(actual, expected);
    assert.equal(render(rectangle, { assumePt: true, width: 200, height: 100 }),
      render(rectangle, { assumePt: true }));
  });

  it('keeps the existing viewBox, position and aspect ratio', () => {
    const attributes = 'x="7" y="3" viewBox="10 20 100 50" preserveAspectRatio="none"';
    const content = '<rect x="10" y="20" width="100" height="50"/>';
    const actual = render(`<svg width="100" height="50" ${attributes}>${content}</svg>`, {
      assumePt: true, viewportOverride: { width: 200, height: 150 }
    });
    const expected = render(`<svg width="200" height="150" ${attributes}>${content}</svg>`, { assumePt: true });
    assert.equal(actual, expected);
    assert.match(actual, /^2 0 0 3 -13 -57 cm$/m);
  });

  it('uses PDF points and gives the override precedence over the initial viewport', () => {
    const actual = render(rectangle, { width: 50, height: 80, preserveAspectRatio: 'none', viewportOverride });
    assert.match(actual, /^0\.75 0 0 0\.75 0 0 cm$/m);
    assert.match(actual, /^2\.666667 0 0 2\.666667 0 0 cm$/m);
  });

  it('uses the target dimension when an axis has no source dimension', () => {
    const actual = render('<svg width="100" preserveAspectRatio="none"><rect width="100" height="50"/></svg>', {
      assumePt: true, viewportOverride
    });
    assert.match(actual, /^2 0 0 1 0 0 cm$/m);
  });

  it('resolves source length units when resizing without a viewBox', () => {
    const svg = '<svg width="1in" height="36pt"><rect width="96" height="48"/></svg>';
    assert.deepEqual(getSVGDimensions(svg), { width: '1in', height: '36pt' });
    const actual = render(svg, { viewportOverride: { width: 144, height: 72 } });
    assert.match(actual, /^2 0 0 2 0 0 cm$/m);
  });

  it('supports node input without modifying it or resizing nested SVGs', () => {
    const content = '<svg width="20" height="10"><rect width="30" height="20"/></svg>';
    const svg = parseXml(`<svg width="100px" height="50px">${content}</svg>`, assert.fail);
    Object.freeze(svg.attributes);
    Object.freeze(svg.childNodes[0].attributes);
    assert.deepEqual(getSVGDimensions(svg), { width: '100px', height: '50px' });
    const expected = render(`<svg width="200" height="100" viewBox="0 0 100 50">${content}</svg>`, { assumePt: true });
    assert.equal(render(svg, { assumePt: true, viewportOverride }), expected);
    assert.match(expected, /^20 10 l$/m);
    assert.deepEqual(getSVGDimensions(svg), { width: '100px', height: '50px' });
  });

  it('rejects invalid override dimensions and skips a zero-sized viewBox', () => {
    assert.throws(() => render(rectangle, { viewportOverride: { width: 200, height: Infinity } }), RangeError);
    assert.throws(() => render(rectangle, { viewportOverride: { width: 0, height: 100 } }), RangeError);
    const actual = render('<svg viewBox="0 0 0 50"><rect width="100" height="50"/></svg>', { viewportOverride });
    assert.doesNotMatch(actual, /^f$/m);
  });
});
