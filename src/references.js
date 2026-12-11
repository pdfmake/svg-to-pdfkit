import { parseXml } from './xml.js'

function isArrayLike(v) {
  return typeof v === 'object' && v !== null && typeof v.length === 'number';
}

export function createReferenceResolver(svg, documentCallback, warningCallback) {
  const documentCache = {};

  return function resolveReference(value, stack) {
    let temp = (value || '').match(/^\s*(?:url\("(.*)#(.*)"\)|url\('(.*)#(.*)'\)|url\((.*)#(.*)\)|(.*)#(.*))\s*$/) || [];
    let file = temp[1] || temp[3] || temp[5] || temp[7],
      id = temp[2] || temp[4] || temp[6] || temp[8];
    if (id) {
      if (!file) {
        let svgObj = svg.getElementById(id);
        if (svgObj) {
          if (stack.indexOf(svgObj) === -1) {
            return svgObj;
          } else {
            warningCallback('SVGtoPDF: loop of circular references for id "' + id + '"');
            return;
          }
        }
      }
      if (documentCallback) {
        let svgs = documentCache[file];
        if (!svgs) {
          svgs = documentCallback(file);
          if (!isArrayLike(svgs)) { svgs = [svgs]; }
          for (let i = 0; i < svgs.length; i++) {
            if (typeof svgs[i] === 'string') { svgs[i] = parseXml(svgs[i], warningCallback); }
          }
          documentCache[file] = svgs;
        }
        for (let i = 0; i < svgs.length; i++) {
          let svgObj = svgs[i].getElementById(id);
          if (svgObj) {
            if (stack.indexOf(svgObj) === -1) {
              return svgObj;
            } else {
              warningCallback('SVGtoPDF: loop of circular references for id "' + file + '#' + id + '"');
              return;
            }
          }
        }
      }
    }
  };
}
