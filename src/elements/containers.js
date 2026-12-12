import { multiplyMatrix, parseAspectRatio } from '../transforms.js'

export function createSvgContainerElements({
  doc, pdfWriter, createSVGElement, SvgElemHasChildren, SvgElemTspan, SvgShape,
  getPageBBox, viewportWidth, viewportHeight, preserveAspectRatio, root, viewportOverride, pxToPt
}) {
  const { docBeginGroup, docEndGroup, docInsertGroup, docInsertLink, getGlobalMatrix } = pdfWriter;

  function SvgElemContainer(obj, inherits) {
    SvgElemHasChildren.call(this, obj, inherits);
    this.drawContent = function (isClip, isMask) {
      this.transform();
      if (this.link && !isClip && !isMask) { this.addLink(); }
      let clipped = this.clip(),
        masked = this.mask(),
        blendMode = this.get('mix-blend-mode'),
        group;
      if ((this.get('opacity') < 1 || clipped || masked || blendMode !== 'Normal') && !isClip) {
        group = docBeginGroup(getPageBBox());
      }
      this.drawChildren(isClip, isMask);
      if (group) {
        docEndGroup(group);
        doc.fillOpacity(this.get('opacity'));
        docInsertGroup(group, blendMode);
      }
    };
  }

  function SvgElemUse(obj, inherits) {
    SvgElemContainer.call(this, obj, inherits);
    let x = this.getLength('x', this.getVWidth(), 0),
      y = this.getLength('y', this.getVHeight(), 0),
      child = this.getUrl('href') || this.getUrl('xlink:href');
    if (child) { child = createSVGElement(child, this); }
    this.getChildren = function () {
      return child ? [child] : [];
    };
    this.drawInDocument = function (isClip, isMask) {
      doc.save();
      this.drawContent(isClip, isMask);
      doc.restore();
    };
    this.getTransformation = function () {
      return multiplyMatrix(this.getLocalTransform(), [1, 0, 0, 1, x, y]);
    };
  }

  function SvgElemSymbol(obj, inherits) {
    SvgElemContainer.call(this, obj, inherits);
    let width = this.getLength('width', this.getParentVWidth(), this.getParentVWidth()),
      height = this.getLength('height', this.getParentVHeight(), this.getParentVHeight());
    if (inherits instanceof SvgElemUse) {
      width = inherits.getLength('width', inherits.getParentVWidth(), width);
      height = inherits.getLength('height', inherits.getParentVHeight(), height);
    }
    let aspectRatio = (this.attr('preserveAspectRatio') || '').trim(),
      viewBox = this.getViewbox('viewBox', [0, 0, width, height]);
    this.getVWidth = function () {
      return viewBox[2];
    };
    this.getVHeight = function () {
      return viewBox[3];
    };
    this.drawInDocument = function (isClip, isMask) {
      doc.save();
      this.drawContent(isClip, isMask);
      doc.restore();
    };
    this.getTransformation = function () {
      return multiplyMatrix(parseAspectRatio(aspectRatio, width, height, viewBox[2], viewBox[3]), [1, 0, 0, 1, -viewBox[0], -viewBox[1]]);
    };
  }

  function SvgElemGroup(obj, inherits) {
    SvgElemContainer.call(this, obj, inherits);
    this.drawInDocument = function (isClip, isMask) {
      doc.save();
      this.drawContent(isClip, isMask);
      doc.restore();
    };
  }

  function SvgElemLink(obj, inherits) {
    if (inherits && inherits.isText) {
      SvgElemTspan.call(this, obj, inherits);
      this.allowedChildren = ['textPath', 'tspan', '#text', '#cdata-section', 'a'];
    } else {
      SvgElemGroup.call(this, obj, inherits);
    }
    this.link = this.attr('href') || this.attr('xlink:href');
    this.addLink = function () {
      if (this.link.match(/^(?:[a-z][a-z0-9+.-]*:|\/\/)?/i) && this.getChildren().length) {
        let bbox = this.getBoundingShape().transform(getGlobalMatrix()).getBoundingBox();
        docInsertLink(bbox[0], bbox[1], bbox[2], bbox[3], this.link);
      }
    }
  }

  function SvgElemSvg(obj, inherits) {
    SvgElemContainer.call(this, obj, inherits);
    const override = obj === root ? viewportOverride : undefined;
    let width = this.getLength('width', this.getParentVWidth(), override ? undefined : this.getParentVWidth()),
      height = this.getLength('height', this.getParentVHeight(), override ? undefined : this.getParentVHeight()),
      x = this.getLength('x', this.getParentVWidth(), 0),
      y = this.getLength('y', this.getParentVHeight(), 0);
    if (inherits instanceof SvgElemUse) {
      width = inherits.getLength('width', inherits.getParentVWidth(), width);
      height = inherits.getLength('height', inherits.getParentVHeight(), height);
    }
    let aspectRatio = this.attr('preserveAspectRatio');
    const targetWidth = override ? override.width / pxToPt : width;
    const targetHeight = override ? override.height / pxToPt : height;
    // without a viewBox, use the original dimensions as the coordinate space
    const viewBox = this.getViewbox('viewBox', override ? [0, 0,
      Number.isFinite(width) && width > 0 ? width : targetWidth,
      Number.isFinite(height) && height > 0 ? height : targetHeight
    ] : [0, 0, width, height]);
    if (this.isOuterElement && preserveAspectRatio) {
      x = y = 0;
      width = viewportWidth;
      height = viewportHeight;
      aspectRatio = preserveAspectRatio;
    }
    if (override) {
      width = targetWidth;
      height = targetHeight;
    }
    this.getVWidth = function () {
      return viewBox[2];
    };
    this.getVHeight = function () {
      return viewBox[3];
    };
    const getViewportTransform = () => this.getLocalTransform(
      this.isOuterElement ? width : this.getParentVWidth(),
      this.isOuterElement ? height : this.getParentVHeight()
    );
    this.drawInDocument = function (isClip, isMask) {
      if (override && (viewBox[2] === 0 || viewBox[3] === 0)) {
        return;
      }
      doc.save();
      if (this.get('overflow') === 'hidden') {
        new SvgShape().M(x, y).L(x + width, y).L(x + width, y + height).L(x, y + height).Z()
          .transform(getViewportTransform())
          .insertInDocument(doc);
        doc.clip();
      }
      this.drawContent(isClip, isMask);
      doc.restore();
    };
    this.getTransformation = function () {
      return multiplyMatrix(
        getViewportTransform(),
        [1, 0, 0, 1, x, y],
        parseAspectRatio(aspectRatio, width, height, viewBox[2], viewBox[3]),
        [1, 0, 0, 1, -viewBox[0], -viewBox[1]]
      );
    };
  }

  return { SvgElemUse, SvgElemSymbol, SvgElemGroup, SvgElemLink, SvgElemSvg };
}
