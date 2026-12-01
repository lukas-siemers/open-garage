import { Component } from '@angular/core';
import { VehiclePicker } from '../../vehicles/vehicle-picker/vehicle-picker';

/** Step 1: pick the vehicle. Picking it routes to the questionnaire (DiagnosePage). */
@Component({
  selector: 'app-home',
  imports: [VehiclePicker],
  styles: ':host { display: block; max-width: 54rem; }',
  template: `
    <section class="hero">
      <h1>What's wrong with your car?</h1>
      <p class="muted">
        Pick your vehicle, then answer a few questions. We narrow down thousands of owner complaints filed with the U.S.
        National Highway Traffic Safety Administration to the ones that match yours.
      </p>
    </section>
    <app-vehicle-picker />
  `,
})
export class HomePage {}
