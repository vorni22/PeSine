import { Injectable, signal } from '@angular/core';
import type MapView from '@arcgis/core/views/MapView.js';
import { createGariLayer, createLiniiLayer } from './layers';

// Shared access to the map view and the base layers, for the side panels.
@Injectable({ providedIn: 'root' })
export class MapService {
  readonly view = signal<MapView | null>(null);
  readonly gari = createGariLayer();
  readonly linii = createLiniiLayer();

  init(view: MapView): void {
    view.map?.addMany([this.linii, this.gari]);
    this.view.set(view);
  }

}
