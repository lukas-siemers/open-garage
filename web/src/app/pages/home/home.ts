import { Component } from '@angular/core';
import { BinaryVehiclesComponent } from '../../shared/binary-vehicles/binary-vehicles.component';
import { VehiclePicker } from '../../vehicles/vehicle-picker/vehicle-picker';

/** Step 1: pick the vehicle. Picking it routes to the questionnaire (DiagnosePage). */
@Component({
  selector: 'app-home',
  imports: [BinaryVehiclesComponent, VehiclePicker],
  template: `
    <section class="stage">
      <div class="stage-text">
        <h1>What's wrong with your car?</h1>
        <p>
          Pick your vehicle, then answer a few questions. We narrow down thousands of owner complaints filed with the
          U.S. National Highway Traffic Safety Administration to the ones that match yours.
        </p>
      </div>
      <app-binary-vehicles class="stage-art" />
    </section>
    <app-vehicle-picker />
  `,
  styles: `
    :host {
      display: grid;
      gap: 1rem;
      padding-top: 1.5rem;
    }

    /* A dark display panel. The animation itself is transparent; this panel is its backdrop. */
    .stage {
      display: grid;
      grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.4fr);
      align-items: center;
      gap: 1rem;
      min-height: clamp(260px, 32vw, 380px);
      padding: clamp(1.25rem, 3vw, 2.25rem);
      border-radius: var(--radius);
      background:
        radial-gradient(ellipse at 70% 60%, rgb(242 165 64 / 9%), transparent 60%),
        linear-gradient(160deg, #15181e, #0b0d11);
      color: #f2ede3;
      overflow: hidden;
    }

    h1 {
      margin: 0 0 0.75rem;
      font-size: clamp(1.75rem, 4vw, 2.5rem);
      line-height: 1.1;
      letter-spacing: -0.02em;
    }

    p {
      margin: 0;
      color: #b9b4aa;
      max-width: 34rem;
    }

    .stage-art {
      height: clamp(200px, 26vw, 330px);
    }

    @media (max-width: 760px) {
      .stage {
        grid-template-columns: minmax(0, 1fr);
      }
      .stage-art {
        order: -1;
        height: clamp(170px, 46vw, 260px);
        margin-inline: calc(-1 * clamp(1.25rem, 3vw, 2.25rem)); /* use the panel's full width */
      }
    }
  `,
})
export class HomePage {}
