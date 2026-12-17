import assert from 'node:assert/strict'
import { parseTransform } from '../src/transforms.js'

describe('parseTransform', () => {
  it('accepts px coordinates in 2D translate()', () => {
    assert.deepEqual(parseTransform('translate(12.5px, -4px)'), [1, 0, 0, 1, 12.5, -4]);
    assert.deepEqual(parseTransform('translate(12px)'), [1, 0, 0, 1, 12, 0]);
    assert.equal(parseTransform('translate(12%, 4px)'), undefined);
  });

  it('composes a planar translate3d() with a 2D transform', () => {
    assert.deepEqual(parseTransform('scale(2) translate3d(12px, -4px, 0)'), [2, 0, 0, 2, 24, -8]);
  });

  it('rejects translate3d() with a nonzero z coordinate', () => {
    assert.equal(parseTransform('translate3d(12px, -4px, 1px)'), undefined);
  });
});
