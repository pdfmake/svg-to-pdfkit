import { createColorResolver } from './colors.js'
import { createSvgBaseElements } from './elements/base.js'
import { createSvgContainerElements } from './elements/containers.js'
import { createSvgImageElement } from './elements/image.js'
import { createSvgMaskElements } from './elements/masks.js'
import { createSvgPaintElements } from './elements/paint.js'
import { createSvgShapeElements } from './elements/shapes.js'
import { createSvgTextElements } from './elements/text.js'
import { createDefaultFontCallback } from './fonts.js'
import { createSvgShape } from './path.js'
import { createPdfWriter } from './pdf-writer.js'
import { createProperties } from './properties.js'
import { createReferenceResolver } from './references.js'
import { parseStyleSheet } from './styles.js'
import { inverseMatrix } from './transforms.js'
import { parseXml } from './xml.js'

export { getSVGDimensions } from './dimensions.js'

export function SVGtoPDF(doc, svg, x, y, options) {
  options = options || {};

  const viewportOverride = options.viewportOverride;
  if (viewportOverride !== undefined && (
    !viewportOverride || !Number.isFinite(viewportOverride.width) || viewportOverride.width <= 0 ||
    !Number.isFinite(viewportOverride.height) || viewportOverride.height <= 0
  )) {
    throw new RangeError('SVGtoPDF: viewportOverride requires positive, finite width and height');
  }

  const useCmyk = options.cmyk === true;
  const pdfWriter = createPdfWriter(doc, useCmyk);
  const { docFillColor, docAppendLinks, getGlobalMatrix } = pdfWriter;

  const colorResolver = createColorResolver(doc, useCmyk);
  const { defaultColors: DefaultColors, setColorCallback } = colorResolver;
  const properties = createProperties(DefaultColors);

  function getPageBBox() {
    return new SvgShape().M(0, 0).L(doc.page.width, 0).L(doc.page.width, doc.page.height).L(0, doc.page.height)
      .transform(inverseMatrix(getGlobalMatrix())).getBoundingBox();
  }
  function createSVGElement(obj, inherits) {
    switch (obj.nodeName) {
      case 'use': return new SvgElemUse(obj, inherits);
      case 'symbol': return new SvgElemSymbol(obj, inherits);
      case 'g': return new SvgElemGroup(obj, inherits);
      case 'a': return new SvgElemLink(obj, inherits);
      case 'svg': return new SvgElemSvg(obj, inherits);
      case 'image': return new SvgElemImage(obj, inherits);
      case 'rect': return new SvgElemRect(obj, inherits);
      case 'circle': return new SvgElemCircle(obj, inherits);
      case 'ellipse': return new SvgElemEllipse(obj, inherits);
      case 'line': return new SvgElemLine(obj, inherits);
      case 'polyline': return new SvgElemPolyline(obj, inherits);
      case 'polygon': return new SvgElemPolygon(obj, inherits);
      case 'path': return new SvgElemPath(obj, inherits);
      case 'text': return new SvgElemText(obj, inherits);
      case 'tspan': return new SvgElemTspan(obj, inherits);
      case 'textPath': return new SvgElemTextPath(obj, inherits);
      case '#text': case '#cdata-section': return new SvgElemTextNode(obj, inherits);
      default: return new SvgElem(obj, inherits);
    }
  }

  var pxToPt = options.assumePt ? 1 : (72 / 96), // 1px = 72/96pt, but only if assumePt is false
    viewportWidth = (options.width || doc.page.width) / pxToPt,
    viewportHeight = (options.height || doc.page.height) / pxToPt,
    preserveAspectRatio = options.preserveAspectRatio || null, // default to null so that the attr can override if not passed
    useCSS = options.useCSS && typeof SVGElement !== 'undefined' && svg instanceof SVGElement && typeof getComputedStyle === 'function',
    warningCallback = options.warningCallback,
    fontCallback = options.fontCallback,
    imageCallback = options.imageCallback,
    colorCallback = options.colorCallback,
    documentCallback = options.documentCallback,
    precision = Math.ceil(Math.max(1, options.precision)) || 3;

  if (typeof warningCallback !== 'function') {
    warningCallback = function (...args) {
      if (typeof console !== 'undefined' && typeof console.warn === 'function') { console.warn(...args); }
    };
  }

  const SvgShape = createSvgShape(precision, warningCallback);

  if (typeof fontCallback !== 'function') {
    fontCallback = createDefaultFontCallback(doc);
  }

  if (typeof imageCallback !== 'function') {
    imageCallback = function (link) {
      return link.replace(/\s+/g, '');
    };
  }

  setColorCallback(colorCallback);

  if (typeof documentCallback !== 'function') {
    documentCallback = null;
  }

  if (typeof svg === 'string') {
    svg = parseXml(svg, warningCallback);
  }

  if (!svg) {
    warningCallback('SVGtoPDF: the input does not look like a valid SVG');
    return;
  }

  const resolveReference = createReferenceResolver(svg, documentCallback, warningCallback);
  const styles = svg.getElementsByTagName('style');
  let styleRules = [];
  for (let i = 0; i < styles.length; i++) {
    styleRules = styleRules.concat(parseStyleSheet(styles[i].textContent));
  }

  const { SvgElem, SvgElemStylable, SvgElemHasChildren } = createSvgBaseElements({
    doc, root: svg, SvgShape, colorResolver, properties, createSVGElement,
    getElementConstructors: () => elementConstructors, resolveReference, styleRules, useCSS, viewportWidth, viewportHeight
  });
  const { SvgElemClipPath, SvgElemMask } = createSvgMaskElements({
    doc, pdfWriter, SvgElemHasChildren, getPageBBox
  });
  const { SvgElemPattern, SvgElemGradient } = createSvgPaintElements({
    doc, pdfWriter, colorResolver, SvgElem, SvgElemHasChildren, warningCallback
  });
  const { SvgElemRect, SvgElemCircle, SvgElemEllipse, SvgElemLine, SvgElemPolyline, SvgElemPolygon, SvgElemPath } = createSvgShapeElements({
    doc, pdfWriter, SvgElemStylable, SvgElemHasChildren, SvgShape, defaultColors: DefaultColors, warningCallback, getPageBBox
  });
  const { SvgElemText, SvgElemTspan, SvgElemTextPath, SvgElemTextNode } = createSvgTextElements({
    doc, pdfWriter, SvgElemStylable, SvgElemPath, SvgShape, fontCallback, warningCallback, getPageBBox
  });
  const { SvgElemUse, SvgElemSymbol, SvgElemGroup, SvgElemLink, SvgElemSvg } = createSvgContainerElements({
    doc, pdfWriter, createSVGElement, SvgElemHasChildren, SvgElemTspan, SvgShape,
    getPageBBox, viewportWidth, viewportHeight, preserveAspectRatio, root: svg, viewportOverride, pxToPt
  });
  const SvgElemImage = createSvgImageElement({
    doc, SvgElemStylable, SvgShape, imageCallback, warningCallback, docFillColor, defaultColors: DefaultColors
  });

  const elementConstructors = { SvgElemUse, SvgElemClipPath, SvgElemMask, SvgElemGradient, SvgElemPattern };

  let elem = createSVGElement(svg, null);
  if (typeof elem.drawInDocument === 'function') {
    if (options.useCSS && !useCSS) {
      warningCallback('SVGtoPDF: useCSS option can only be used for SVG *elements* in compatible browsers');
    }
    let savedFillColor = doc._fillColor;
    doc.save().translate(x || 0, y || 0).scale(pxToPt);
    elem.drawInDocument();
    docAppendLinks();
    doc.restore();
    doc._fillColor = savedFillColor;
  } else {
    warningCallback('SVGtoPDF: this element can\'t be rendered directly: ' + svg.nodeName);
  }

}
