export function createSvgMaskElements({ doc, pdfWriter, SvgElemHasChildren, getPageBBox }) {
  const { docBeginGroup, docEndGroup, docApplyMask } = pdfWriter;

  function SvgElemClipPath(obj, inherits) {
    SvgElemHasChildren.call(this, obj, inherits);
    this.useMask = function (bBox) {
      let group = docBeginGroup(getPageBBox(), true);
      doc.save();
      this.transform();
      if (this.attr('clipPathUnits') === 'objectBoundingBox') {
        doc.transform(bBox[2] - bBox[0], 0, 0, bBox[3] - bBox[1], bBox[0], bBox[1]);
      }
      this.clip();
      this.drawChildren(true, false);
      doc.restore();
      docEndGroup(group);
      docApplyMask(group);
    };
  }

  function SvgElemMask(obj, inherits) {
    SvgElemHasChildren.call(this, obj, inherits);
    this.useMask = function (bBox, viewportWidth, viewportHeight) {
      const maskType = this.get('mask-type');
      const [left, top, right, bottom] = bBox;
      const boxWidth = right - left, boxHeight = bottom - top;
      let region;
      // CSS Masking applies the region clip when at least one region attribute is specified.
      if (['x', 'y', 'width', 'height'].some(key => this.attr(key) != null)) {
        if (this.attr('maskUnits') === 'userSpaceOnUse') {
          region = [
            this.getLength('x', viewportWidth, -0.1 * viewportWidth),
            this.getLength('y', viewportHeight, -0.1 * viewportHeight),
            this.getLength('width', viewportWidth, 1.2 * viewportWidth),
            this.getLength('height', viewportHeight, 1.2 * viewportHeight)
          ];
        } else {
          region = [
            left + this.getLength('x', 1, -0.1) * boxWidth,
            top + this.getLength('y', 1, -0.1) * boxHeight,
            this.getLength('width', 1, 1.2) * boxWidth,
            this.getLength('height', 1, 1.2) * boxHeight
          ];
        }
      }
      const group = docBeginGroup(getPageBBox(), true);
      if (!region || (region[2] > 0 && region[3] > 0 && region.every(Number.isFinite))) {
        doc.save();
        if (region) { doc.rect(...region).clip(); }
        if (this.attr('maskContentUnits') === 'objectBoundingBox') {
          doc.transform(boxWidth, 0, 0, boxHeight, left, top);
        }
        this.clip();
        this.drawChildren(false, maskType);
        doc.restore();
      }
      docEndGroup(group);
      docApplyMask(group, maskType);
    };
  }

  return { SvgElemClipPath, SvgElemMask };
}
