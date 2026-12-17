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
});
