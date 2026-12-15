import { inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import * as reactiveUtils from '@arcgis/core/core/reactiveUtils.js';
import type Point from '@arcgis/core/geometry/Point.js';
import type Layer from '@arcgis/core/layers/Layer.js';
import type MapView from '@arcgis/core/views/MapView.js';
import type { StationRef } from '../core/api';
import { createGariLayer, createLiniiLayer } from './layers';

// Shared access to the map view and the base layers, for the side panels.
@Injectable({ providedIn: 'root' })
export class MapService {
  readonly view = signal<MapView | null>(null);
  readonly picking = signal(false);
  readonly gari = createGariLayer();
  readonly linii = createLiniiLayer();

  private readonly overlays = new Map<string, Layer>();
  private readonly router = inject(Router);

  init(view: MapView): void {
    view.map?.addMany([this.linii, this.gari]);
    // Overlays set before the map was ready.
    for (const layer of this.overlays.values()) view.map?.add(layer, view.map.layers.indexOf(this.gari));
    this.view.set(view);

    // Popup buttons open the report form.
    reactiveUtils.on(
      () => view.popup,
      'trigger-action',
      (event: { action: { id: string } }) => {
        const attrs = view.popup?.selectedFeature?.attributes;
        if (event.action.id === 'report-station' && attrs?.['stop_id']) {
          view.closePopup();
          void this.router.navigate(['/raportare'], { queryParams: { station: attrs['stop_id'] } });
        }
        // "Raportează întârziere" on a simulated train: report at its next stop.
        if (event.action.id === 'report-train' && attrs?.['tripId']) {
          view.closePopup();
          void this.router.navigate(['/raportare'], {
            queryParams: { station: attrs['nextStopId'], trip: attrs['tripId'] },
          });
        }
      },
    );
  }

  // Result layers of the panels (isochrones, routes...), one per name, drawn under the stations.
  setOverlay(name: string, layer: Layer | null): void {
    const map = this.view()?.map;
    const old = this.overlays.get(name);
    if (old) {
      map?.remove(old);
      old.destroy();
      this.overlays.delete(name);
    }
    if (layer) {
      map?.add(layer, map.layers.indexOf(this.gari));
      this.overlays.set(name, layer);
    }
  }

  // Zooms to a station and opens its popup with the departures.
  async openStation(stopId: number): Promise<void> {
    const view = this.view();
    if (!view) return;
    const { features } = await this.gari.queryFeatures({
      where: `stop_id = ${Number(stopId)}`,
      returnGeometry: true,
      outFields: ['stop_id', 'stop_name'],
    });
    const g = features[0];
    if (!g?.geometry) return;
    await view.goTo({ target: g.geometry, zoom: Math.max(view.zoom, 11) });
    view.openPopup({ features: [g], location: g.geometry as Point });
  }

  // Waits for a click on the map and returns the nearest station.
  pickStation(): Promise<StationRef | null> {
    const view = this.view();
    if (!view) return Promise.resolve(null);
    this.picking.set(true);
    view.popupEnabled = false;
    (view.container as HTMLElement).style.cursor = 'crosshair';

    return new Promise((resolve) => {
      const handle = view.on('click', async (event) => {
        event.stopPropagation();
        handle.remove();
        (view.container as HTMLElement).style.cursor = '';
        try {
          // Search radius: about 20 pixels at the current zoom.
          const { features } = await this.gari.queryFeatures({
            geometry: event.mapPoint,
            distance: Math.max(view.resolution * 20, 300),
            units: 'meters',
            returnGeometry: true,
            outFields: ['stop_id', 'stop_name'],
          });
          const nearest = features
            .map((f) => ({ f, d: Math.hypot((f.geometry as Point).x - event.mapPoint.x, (f.geometry as Point).y - event.mapPoint.y) }))
            .sort((a, b) => a.d - b.d)[0]?.f;
          resolve(nearest ? { id: nearest.attributes['stop_id'], name: nearest.attributes['stop_name'] } : null);
        } finally {
          this.picking.set(false);
          view.popupEnabled = true;
        }
      });
    });
  }
}
