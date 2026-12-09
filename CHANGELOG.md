# Changelog

## Unreleased

- Added a support for parsing `hsl()` and `hsla()` color formats
- Added support for `orient="auto-start-reverse"` on SVG markers
- Fixed inline `style` precedence over stylesheet rules
- Added support for SVG `transform-origin`
- Added support for skipping `DOCTYPE` declarations with an internal DTD subset

## 0.2.0 - 2026-11-13

- Fixed class selector matching when SVG is passed as a string
- Fixed excessive memory usage and stack overflows caused by nested SVG `<use>` references by limiting expansion size and depth
