import { Component, inject, OnDestroy, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import GeoJSONLayer from '@arcgis/core/layers/GeoJSONLayer.js';
import UniqueValueRenderer from '@arcgis/core/renderers/UniqueValueRenderer.js';
import SimpleFillSymbol from '@arcgis/core/symbols/SimpleFillSymbol.js';
import { api, type StationRef } from '../../core/api';
import { MapService } from '../../map/map.service';
import { formatDuration, nowLocal, todayLocal } from '../../shared/format';
import { StationPicker } from '../../shared/station-picker';

interface ReachedStation {
  id: number;
  name: string;
  county: string | null;
  arrival: string;
  minutes: number;
  transfers: number;
  band: number;
}

interface IsochroneResponse {
  type: 'FeatureCollection';
  features: unknown[];
  origin: { id: number; name: string };
  stations: ReachedStation[];
}

// One color per hour band, from green (close) to red (far).
const BAND_COLORS = ['#1a9850', '#66bd63', '#a6d96a', '#d9ef8b', '#fee08b', '#fdae61', '#f46d43', '#d73027'];

@Component({
  selector: 'app-izocrone-panel',
  imports: [FormsModule, StationPicker],
  template: `
    <h2>Izocrone</h2>
    <p class="muted">Unde poți ajunge cu trenul, inclusiv cu schimbări, în timpul ales.</p>

    <label>Gara de plecare</label>
    <app-station-picker [(station)]="origin" />

    <div class="row">
      <div>
        <label>Ziua</label>
        <input type="date" [(ngModel)]="date" />
      </div>
      <div>
        <label>Ora</label>
        <input type="time" [(ngModel)]="time" />
      </div>
    </div>

    <label>Durata maximă: {{ hours }} h</label>
    <input type="range" min="1" max="8" step="1" [(ngModel)]="hours" />

    <div class="actions">
      <button (click)="calculate()" [disabled]="loading()">{{ loading() ? 'Se calculează…' : 'Calculează' }}</button>
      @if (result()) {
        <button class="secondary" (click)="clear()">Șterge</button>
      }
    </div>

    @if (error()) {
      <p class="error">{{ error() }}</p>
    }

    @if (result(); as r) {
      @if (r.stations.length <= 1) {
        <p>Niciun tren nu pleacă din {{ r.origin.name }} în intervalul ales.</p>
      } @else {
        <p>
          <strong>{{ r.stations.length - 1 }}</strong> gări accesibile din {{ r.origin.name }} în cel mult {{ hours }} h.
        </p>
        <div class="legend">
          @for (c of colors.slice(0, hours); track $index) {
            <span><i [style.background]="c"></i>{{ $index + 1 }} h</span>
          }
        </div>
        <table class="list">
          <tr><th>Gară</th><th>Sosire</th><th>Durată</th><th>Schimb.</th></tr>
          @for (s of r.stations.slice(1); track s.id) {
            <tr (click)="map.openStation(s.id)">
              <td><i class="dot" [style.background]="colors[s.band - 1]"></i>{{ s.name }}</td>
              <td>{{ s.arrival }}</td>
              <td>{{ duration(s.minutes) }}</td>
              <td>{{ s.transfers }}</td>
            </tr>
          }
        </table>
      }
    }
  `,
  styles: `
    .row { display: flex; gap: 0.5rem; }
    .row > div { flex: 1; }
    .actions { display: flex; gap: 0.5rem; margin-top: 0.9rem; }
    input[type='range'] { padding: 0; }
    .legend { display: flex; flex-wrap: wrap; gap: 0.3rem 0.7rem; margin: 0.5rem 0; }
    .legend i, .dot { display: inline-block; width: 12px; height: 12px; margin-right: 4px; vertical-align: -1px; border-radius: 2px; }
    .list { width: 100%; border-collapse: collapse; }
    .list th, .list td { text-align: left; padding: 0.2rem 0.3rem 0.2rem 0; border-bottom: 1px solid #eee; }
    .list tr:not(:first-child) { cursor: pointer; }
    .list tr:not(:first-child):hover { background: #eef2f7; }
  `,
})
export class IzocronePanel implements OnDestroy {
  protected readonly map = inject(MapService);
  protected readonly colors = BAND_COLORS;

  protected origin: StationRef | null = null;
  protected date = todayLocal();
  protected time = nowLocal();
  protected hours = 4;

  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly result = signal<IsochroneResponse | null>(null);
  protected readonly duration = formatDuration;

  protected async calculate(): Promise<void> {
    this.error.set('');
    if (!this.origin) {
      this.error.set('Alege gara de plecare.');
      return;
    }
    if (!this.date || !this.time) {
      this.error.set('Alege ziua și ora.');
      return;
    }
    this.loading.set(true);
    try {
      const res = await api<IsochroneResponse>('/isochrones', {
        params: { station: this.origin.id, time: `${this.date}T${this.time}`, hours: this.hours },
      });
      this.result.set(res);
      this.draw(res);
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.loading.set(false);
    }
  }

  private draw(res: IsochroneResponse): void {
    const { stations: _s, origin: _o, ...geojson } = res;
    const url = URL.createObjectURL(new Blob([JSON.stringify(geojson)], { type: 'application/json' }));
    const layer = new GeoJSONLayer({
      url,
      title: 'Izocrone',
      opacity: 0.7,
      outFields: ['band', 'label'],
      renderer: new UniqueValueRenderer({
        field: 'band',
        legendOptions: { title: 'Timp de călătorie' },
        uniqueValueInfos: BAND_COLORS.map((color, i) => ({
          value: i + 1,
          label: `${i}–${i + 1} h`,
          symbol: new SimpleFillSymbol({ color, outline: { color: [255, 255, 255, 0.6], width: 0.5 } }),
        })),
      }),
    });
    this.map.setOverlay('izocrone', layer);
    layer.when(() => {
      URL.revokeObjectURL(url);
      if (layer.fullExtent) void this.map.view()?.goTo(layer.fullExtent.expand(1.1));
    });
  }

  protected clear(): void {
    this.result.set(null);
    this.map.setOverlay('izocrone', null);
  }

  ngOnDestroy(): void {
    this.map.setOverlay('izocrone', null);
  }
}
