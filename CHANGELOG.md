# Changelog

## 0.3.0 - 2027-01-01

- Switched the package to ESM with a named `SVGtoPDF` export
- Added a support for parsing `hsl()` and `hsla()` color formats
- Added support for hexadecimal colors with alpha (`#RGBA` and `#RRGGBBAA`)
- Added support for `orient="auto-start-reverse"` on SVG markers
- Added support for SVG `transform-origin`
- Added support for planar `translate3d(x, y, 0)` transforms
- Added support for `px` units in 2D `translate()` transforms
- Added support for skipping `DOCTYPE` declarations with an internal DTD subset
- Added support for registered PDFKit spot colors
- Added a `cmyk` option to convert named colors to CMYK
- Added support for `mix-blend-mode` on SVG groups
- Added support for `mask-type="alpha"` on SVG masks
- Added `getSVGDimensions()` to read SVG dimensions with their original units and fall back to `viewBox`
- Added a `viewportOverride` option to resize the root SVG viewport in PDF points without modifying the input
- Passed the original image-loading error to `warningCallback`
- Fixed inline `style` precedence over stylesheet rules
- Fixed case-sensitive parsing of named colors
- Fixed clipping to SVG mask regions in both `objectBoundingBox` and `userSpaceOnUse` units
- Fixed a regular expression denial-of-service (ReDoS) vulnerability in SVG stylesheet parsing

## 0.2.0 - 2026-11-13

- Fixed class selector matching when SVG is passed as a string
- Fixed excessive memory usage and stack overflows caused by nested SVG `<use>` references by limiting expansion size and depth
