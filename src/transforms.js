import { StringParser } from './string-parser.js'

export function multiplyMatrix() {
  function multiply(a, b) {
    return [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3],
    a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
  }
  let result = arguments[0];
  for (let i = 1; i < arguments.length; i++) {
    result = multiply(result, arguments[i]);
  }
  return result;
}

export function transformPoint(p, m) {
  return [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]];
}

export function inverseMatrix(m) {
  let dt = m[0] * m[3] - m[1] * m[2];
  return [m[3] / dt, -m[1] / dt, -m[2] / dt, m[0] / dt, (m[2] * m[5] - m[3] * m[4]) / dt, (m[1] * m[4] - m[0] * m[5]) / dt];
}

export function validateMatrix(m) {
  let m0 = validateNumber(m[0]), m1 = validateNumber(m[1]), m2 = validateNumber(m[2]),
    m3 = validateNumber(m[3]), m4 = validateNumber(m[4]), m5 = validateNumber(m[5]);
  if (isNotEqual(m0 * m3 - m1 * m2, 0)) {
    return [m0, m1, m2, m3, m4, m5];
  }
}

export function isEqual(number, ref) {
  return Math.abs(number - ref) < 1e-10;
}

export function isNotEqual(number, ref) {
  return Math.abs(number - ref) >= 1e-10;
}

export function validateNumber(n) {
  return n > -1e21 && n < 1e21 ? Math.round(n * 1e6) / 1e6 : 0;
}

export function parseTransform(v) {
  let parser = new StringParser((v || '').trim()), result = [1, 0, 0, 1, 0, 0], temp;
  while (temp = parser.match(/^([A-Za-z][A-Za-z0-9]*)\s*[(]([^(]+)[)]/, true)) {
    const func = temp[1];
    parser.matchSeparator();
    if (func.toLowerCase() === 'translate3d') {
      const args = temp[2].split(',');
      if (args.length !== 3) {
        return;
      }
      const [x, y, z] = args.map(arg => {
        const coordinate = new StringParser(arg.trim());
        const number = coordinate.matchNumber();
        coordinate.match(/^px/i);
        return coordinate.matchAll() ? NaN : Number(number);
      });
      if (!Number.isFinite(x) || !Number.isFinite(y) || z !== 0) {
        return;
      }
      result = multiplyMatrix(result, [1, 0, 0, 1, x, y]);
      continue;
    }
    const args = temp[2].trim(), isTranslate = func === 'translate';
    let nums = [], parser2 = new StringParser(args), temp2;
    while (temp2 = parser2.matchNumber()) {
      nums.push(Number(temp2));
      if (isTranslate) { parser2.match(/^px/i); }
      if (!parser2.matchSeparator() && isTranslate) { break; }
    }
    if (isTranslate && (args.endsWith(',') || parser2.matchAll() || !nums.every(Number.isFinite))) {
      return;
    }
    if (func === 'matrix' && nums.length === 6) {
      result = multiplyMatrix(result, [nums[0], nums[1], nums[2], nums[3], nums[4], nums[5]]);
    } else if (func === 'translate' && nums.length === 2) {
      result = multiplyMatrix(result, [1, 0, 0, 1, nums[0], nums[1]]);
    } else if (func === 'translate' && nums.length === 1) {
      result = multiplyMatrix(result, [1, 0, 0, 1, nums[0], 0]);
    } else if (func === 'scale' && nums.length === 2) {
      result = multiplyMatrix(result, [nums[0], 0, 0, nums[1], 0, 0]);
    } else if (func === 'scale' && nums.length === 1) {
      result = multiplyMatrix(result, [nums[0], 0, 0, nums[0], 0, 0]);
    } else if (func === 'rotate' && nums.length === 3) {
      let a = nums[0] * Math.PI / 180;
      result = multiplyMatrix(result, [1, 0, 0, 1, nums[1], nums[2]], [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0], [1, 0, 0, 1, -nums[1], -nums[2]]);
    } else if (func === 'rotate' && nums.length === 1) {
      let a = nums[0] * Math.PI / 180;
      result = multiplyMatrix(result, [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0]);
    } else if (func === 'skewX' && nums.length === 1) {
      let a = nums[0] * Math.PI / 180;
      result = multiplyMatrix(result, [1, 0, Math.tan(a), 1, 0, 0]);
    } else if (func === 'skewY' && nums.length === 1) {
      let a = nums[0] * Math.PI / 180;
      result = multiplyMatrix(result, [1, Math.tan(a), 0, 1, 0, 0]);
    } else {
      return;
    }
  }
  if (parser.matchAll()) {
    return;
  }
  return result;
}

export function parseAspectRatio(aspectRatio, availWidth, availHeight, elemWidth, elemHeight, initAlign) {
  let temp = (aspectRatio || '').trim().match(/^(none)$|^x(Min|Mid|Max)Y(Min|Mid|Max)(?:\s+(meet|slice))?$/) || [],
    ratioType = temp[1] || temp[4] || 'meet',
    xAlign = temp[2] || 'Mid',
    yAlign = temp[3] || 'Mid',
    scaleX = availWidth / elemWidth,
    scaleY = availHeight / elemHeight,
    dx = { 'Min': 0, 'Mid': 0.5, 'Max': 1 }[xAlign] - (initAlign || 0),
    dy = { 'Min': 0, 'Mid': 0.5, 'Max': 1 }[yAlign] - (initAlign || 0);
  if (ratioType === 'slice') {
    scaleY = scaleX = Math.max(scaleX, scaleY);
  } else if (ratioType === 'meet') {
    scaleY = scaleX = Math.min(scaleX, scaleY);
  }
  return [scaleX, 0, 0, scaleY, dx * (availWidth - elemWidth * scaleX), dy * (availHeight - elemHeight * scaleY)];
}
