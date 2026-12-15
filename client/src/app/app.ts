import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from './core/auth.service';
import { MapViewComponent } from './map/map-view';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, MapViewComponent],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected readonly auth = inject(AuthService);

  constructor() {
    void this.auth.restore();
  }

  protected readonly sections = [
    { path: 'izocrone', label: 'Izocrone' },
    { path: 'ruta', label: 'Rută' },
    { path: 'trenuri', label: 'Trenuri acum' },
    { path: 'judete', label: 'Județe' },
    { path: 'raportare', label: 'Raportări' },
    { path: 'cont', label: 'Cont' },
  ];
}
