import { Component, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { TopProblems } from './vehicles/top-problems/top-problems';

@Component({
  imports: [RouterOutlet, TopProblems],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  protected readonly title = signal('Open Garage');
}
