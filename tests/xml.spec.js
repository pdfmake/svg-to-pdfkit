import assert from 'node:assert/strict'
import { parseXml } from '../src/xml.js'

describe('parseXml', () => {
  it('skips a DOCTYPE with an internal DTD subset', () => {
    const svg = '<!DOCTYPE svg [<!ELEMENT svg (text)><!ELEMENT text (#PCDATA)><!-- ]> -->]>' +
      '<svg><text>Hello</text></svg>';

    const root = parseXml(svg, assert.fail);

    assert.equal(root.nodeName, 'svg');
    assert.equal(root.textContent, 'Hello');
  });
});
