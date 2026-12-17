import assert from 'node:assert/strict'
import { createColorResolver } from '../src/colors.js'

describe('parseColor', () => {
  const { parseColor } = createColorResolver({}, false);

  it('parses rgb()', () => {
    assert.deepEqual(parseColor('rgb(10,20,30)'), [[10, 20, 30], 1]);
  });

  it('parses rgba()', () => {
    assert.deepEqual(parseColor('rgba(10,20,30,0.3)'), [[10, 20, 30], 0.3]);
  });

  it('parses hsl()', () => {
    assert.deepEqual(parseColor('hsl(122, 57%, 35%)'), [[38, 140, 42], 1]);
  });

  it('parses hsla()', () => {
    assert.deepEqual(parseColor('hsla(122, 57%, 35%, 0.4)'), [[38, 140, 42], 0.4]);
  });

  it('preserves fractional values in HSL colors', () => {
    assert.deepEqual(parseColor('hsl(120.9,100%,50%)'), [[0, 255, 4], 1]);
    assert.deepEqual(parseColor('hsla(120,100%,50.5%,0.375)'), [[3, 255, 3], 0.375]);
  });

  it('parses short and long hex colors with alpha', () => {
    assert.deepEqual(parseColor('#1a2c'), [[17, 170, 34], 12 / 15]);
    assert.deepEqual(parseColor('#12a03480'), [[18, 160, 52], 128 / 255]);
  });

  it('matches named colors case-insensitively', () => {
    assert.deepEqual(parseColor('ReBeccAPurple'), [[102, 51, 153], 1]);
  });

  it('converts named colors to CMYK when requested', () => {
    const cmykResolver = createColorResolver({}, true);
    assert.deepEqual(cmykResolver.parseColor('red'), [[0, 100, 100, 0], 1]);
  });
});
