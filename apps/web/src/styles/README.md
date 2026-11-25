# Color tokens

## Brand
- brand-500: base brand color
- brand-600: primary actions
- brand-700: primary hover

## Semantics
- primary: main interactive color
- surface: main page/card background
- surface-muted: secondary background
- border: dividers and outlines
- text: primary text
- text-muted: secondary text

## Rules
- Use semantic tokens in components.
- Do not use raw palette colors directly in UI.
- Every new color must define light and dark values.
- Test text contrast before merging.


- Keep tokens.css as your source of truth for the green scale and semantic values. flyonui-theme.css only  translates those tokens into FlyonUI’s component theme variables

| FlyonUI variable | Your token | Effect |
|---|---|---|
| `--color-primary` | `brand-600` in light, `brand-500` in dark | Controls `btn-primary`, `bg-primary`, `text-primary` |
| `--color-primary-content` | White in light, dark text in dark | Text/icons placed on primary-colored elements |
| `--color-base-100` | `surface` in light, dark surface in dark | Main cards, panels, dropdowns |
| `--color-base-200` | `surface-muted` in light, darker surface in dark | Page or secondary background |
| `--color-base-300` | `border` in light, dark border in dark | Borders, dividers, subtle outlines |
| `--color-base-content` | `text` in light, light text in dark | Default text color |
| `--color-success` | Your success token | Success alerts, badges, buttons |
| `--color-error` | Your danger token | Error alerts, destructive buttons |