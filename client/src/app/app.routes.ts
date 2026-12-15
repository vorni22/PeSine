import { Routes } from '@angular/router';
import { AdminPanel } from './panels/admin/admin-panel';
import { ContPanel } from './panels/cont/cont-panel';
import { IzocronePanel } from './panels/izocrone/izocrone-panel';
import { JudetePanel } from './panels/judete/judete-panel';
import { RaportarePanel } from './panels/raportare/raportare-panel';
import { RutaPanel } from './panels/ruta/ruta-panel';
import { TrenuriPanel } from './panels/trenuri/trenuri-panel';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'izocrone' },
  { path: 'izocrone', component: IzocronePanel },
  { path: 'ruta', component: RutaPanel },
  { path: 'trenuri', component: TrenuriPanel },
  { path: 'judete', component: JudetePanel },
  { path: 'cont', component: ContPanel },
  { path: 'raportare', component: RaportarePanel },
  { path: 'admin', component: AdminPanel },
  { path: '**', redirectTo: 'izocrone' },
];
