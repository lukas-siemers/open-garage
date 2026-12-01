# Binary vehicles animation

The homepage hero animation: an SUV, a sedan and a pickup truck built in 3D from flickering 0s
and 1s, slowly rotating and morphing into each other in a loop. Canvas 2D (no WebGL), no
dependencies, transparent background.

| File | What it is |
| --- | --- |
| `web/src/app/shared/binary-vehicles/binary-vehicles.ts` | The engine. Framework-free: needs only a `<canvas>` |
| `web/src/app/shared/binary-vehicles/binary-vehicles.component.ts` | Angular wrapper (`<app-binary-vehicles />`) |
| `web/src/app/pages/home/home.ts` | Where it's used: inside the dark hero panel |

## How it works

1. **Vehicles are side profiles drawn as vector paths** (SVG path syntax via `Path2D`) in a
   1000 × 400 box: body, windows, wheel arches, tyres, rims, spokes, door seams, lights, mirrors.
2. **Masks:** each profile is drawn once to a hidden canvas (red = body, green = contours).
3. **From 2D to 3D:** the profile becomes a point cloud. Contours and panels go on both sides of
   the car at its real width (`halfWidth`), the roofline/hood/trunk is swept across the width as
   a top surface (narrower at the roof, like real cars), plus front and rear faces and tyre
   treads with thickness.
4. **Camera:** every frame each point is rotated around the vertical axis, viewed slightly from
   above, and projected with perspective. Nearer digits are drawn larger and brighter; the far
   side fades. The turn eases: slow through side and three-quarter views, where vehicles are
   easiest to recognise, quicker through end-on views. One turn takes ~22 s (`turnSeconds`).
5. **Morphing:** targets are sorted along the vehicle's length, so particle *i* sits at a similar
   spot in every vehicle. A morph moves each digit a short way in a back-to-front wave, with a
   scatter "bump" in the middle: the vehicle dissolves into flowing data and reforms as the next.
6. **Living digits:** every digit has its own flip timer (most every 0.6–4 s, some several times
   a second), a small drift, and a depth layer (small/dim, medium, large/bright). Contour digits
   are brighter than body digits, a scan band sweeps each formed vehicle, and a few digits flash.
7. **Performance:** digits are pre-rendered sprites (2 digits × 3 sizes × 3 tones), so a frame
   is ~1,100–2,400 `drawImage` calls with no text layout. 60 FPS on desktop and phones.

Behaviour you get for free:

- **Transparent:** the canvas is cleared to transparent every frame. The dark panel behind it
  on the homepage is ordinary CSS.
- **Responsive:** a `ResizeObserver` refits it to its container (crisp on high-DPI screens).
- **Reduced motion:** with `prefers-reduced-motion: reduce` it draws one still vehicle (a
  three-quarter view, so it still looks 3D) and never animates; it switches live if the setting changes.
- **Pauses off screen:** an `IntersectionObserver` stops the loop when it scrolls out of view.
- **Cleanup:** `destroy()` cancels the animation frame and disconnects every observer.

## Using it in Angular

```html
<app-binary-vehicles style="display: block; height: 320px" />
<!-- optional: [amber]="'#f2a540'" [ivory]="'#f6eedb'" [density]="0.8" -->
<!-- engine options also include turnSeconds (0 = no rotation), holdSeconds, morphSeconds -->
```

It fills its host element, so give the host a height. The default amber and ivory digits are
made for dark backdrops. On a light background, pass darker colours, e.g.
`[amber]="'#c2570c'" [ivory]="'#3b3127'"`.

## Using it in React

The engine has no Angular code, so a React wrapper is a few lines. Copy `binary-vehicles.ts`
into the React project and add:

```tsx
import { useEffect, useRef } from 'react';
import { BinaryVehicles, type BinaryVehiclesOptions } from './binary-vehicles';

export function BinaryVehicleAnimation({ className, ...options }: BinaryVehiclesOptions & { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const animation = new BinaryVehicles(canvasRef.current!, options);
    return () => animation.destroy(); // stops the loop and observers on unmount
    // Options are read once; remount (change `key`) to apply new ones.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className={className} style={{ position: 'relative' }}>
      <canvas ref={canvasRef} aria-hidden="true" style={{ display: 'block', width: '100%', height: '100%' }} />
    </div>
  );
}
```

```tsx
// Homepage: put it over any background; the wrapper only needs a size.
<section style={{ background: 'linear-gradient(160deg, #15181e, #0b0d11)' }}>
  <BinaryVehicleAnimation className="hero-art" />   {/* .hero-art { height: 320px } */}
</section>
```

## Changing the vehicles

Edit the `VEHICLES` array in `binary-vehicles.ts`. Each vehicle is a side profile: `body`
(outline, with wheel arches as SVG arcs), `windows` (cut out of the body), `lines` (detail
contours), `wheels`, and `halfWidth` (half the vehicle's width, for the 3D body). Coordinates are
in the 1000 × 400 box, facing right, ground at about y = 380.
