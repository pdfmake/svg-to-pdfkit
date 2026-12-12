import { parseXml } from './xml.js'

export function getSVGDimensions(svg) {
  if (typeof svg === 'string' || svg instanceof String) {
    svg = parseXml(String(svg), message => {
      throw new Error('Invalid SVG document (' + message + ')');
    });
  }
  if (!svg || svg.nodeName !== 'svg' || typeof svg.getAttribute !== 'function') {
    throw new Error('Invalid SVG document (expected <svg>)');
  }

  let width = readDimension(svg.getAttribute('width'));
  let height = readDimension(svg.getAttribute('height'));
  const viewBox = svg.getAttribute('viewBox');
  if ((width === undefined || height === undefined) && typeof viewBox === 'string') {
    const parts = viewBox.trim().split(/[,\s]+/);
    if (parts.length !== 4) {
      throw new Error("Unexpected SVG viewBox format, expected 4 entries: '" + viewBox + "'");
    }
    if (width === undefined) {
      width = readDimension(parts[2]);
    }
    if (height === undefined) {
      height = readDimension(parts[3]);
    }
  }

  return { width, height };
}

function readDimension(value) {
  if (typeof value === 'string' && !Number.isNaN(parseFloat(value))) {
    return value.trim();
  }

  return undefined;
}
