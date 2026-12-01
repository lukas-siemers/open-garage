import { Routes } from '@angular/router';
import { DiagnosePage } from './diagnosis/diagnose-page/diagnose-page';
import { HomePage } from './pages/home/home';

export const routes: Routes = [
  // Step 1: pick year, make and model.
  { path: '', component: HomePage, title: 'Open Garage' },
  // Step 2: questionnaire for that vehicle. Answers are query parameters (?area=…&answer=…&q=…).
  { path: 'diagnose/:year/:make/:model', component: DiagnosePage, title: 'Diagnose · Open Garage' },
  { path: '**', redirectTo: '' },
];
