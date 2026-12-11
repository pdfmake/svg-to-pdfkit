import { isEqual, multiplyMatrix, validateNumber } from './transforms.js'

export function createPdfWriter(doc, useCmyk) {
  const groupStack = [];
  const links = [];

  function docBeginGroup(bbox, isSoftMask) {
    let group = new (function PDFGroup() { })();
    group.name = 'G' + (doc._groupCount = (doc._groupCount || 0) + 1);
    group.resources = doc.ref();
    group.xobj = doc.ref({
      Type: 'XObject',
      Subtype: 'Form',
      FormType: 1,
      BBox: bbox,
      Group: { S: 'Transparency', CS: useCmyk && !isSoftMask ? 'DeviceCMYK' : 'DeviceRGB', I: true, K: false },
      Resources: group.resources
    });
    group.xobj.write('');
    group.savedMatrix = doc._ctm;
    group.savedPage = doc.page;
    groupStack.push(group);
    doc._ctm = [1, 0, 0, 1, 0, 0];
    doc.page = {
      width: doc.page.width, height: doc.page.height,
      write: function (data) { group.xobj.write(data); },
      fonts: {}, xobjects: {}, ext_gstates: {}, patterns: {}, colorSpaces: {}
    };
    return group;
  }

  function docEndGroup(group) {
    if (group !== groupStack.pop()) {
      throw ('Group not matching');
    }
    if (Object.keys(doc.page.fonts).length) {
      group.resources.data.Font = doc.page.fonts;
    }
    if (Object.keys(doc.page.xobjects).length) {
      group.resources.data.XObject = doc.page.xobjects;
    }
    if (Object.keys(doc.page.ext_gstates).length) {
      group.resources.data.ExtGState = doc.page.ext_gstates;
    }
    if (Object.keys(doc.page.patterns).length) {
      group.resources.data.Pattern = doc.page.patterns;
    }
    if (Object.keys(doc.page.colorSpaces).length) {
      group.resources.data.ColorSpace = doc.page.colorSpaces;
    }
    group.resources.end();
    group.xobj.end();
    doc._ctm = group.savedMatrix;
    doc.page = group.savedPage;
  }

  function docInsertGroup(group, blendMode) {
    if (blendMode && blendMode !== 'Normal') {
      const name = 'BM' + blendMode;
      if (!doc.page.ext_gstates[name]) {
        const state = doc.ref({ Type: 'ExtGState', BM: blendMode });
        state.end();
        doc.page.ext_gstates[name] = state;
      }
      doc.addContent('/' + name + ' gs');
    }
    doc.page.xobjects[group.name] = group.xobj;
    doc.addContent('/' + group.name + ' Do');
  }

  function docApplyMask(group, maskType = 'Luminosity') {
    let name = 'M' + (doc._maskCount = (doc._maskCount || 0) + 1);
    const softMask = { S: maskType, G: group.xobj };
    if (maskType === 'Luminosity') { softMask.BC = [0, 0, 0]; }
    let gstate = doc.ref({
      Type: 'ExtGState', CA: 1, ca: 1, BM: 'Normal',
      SMask: softMask
    });
    gstate.end();
    doc.page.ext_gstates[name] = gstate;
    doc.addContent('/' + name + ' gs');
  }

  function docCreatePattern(group, dx, dy, matrix) {
    let pattern = {
      type: 'PDFPattern',
      group: group,
      dx: dx,
      dy: dy,
      matrix: matrix || [1, 0, 0, 1, 0, 0],
    }
    return pattern;
  }

  function docUsePattern(pattern, stroke) {
    let name = 'P' + (doc._patternCount = (doc._patternCount || 0) + 1);
    let ref = doc.ref({
      Type: 'Pattern', PatternType: 1, PaintType: 1, TilingType: 2,
      BBox: [0, 0, pattern.dx, pattern.dy], XStep: pattern.dx, YStep: pattern.dy,
      Matrix: multiplyMatrix(doc._ctm, pattern.matrix),
      Resources: {
        ProcSet: ['PDF', 'Text', 'ImageB', 'ImageC', 'ImageI'],
        XObject: (function () { let temp = {}; temp[pattern.group.name] = pattern.group.xobj; return temp; })()
      }
    });
    ref.write('/' + pattern.group.name + ' Do');
    ref.end();
    doc.page.patterns[name] = ref;
    if (stroke) {
      doc.addContent('/Pattern CS');
      doc.addContent('/' + name + ' SCN');
    } else {
      doc.addContent('/Pattern cs');
      doc.addContent('/' + name + ' scn');
    }
  }

  function docBeginText(font, size) {
    if (!doc.page.fonts[font.id]) { doc.page.fonts[font.id] = font.ref(); }
    doc.addContent('BT').addContent('/' + font.id + ' ' + size + ' Tf');
  }

  function docSetTextMatrix(a, b, c, d, e, f) {
    doc.addContent(validateNumber(a) + ' ' + validateNumber(b) + ' ' + validateNumber(-c) + ' ' + validateNumber(-d) + ' ' + validateNumber(e) + ' ' + validateNumber(f) + ' Tm');
  }

  function docSetTextMode(fill, stroke) {
    let mode = fill && stroke ? 2 : stroke ? 1 : fill ? 0 : 3;
    doc.addContent(mode + ' Tr');
  }

  function docWriteGlyphs(positions, font) {
    let commands = [];
    let commandStr = '';
    const skew = font.fauxItalic ? -0.25 : 0;

    // Add the given character to the 'TJ' command string.
    function addChar(char) {
      commandStr += char.glyph;
      if (char.kern === 0) return;
      commands.push(`<${commandStr}> ${validateNumber(char.kern)}`);
      commandStr = '';
    }

    // Flush the current TJ command string to the output stream.
    function flush() {
      if (commandStr.length) {
        commands.push(`<${commandStr}> 0`);
        commandStr = '';
      }
      if (commands.length) {
        doc.addContent(`[${commands.join(' ')}] TJ`);
        commands = [];
      }
    }

    for (let i = 0; i < positions.length; i++) {
      const pos = positions[i];

      if (pos.hidden || isEqual(pos.width, 0)) {
        flush();
        continue;
      }

      if (pos.continuous) {
        addChar(pos);
        continue;
      }

      // If this character is non-continuous, flush the command buffer.
      flush();

      // Start a new TJ command after writing a Text Matrix (Tm)
      const cos = Math.cos(pos.rotate);
      const sin = Math.sin(pos.rotate);
      docSetTextMatrix(cos * pos.scale, sin * pos.scale, cos * skew - sin, sin * skew + cos, pos.x, pos.y);
      addChar(pos);
    }

    // Flush any remaining characters in the buffer.
    flush();
  }

  function docEndText() {
    doc.addContent('ET');
  }

  function docFillColor(color) {
    if (color[0].type === 'PDFPattern') {
      doc.fillOpacity(color[1]);
      docUsePattern(color[0], false);
    } else {
      doc.fillColor(color[0], color[1]);
    }
  }

  function docStrokeColor(color) {
    if (color[0].type === 'PDFPattern') {
      doc.strokeOpacity(color[1]);
      docUsePattern(color[0], true);
    } else {
      doc.strokeColor(color[0], color[1]);
    }
  }

  // PDFKit doesn't accept any 0s in the dash array, but that's perfectly
  // valid in SVG. So this function applys a dash array and offset, detecting
  // any 0s in the dash array and updating it and the dash offset as needed to
  // remove the zeros, but preserve the end result.
  //
  // `dashArray` must have an even number of elements
  function docApplyDash(dashArray, dashOffset) {
    let index;
    // Anytime there's a 0 that isn't the first or last element of the array,
    // we can remove it by combining the previous or next value. If it's a
    // dash, then it's a zero-length dash between two spaces, so the dash can
    // be eliminated and spaces combined by summing them, replacing all three
    // values with the sum of the two spaces. If the 0 value is a space, then
    // it's a zero-length space between two dashes, and the dashes can be
    // similarly combined. So first we run that logic iteratively to remove
    // all the 0s from the dash array that aren't the first or last element.
    // Note that because we replace 3 values with one value, this doesn't
    // change the even-ness of the length of dashArray.
    while ((index = dashArray.slice(1, -1).indexOf(0)) !== -1) {
      let actualIndex = index + 1;
      let replacementValue = dashArray[actualIndex - 1] + dashArray[actualIndex + 1];
      dashArray = dashArray
        .slice(0, actualIndex - 1)
        .concat([replacementValue])
        .concat(dashArray.slice(actualIndex + 2));
    }

    // The stroke array only having two elements (a dash value and space
    // value) is a special case.
    if (dashArray.length === 2) {
      if (dashArray[0] === 0) {
        // Regardless of the space value, the dash length is zero, so we're
        // not actually drawing a stroke. We can't describe that in a
        // doc.dash() call in a way that PDFKit will accept, so we set the
        // stroke opacity to zero as our best approximation.
        doc.strokeOpacity(0);
        return;
      } else if (dashArray[1] === 0) {
        // Regardless of the dash value, the space value is zero, meaning
        // we're actually drawing a solid stroke, not a dashed one. We can
        // make this happen by just emptying out the dash array.
        dashArray = [];
      }
    } else {
      if (dashArray[0] === 0) {
        // The first dash is zero-length. We fix this by combining the first
        // space (just after the first dash) with the last space and updating
        // the dash offset accordingly. For example, if we had
        //
        // [ 0 4 3 2 5 1 ] (dash offset 0)
        //
        // ␣␣␣␣---␣␣-----␣
        // ⎸
        //
        // we'd end up with
        //
        // [ 3 2 5 5 ] (dash offset -4)
        //
        // ---␣␣-----␣␣␣␣␣
        //            ⎸
        //
        // Another example where the dash array also ends with a 0:
        //
        // [ 0 4 3 2 5 0 ] (dash offset 0)
        //
        // ␣␣␣␣---␣␣-----
        // ⎸
        //
        // we'd end up with
        //
        // [ 3 2 5 4 ] (dash offset -4)
        //
        // ---␣␣-----␣␣␣␣
        //           ⎸
        dashOffset -= dashArray[1];
        dashArray[dashArray.length - 1] += dashArray[1];
        dashArray = dashArray.slice(2);
      }
      if (dashArray[dashArray.length - 1] === 0) {
        // The last space is zero-length. We fix this by combining the last dash
        // (just before the last space) with the first dash and updating the
        // dash offset accordingly. For example, if we had
        //
        // [ 1 4 3 2 5 0 ] (dash offset 0)
        //
        // -␣␣␣␣---␣␣-----
        // ⎸
        //
        // we'd end up with
        //
        // [ 6 4 3 2 ] (dash offset 5)
        //
        // ------␣␣␣␣---␣␣
        //      ⎸
        //
        dashOffset += dashArray[dashArray.length - 2];
        dashArray[0] += dashArray[dashArray.length - 2];
        dashArray = dashArray.slice(0, -2);
      }
    }

    // Ensure the dash offset is non-negative (because of crbug.com/660850).
    // First compute the total length of the dash array so we can add it to
    // dash offset until dash offset is non-negative.
    let length = 0;
    for (let i = 0; i < dashArray.length; i++) { length += dashArray[i]; }
    if (length > 0) {
      while (dashOffset < 0) {
        dashOffset += length;
      }
    }

    doc.dash(dashArray, { phase: dashOffset });
  }

  function docInsertLink(x, y, w, h, url) {
    let ref = doc.ref({
      Type: 'Annot',
      Subtype: 'Link',
      Rect: [x, y, w, h],
      Border: [0, 0, 0],
      A: {
        S: 'URI',
        URI: new String(url)
      }
    });
    ref.end();
    links.push(ref);
  }

  function docAppendLinks() {
    for (let i = 0; i < links.length; i++) {
      doc.page.annotations.push(links[i]);
    }
  }

  function getGlobalMatrix() {
    let ctm = doc._ctm;
    for (let i = groupStack.length - 1; i >= 0; i--) {
      ctm = multiplyMatrix(groupStack[i].savedMatrix, ctm);
    }
    return ctm;
  }

  return {
    docBeginGroup, docEndGroup, docInsertGroup, docApplyMask, docCreatePattern,
    docBeginText, docSetTextMode, docWriteGlyphs, docEndText,
    docFillColor, docStrokeColor, docApplyDash, docInsertLink, docAppendLinks,
    getGlobalMatrix
  };
}
