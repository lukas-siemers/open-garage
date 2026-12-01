import { Component, ElementRef, afterNextRender, inject, input, viewChild } from '@angular/core';
import { DestroyRef } from '@angular/core';
import { BinaryVehicles } from './binary-vehicles';

/**
 * Decorative animation: an SUV, sedan and pickup built from flickering binary digits.
 * Transparent: put it over any background. It fills its host, so size the host
 * (e.g. `app-binary-vehicles { height: 320px }` or absolutely positioned over a hero).
 */
@Component({
  selector: 'app-binary-vehicles',
  template: '<canvas #canvas aria-hidden="true"></canvas>',
  styles: [':host { display: block; position: relative; } canvas { display: block; width: 100%; height: 100%; }'],
})
export class BinaryVehiclesComponent {
  /** Main digit colour. */
  readonly amber = input('#f2a540');
  /** Highlight digit colour. */
  readonly ivory = input('#f6eedb');
  /** 1 = default number of digits; lower for a lighter effect. */
  readonly density = input(1);

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

  constructor() {
    const destroyRef = inject(DestroyRef);
    // Runs in the browser after the canvas exists (never during server-side rendering).
    afterNextRender(() => {
      const animation = new BinaryVehicles(this.canvas().nativeElement, {
        amber: this.amber(),
        ivory: this.ivory(),
        density: this.density(),
      });
      destroyRef.onDestroy(() => animation.destroy());
    });
  }
}
