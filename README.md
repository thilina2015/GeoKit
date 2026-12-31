# GeoKit

A modern, responsive geometry formula finder and calculator built with **React**, **TypeScript**, **Vite**, and **Tailwind CSS**.

GeoKit helps you identify the right formula for any 2D shape, visualize dimensions in real time with interactive SVG diagrams, and inspect clear step-by-step calculations for **Area**, **Perimeter / Circumference**, or **Both**.

## Features

- **Smart Shape Search:** Type naturally (e.g., `"circle"`, `"right triangle"`, `"regular pentagon"`, `"sector"`, `"box"`, `"oval"`, `"diamond"`). Includes typo tolerance and auto-presets side counts for named regular polygons.
- **Upload / Scan Shape Image:** Drag-and-drop, pick a `JPG`/`PNG`/`WEBP`, or capture a photo on mobile to detect basic shapes directly in the browser with HTML5 `<canvas>` (no API key required), complete with a confidence readout, **Use This Shape** action, and one-click manual override. Includes a swappable `ShapeDetectorProvider` hook for future AI Vision integration.
- **Visual Shape Grid:** Clickable SVG quick-select cards for 9 core shapes plus quick chips for Right Triangle, Circular Sector, and Semicircle.
- **Suggested & Alternative Formulas:** Shows the exact mathematical formula, plain-English variable legend, and switches seamlessly between alternatives (e.g., Triangle *Base & Height*, *Heron's Formula (3 sides)*, or *Equilateral*; Circle *Radius* vs *Diameter*; Square *Side* vs *Diagonal*; Rhombus *Diagonals* vs *Side & Height*).
- **Live Interactive SVG Diagram:** Dynamically displays variable labels and live values, shades the interior in indigo for Area, and highlights the outline in emerald/teal for Perimeter/Circumference.
- **Real-Time Validation:** Prevents negative numbers, invalid zeros, non-integer polygon sides, out-of-range sector angles, and impossible triangles using the triangle inequality theorem.
- **Units & History:** Supports `mm`, `cm`, `m`, `in`, and `ft`, one-click copy to clipboard, Light/Dark mode, and a `localStorage`-backed calculation history drawer.

## Supported Shapes

| Shape | Area Formulas | Perimeter / Circumference Formulas |
| --- | --- | --- |
| Square | Side (`s²`), Diagonal (`d² ÷ 2`) | Side (`4s`), Diagonal (`2√2·d`) |
| Rectangle | Length × Width (`l × w`) | `2(l + w)` |
| Triangle | Base & Height, Heron's (3 sides), Equilateral | 3 sides (`a + b + c`), Equilateral (`3s`) |
| Right Triangle | Two Legs (`½ab`) | Two Legs + Hypotenuse (`a + b + √(a² + b²)`) |
| Circle | Radius (`πr²`), Diameter (`π(d/2)²`) | Radius (`2πr`), Diameter (`πd`) |
| Circular Sector | `(θ/360)πr²` | `2r + (θ/360)2πr` |
| Semicircle | Radius (`½πr²`), Diameter (`πd²/8`) | Radius (`πr + 2r`), Diameter (`πd/2 + d`) |
| Parallelogram | Base × Height (`b × h`) | `2(a + b)` |
| Trapezoid | `((a + b) ÷ 2) × h` | `a + b + c + d` |
| Rhombus | Diagonals (`pq ÷ 2`), Side & Height (`sh`) | Diagonals (`2√(p² + q²)`), Side (`4s`) |
| Ellipse | `πab` | Ramanujan's approximation |
| Regular Polygon | `(n × s²) ÷ (4 tan(π/n))` | `n × s` |

## Project Structure

```text
src/
├── geometry/           # Pure, framework-free math, search, unit & validation logic
│   ├── types.ts
│   ├── units.ts
│   ├── validation.ts
│   ├── shapes.ts
│   ├── search.ts
│   ├── calculate.ts
│   └── index.ts
├── components/         # Modular UI components
│   ├── ShapeIcons.tsx
│   ├── ShapeSelector.tsx
│   ├── MetricToggle.tsx
│   ├── FormulaCard.tsx
│   ├── DynamicInputs.tsx
│   ├── ShapeDiagram.tsx
│   ├── StepByStepResult.tsx
│   └── HistoryDrawer.tsx
├── App.tsx
├── main.tsx
└── index.css
```

## Getting Started

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
npm run preview
```

Type-check only:

```bash
npm run typecheck
```
