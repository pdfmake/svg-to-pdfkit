# @pdfmake/svg-to-pdfkit [![GitHub][github_img]][github_url] [![npm][npm_img]][npm_url]

[github_img]: https://img.shields.io/github/release/pdfmake/svg-to-pdfkit.svg
[github_url]: https://github.com/pdfmake/svg-to-pdfkit/releases/latest

[npm_img]: https://img.shields.io/npm/v/@pdfmake/svg-to-pdfkit.svg
[npm_url]: https://www.npmjs.com/package/@pdfmake/svg-to-pdfkit

Insert SVG into a PDF document created with PDFKit.

## Install

```sh
npm install @pdfmake/svg-to-pdfkit --save
```

## Use

The package is published as an ES module.

```js
import { SVGtoPDF } from '@pdfmake/svg-to-pdfkit';

SVGtoPDF(doc, svg, x, y, options);
```

&nbsp; &nbsp; If you prefer, you can add the function to the PDFDocument prototype:

```js
PDFDocument.prototype.addSVG = function(svg, x, y, options) {
  return SVGtoPDF(this, svg, x, y, options);
};
```

&nbsp; &nbsp; And then simply call:

```js
doc.addSVG(svg, x, y, options);
```

## Measure and resize an SVG

`getSVGDimensions(svg)` accepts SVG markup or a DOM `SVGElement` and returns `{ width, height }`. It returns root dimensions as strings with their original units, such as `'100pt'` or `'50%'`. Invalid SVG input reported by the parser throws an error.

Use `viewportOverride` to set the rendered width and height in PDF points without modifying the input. Both values must be positive finite numbers. The converter keeps the original `viewBox`, or uses the original root dimensions resolved in SVG units. If a root dimension is unavailable, the converter uses the target dimension for that axis. `preserveAspectRatio` controls how the drawing fits the new viewport.

```js
import { getSVGDimensions, SVGtoPDF } from '@pdfmake/svg-to-pdfkit';

const svg = '<svg width="100px" height="50px"><rect width="100" height="50"/></svg>';
getSVGDimensions(svg); // { width: '100px', height: '50px' }

SVGtoPDF(doc, svg, 20, 20, {
  viewportOverride: { width: 200, height: 100 }
});
```

## Parameters

| Parameter | Type | Description |
| --- | --- | --- |
| `doc` | `PDFDocument` | The PDF document created with PDFKit. |
| `svg` | `SVGElement` or `string` | A DOM SVG element or a string containing SVG markup. |
| `x`, `y` | `number` | SVG placement coordinates in PDF points. Each defaults to `0`. |
| `options` | `object` | Optional [rendering options](#options). |

## Options

All options are optional.

| Option | Type | Description |
| --- | --- | --- |
| `width` | `number` | Initial viewport width in PDF points. Defaults to the page width. |
| `height` | `number` | Initial viewport height in PDF points. Defaults to the page height. |
| `viewportOverride` | `{ width: number, height: number }` | Sets the rendered root viewport size in PDF points. |
| `preserveAspectRatio` | `string` | Overrides the SVG's `preserveAspectRatio` setting. |
| `useCSS` | `boolean` | Uses computed CSS styles for a DOM `SVGElement` in a compatible browser. Defaults to `false`. |
| `cmyk` | `boolean` | Converts named colors to CMYK. Defaults to `false`. |
| `assumePt` | `boolean` | Treats SVG pixels as PDF points. Defaults to `false`, which uses 0.75 points per pixel. |
| `precision` | `number` | Precision factor for approximate calculations. Defaults to `3`. |
| [`fontCallback`](#fontcallback) | `function` | Resolves a font for SVG text. |
| [`imageCallback`](#imagecallback) | `function` | Resolves an SVG image reference. |
| [`documentCallback`](#documentcallback) | `function` | Supplies SVG documents for references to external elements. |
| [`colorCallback`](#colorcallback) | `function` | Remaps parsed and built-in colors. |
| [`warningCallback`](#warningcallback) | `function` | Handles conversion warnings. Defaults to `console.warn`. |

## Callbacks

SVGtoPDF calls these functions synchronously during conversion.

### `fontCallback`

`fontCallback(family, bold, italic, fontOptions)` returns a font name or path accepted by PDFKit.

- `family` (`string`) is the requested SVG font family.
- `bold` and `italic` (`boolean`) indicate the requested style.
- `fontOptions` (`object`) has two boolean properties, `fauxBold` and `fauxItalic`, initially `false`. Set them to `true` to simulate bold or italic when returning a font without the requested style.

### `imageCallback`

`imageCallback(link)` receives the `<image>` element's `href` or `xlink:href` as a string, or `''` if neither is set. Return an image source accepted by PDFKit, such as a local file path in Node.js or a data URI. The default callback strips whitespace from the link.

### `documentCallback`

`documentCallback(file)` receives the part of the reference before `#`. For example, `icons.svg#check` passes `icons.svg`. If a local ID cannot be found, `file` can be `''` or `undefined`. Return SVG markup, a DOM `SVGElement`, or an array containing either. SVGtoPDF looks for the referenced ID in the returned SVGs.

### `colorCallback`

`colorCallback(color, raw)` returns the color to use. Return the input `color` to keep it.

- `color` is `[value, opacity]` or `undefined` if the value could not be parsed as a color. `value` can be `[r, g, b]` (0–255), `[c, m, y, k]` (0–100), or the name of a registered spot color. `opacity` is a number from 0 to 1.
- `raw` (`string` or `undefined`) is the trimmed SVG color value. SVGtoPDF omits it when passing the built-in black, white, and transparent colors.

Returning `undefined` leaves a parsed SVG value unresolved or keeps the built-in color when `raw` is omitted.

### `warningCallback`

`warningCallback(warning)` receives the warning message as a string. SVGtoPDF ignores the return value.

## Spot colors

Register a spot color with PDFKit before calling `SVGtoPDF`, then use its name in the SVG. For example, `doc.addSpotColor('Brand Orange', 0, 60, 100, 0)` makes `fill="Brand Orange"` available. Gradients with multiple stops use the spot color's CMYK equivalent.

## Fonts
In the browser, load and register your fonts with PDFKit before calling `SVGtoPDF`.

Make sure to name the fonts with the exact pattern 'MyFont', 'MyFont-Bold', 'MyFont-Italic', 'MyFont-BoldItalic' (case sensitive), if the font is named font-family="MyFont" in the svg. Missing Bold, Italic, BoldItalic fonts are simulated with stroke and skew angle.

If your fonts don't follow this pattern, or you want to register fonts at the moment they are encountered in the svg, you can use a custom [`fontCallback`](#fontcallback) function.

## Supported
 - shapes: rect, circle, path, ellipse, line, polyline, polygon
 - special elements: use, nested svg
 - text elements: text, tspan, textPath
 - text attributes: x, y, dx, dy, rotate, text-anchor, textLength, word-spacing, letter-spacing, font-size
 - styling: with attributes only
 - colors: fill, stroke & color (RGB, RGBA, hex, named colors, HSL, HSLA, CMYK and registered spot colors), fill-opacity, stroke-opacity & opacity
 - blend modes on groups via `mix-blend-mode`
 - units: all standard units
 - transformations: transform, viewBox & preserveAspectRatio attributes
 - clip paths & masks
 - images
 - fonts
 - gradients
 - patterns
 - links

## Unsupported
 - filters
 - text attributes: font-variant, writing-mode, unicode-bidi
 - vector-effect
 - foreignObject
 - other things I don't even know they exist

## License
MIT

## Authors

Based on [SVG-to-PDFKit](https://github.com/alafr/SVG-to-PDFKit).

* [@alafr](https://github.com/alafr) (original author, no longer maintaining the project)
* [@liborm85](https://github.com/liborm85)

Thanks to all contributors.
