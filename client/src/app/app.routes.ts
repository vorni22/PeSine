import { Routes } from '@angular/router';
import { IzocronePanel } from './panels/izocrone/izocrone-panel';
import { PlaceholderPanel } from './panels/placeholder-panel';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'izocrone' },
  { path: 'izocrone', component: IzocronePanel },
  { path: 'ruta', component: PlaceholderPanel, data: { title: 'Rută' } },
  { path: 'trenuri', component: PlaceholderPanel, data: { title: 'Trenuri acum' } },
  { path: 'judete', component: PlaceholderPanel, data: { title: 'Județe' } },
  { path: 'cont', component: PlaceholderPanel, data: { title: 'Cont' } },
  { path: '**', redirectTo: 'izocrone' },
];
