import { StringParser } from '../string-parser.js'
import { getStyle, parseStyleAttr } from '../styles.js'
import { isEqual, multiplyMatrix, parseTransform } from '../transforms.js'

const MAX_USE_EXPANSION_ELEMENTS = 20000;
const MAX_USE_DEPTH = 64;

export function createSvgBaseElements({
  doc, root, SvgShape, colorResolver, properties, createSVGElement, getElementConstructors, resolveReference,
  styleRules, useCSS, viewportWidth, viewportHeight
}) {
  const { defaultColors, parseColor, opacityToColor } = colorResolver;
  const CenterTransformOrigin = ['50%', '50%'];
  let useExpansionElements = 0;

  function SvgElem(obj, inherits) {
    const { SvgElemUse, SvgElemGradient, SvgElemPattern } = getElementConstructors();
    // Bound both the size and depth of trees expanded through <use> references.
    this.useDepth = inherits ? inherits.useDepth + (inherits instanceof SvgElemUse ? 1 : 0) : 0;
    if (this.useDepth > MAX_USE_DEPTH) {
      throw new Error('SVGtoPDF: <use> reference depth limit exceeded (' + MAX_USE_DEPTH + ')');
    }
    if (this.useDepth && ++useExpansionElements > MAX_USE_EXPANSION_ELEMENTS) {
      throw new Error('SVGtoPDF: <use> expansion limit exceeded (' + MAX_USE_EXPANSION_ELEMENTS + ' elements)');
    }
    let styleCache = Object.create(null);
    let childrenCache = null;
    this.name = obj.nodeName;
    this.isOuterElement = obj === root || !obj.parentNode;
    this.inherits = inherits || (!this.isOuterElement ? createSVGElement(obj.parentNode, null) : null);
    this.stack = (this.inherits ? this.inherits.stack.concat(obj) : [obj]);
    this.style = parseStyleAttr(typeof obj.getAttribute === 'function' && obj.getAttribute('style'));
    this.css = useCSS ? getComputedStyle(obj) : getStyle(obj, styleRules);
    this.allowedChildren = [];
    this.attr = function (key) {
      if (typeof obj.getAttribute === 'function') {
        return obj.getAttribute(key);
      }
    };
    this.resolveUrl = function (value) {
      return resolveReference(value, this.stack);
    };
    this.computeUnits = function (value, unit, percent, isFontSize) {
      if (unit === '%') {
        return parseFloat(value) / 100 * (isFontSize || percent != null ? percent : this.getViewport());
      } else if (unit === 'ex' || unit === 'em') {
        return value * { 'em': 1, 'ex': 0.5 }[unit] * (isFontSize ? percent : this.get('font-size'));
      } else {
        return value * { '': 1, 'px': 1, 'pt': 96 / 72, 'cm': 96 / 2.54, 'mm': 96 / 25.4, 'in': 96, 'pc': 96 / 6 }[unit];
      }
    };
    this.computeLength = function (value, percent, initial, isFontSize) {
      let parser = new StringParser((value || '').trim()), temp1, temp2;
      if (typeof (temp1 = parser.matchNumber()) === 'string' && typeof (temp2 = parser.matchLengthUnit()) === 'string' && !parser.matchAll()) {
        return this.computeUnits(temp1, temp2, percent, isFontSize);
      }
      return initial;
    };
    this.computeLengthList = function (value, percent, strict) {
      let parser = new StringParser((value || '').trim()), result = [], temp1, temp2;
      while (typeof (temp1 = parser.matchNumber()) === 'string' && typeof (temp2 = parser.matchLengthUnit()) === 'string') {
        result.push(this.computeUnits(temp1, temp2, percent));
        parser.matchSeparator();
      }
      if (strict && parser.matchAll()) { return; }
      return result;
    };
    this.getLength = function (key, percent, initial) {
      return this.computeLength(this.attr(key), percent, initial);
    };
    this.getLengthList = function (key, percent) {
      return this.computeLengthList(this.attr(key), percent);
    };
    this.getUrl = function (key) {
      return this.resolveUrl(this.attr(key))
    };
    this.getNumberList = function (key) {
      let parser = new StringParser((this.attr(key) || '').trim()), result = [], temp;
      while (temp = parser.matchNumber()) {
        result.push(Number(temp));
        parser.matchSeparator();
      }
      result.error = parser.matchAll();
      return result;
    }
    this.getViewbox = function (key, initial) {
      let viewBox = this.getNumberList(key);
      if (viewBox.length === 4 && viewBox[2] >= 0 && viewBox[3] >= 0) { return viewBox; }
      return initial;
    };
    this.getPercent = function (key, initial) {
      let value = this.attr(key);
      let parser = new StringParser((value || '').trim()), temp1, temp2;
      let number = parser.matchNumber();
      if (!number) { return initial; }
      if (parser.match('%')) { number *= 0.01; }
      if (parser.matchAll()) { return initial; }
      return Math.max(0, Math.min(1, number));
    };
    this.chooseValue = function (args) {
      for (let i = 0; i < arguments.length; i++) {
        if (arguments[i] != null && arguments[i] === arguments[i]) { return arguments[i]; }
      }
      return arguments[arguments.length - 1];
    };
    this.get = function (key) {
      if (styleCache[key] !== undefined) { return styleCache[key]; }
      let keyInfo = properties[key] || {}, value, result;
      // browser-computed styles already reflect the cascade
      const cssValue = key !== 'transform' ? this.css[keyInfo.css || key] : undefined;
      for (let i = 0; i < 3; i++) {
        switch (i) {
          case 0:
            value = useCSS ? cssValue : this.style[key];
            break;
          case 1:
            value = useCSS ? this.style[key] : cssValue;
            break;
          case 2:
            value = this.attr(key);
            break;
        }
        if (value === 'inherit' && key !== 'transform-origin') {
          result = (this.inherits ? this.inherits.get(key) : keyInfo.initial);
          if (result != null) { return styleCache[key] = result; }
        }
        if (keyInfo.values != null) {
          result = keyInfo.values[value];
          if (result != null) { return styleCache[key] = result; }
        }
        if (value != null) {
          let parsed;
          switch (key) {
            case 'font-size':
              result = this.computeLength(value, this.inherits ? this.inherits.get(key) : keyInfo.initial, undefined, true);
              break;
            case 'baseline-shift':
              result = this.computeLength(value, this.get('font-size'));
              break;
            case 'font-family':
              result = value || undefined;
              break;
            case 'opacity': case 'stroke-opacity': case 'fill-opacity': case 'stop-opacity':
              parsed = parseFloat(value);
              if (!isNaN(parsed)) {
                result = Math.max(0, Math.min(1, parsed));
              }
              break;
            case 'mask-type': {
              const maskType = value.trim().toLowerCase();
              if (maskType === 'alpha') {
                result = 'Alpha';
              } else if (maskType === 'luminance' || maskType === 'initial' || maskType === 'unset') {
                result = 'Luminosity';
              }
              break;
            }
            case 'transform':
              result = parseTransform(value);
              break;
            case 'transform-origin': {
              value = value.trim().toLowerCase();
              if (value === 'inherit') {
                result = this.inherits ? this.inherits.get(key) : CenterTransformOrigin;
                break;
              }
              if (value === 'initial' || value === 'unset') {
                result = CenterTransformOrigin;
                break;
              }
              let [x, y = 'center', z, extra] = value.split(/\s+/);
              if (extra !== undefined) { break; }
              // A length on the z axis is valid but has no effect on a 2D transform.
              if (z !== undefined && (z.endsWith('%') || !Number.isFinite(this.computeLength(z, 1)))) { break; }
              if (/^(top|bottom|center)$/.test(x) && /^(left|right|center)$/.test(y)) {
                [x, y] = [y, x];
              }
              const offsets = { left: '0%', top: '0%', center: '50%', right: '100%', bottom: '100%' };
              x = x.replace(/^(left|center|right)$/, keyword => offsets[keyword]);
              y = y.replace(/^(top|center|bottom)$/, keyword => offsets[keyword]);
              const lengthX = this.computeLength(x, 1), lengthY = this.computeLength(y, 1);
              if (Number.isFinite(lengthX) && Number.isFinite(lengthY)) {
                result = [x.endsWith('%') ? x : lengthX, y.endsWith('%') ? y : lengthY];
              }
              break;
            }
            case 'stroke-dasharray':
              if (value === 'none') {
                result = [];
              } else if (parsed = this.computeLengthList(value, this.getViewport(), true)) {
                let sum = 0, error = false;
                for (let j = 0; j < parsed.length; j++) {
                  if (parsed[j] < 0) { error = true; }
                  sum += parsed[j];
                }
                if (!error) {
                  if (parsed.length % 2 === 1) {
                    parsed = parsed.concat(parsed);
                  }
                  result = (sum === 0 ? [] : parsed);
                }
              }
              break;
            case 'color':
              if (value === 'none' || value === 'transparent') {
                result = 'none';
              } else {
                result = parseColor(value);
              }
              break;
            case 'fill': case 'stroke':
              if (value === 'none' || value === 'transparent') {
                result = 'none';
              } else if (value === 'currentColor') {
                result = this.get('color');
              } else if (parsed = parseColor(value)) {
                return parsed;
              } else if (parsed = value.match(/^(url\([^)]*\)|\S+)(?:\s+([\s\S]*))?$/)) {
                let object = this.resolveUrl(parsed[1]),
                  fallbackColor = parseColor(parsed[2]);
                if (object == null) {
                  result = fallbackColor;
                } else if (object.nodeName === 'linearGradient' || object.nodeName === 'radialGradient') {
                  result = new SvgElemGradient(object, null, fallbackColor);
                } else if (object.nodeName === 'pattern') {
                  result = new SvgElemPattern(object, null, fallbackColor);
                } else {
                  result = fallbackColor;
                }
              }
              break;
            case 'stop-color':
              if (value === 'none' || value === 'transparent') {
                result = 'none';
              } else if (value === 'currentColor') {
                result = this.get('color');
              } else {
                result = parseColor(value);
              }
              break;
            case 'marker-start': case 'marker-mid': case 'marker-end': case 'clip-path': case 'mask':
              if (value === 'none') {
                result = 'none';
              } else {
                result = this.resolveUrl(value);
              }
              break;
            case 'stroke-width':
              parsed = this.computeLength(value, this.getViewport());
              if (parsed != null && parsed >= 0) {
                result = parsed;
              }
              break;
            case 'stroke-miterlimit':
              parsed = parseFloat(value);
              if (parsed != null && parsed >= 1) {
                result = parsed;
              }
              break;
            case 'word-spacing': case 'letter-spacing':
              result = this.computeLength(value, this.getViewport());
              break;
            case 'stroke-dashoffset':
              result = this.computeLength(value, this.getViewport());
              break;
          }
          if (result != null) { return styleCache[key] = result; }
        }
      }
      // The outer SVG uses the CSS initial origin. Descendants default to (0, 0).
      if (key === 'transform-origin' && this.name === 'svg' && this.isOuterElement) {
        return styleCache[key] = CenterTransformOrigin;
      }
      return styleCache[key] = (keyInfo.inherit && this.inherits ? this.inherits.get(key) : keyInfo.initial);
    };
    this.getChildren = function () {
      if (childrenCache != null) { return childrenCache; }
      let children = [];
      for (let i = 0; i < obj.childNodes.length; i++) {
        let child = obj.childNodes[i];
        if (!child.error && this.allowedChildren.indexOf(child.nodeName) !== -1) {
          children.push(createSVGElement(child, this));
        }
      }
      return childrenCache = children;
    };
    this.getParentVWidth = function () {
      return (this.inherits ? this.inherits.getVWidth() : viewportWidth);
    };
    this.getParentVHeight = function () {
      return (this.inherits ? this.inherits.getVHeight() : viewportHeight);
    };
    this.getParentViewport = function () {
      return Math.sqrt(0.5 * this.getParentVWidth() * this.getParentVWidth() + 0.5 * this.getParentVHeight() * this.getParentVHeight());
    };
    this.getVWidth = function () {
      return this.getParentVWidth();
    };
    this.getVHeight = function () {
      return this.getParentVHeight();
    };
    this.getViewport = function () {
      return Math.sqrt(0.5 * this.getVWidth() * this.getVWidth() + 0.5 * this.getVHeight() * this.getVHeight());
    };
    this.getBoundingBox = function () {
      let shape = this.getBoundingShape();
      return shape.getBoundingBox();
    };
  }

  function SvgElemStylable(obj, inherits) {
    SvgElem.call(this, obj, inherits);
    const { SvgElemClipPath, SvgElemMask, SvgElemGradient, SvgElemPattern } = getElementConstructors();
    this.getLocalTransform = function (width, height) {
      const matrix = this.get('transform');
      if (matrix[0] === 1 && matrix[1] === 0 && matrix[2] === 0 && matrix[3] === 1) { return matrix; }
      const [originX, originY] = this.get('transform-origin');
      if (originX === 0 && originY === 0) { return matrix; }
      const x = typeof originX === 'number' ? originX : this.computeLength(originX, width === undefined ? this.getVWidth() : width);
      const y = typeof originY === 'number' ? originY : this.computeLength(originY, height === undefined ? this.getVHeight() : height);
      return multiplyMatrix([1, 0, 0, 1, x, y], matrix, [1, 0, 0, 1, -x, -y]);
    };
    this.getTransformation = this.getLocalTransform;
    this.transform = function () {
      doc.transform.apply(doc, this.getTransformation());
    };
    this.clip = function () {
      if (this.get('clip-path') !== 'none') {
        let clipPath = new SvgElemClipPath(this.get('clip-path'), null);
        clipPath.useMask((clipPath.attr('clipPathUnits') === 'objectBoundingBox') ? this.getBoundingBox() : null);
        return true;
      }
    };
    this.mask = function () {
      if (this.get('mask') !== 'none') {
        let mask = new SvgElemMask(this.get('mask'), null);
        mask.useMask(this.getBoundingBox(), this.getVWidth(), this.getVHeight());
        return true;
      }
    };
    this.getFill = function (isClip, isMask) {
      let opacity = this.get('opacity'),
        fill = this.get('fill'),
        fillOpacity = this.get('fill-opacity');
      if (isClip) { return defaultColors.white; }
      if (fill !== 'none' && opacity && fillOpacity) {
        if (fill instanceof SvgElemGradient || fill instanceof SvgElemPattern) {
          return fill.getPaint(this.getBoundingBox(), fillOpacity * opacity, isClip, isMask);
        }
        return opacityToColor(fill, fillOpacity * opacity, isMask);
      }
    };
    this.getStroke = function (isClip, isMask) {
      let opacity = this.get('opacity'),
        stroke = this.get('stroke'),
        strokeOpacity = this.get('stroke-opacity');
      if (isClip || isEqual(this.get('stroke-width'), 0)) { return; }
      if (stroke !== 'none' && opacity && strokeOpacity) {
        if (stroke instanceof SvgElemGradient || stroke instanceof SvgElemPattern) {
          return stroke.getPaint(this.getBoundingBox(), strokeOpacity * opacity, isClip, isMask);
        }
        return opacityToColor(stroke, strokeOpacity * opacity, isMask);
      }
    };
  }

  function SvgElemHasChildren(obj, inherits) {
    SvgElemStylable.call(this, obj, inherits);
    this.allowedChildren = ['use', 'g', 'a', 'svg', 'image', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'path', 'text'];
    this.getBoundingShape = function () {
      let shape = new SvgShape(),
        children = this.getChildren();
      for (let i = 0; i < children.length; i++) {
        if (children[i].get('display') !== 'none') {
          if (typeof children[i].getBoundingShape === 'function') {
            let childShape = children[i].getBoundingShape().clone();
            if (typeof children[i].getTransformation === 'function') {
              childShape.transform(children[i].getTransformation());
            }
            shape.mergeShape(childShape);
          }
        }
      }
      return shape;
    };
    this.drawChildren = function (isClip, isMask) {
      let children = this.getChildren();
      for (let i = 0; i < children.length; i++) {
        if (children[i].get('display') !== 'none') {
          if (typeof children[i].drawInDocument === 'function') {
            children[i].drawInDocument(isClip, isMask);
          }
        }
      }
    };
  }

  return { SvgElem, SvgElemStylable, SvgElemHasChildren };
}
