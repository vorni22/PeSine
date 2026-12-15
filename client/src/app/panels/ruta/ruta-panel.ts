import { Component, inject, OnDestroy, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import Graphic from '@arcgis/core/Graphic.js';
import Point from '@arcgis/core/geometry/Point.js';
import Polyline from '@arcgis/core/geometry/Polyline.js';
import GraphicsLayer from '@arcgis/core/layers/GraphicsLayer.js';
import SimpleLineSymbol from '@arcgis/core/symbols/SimpleLineSymbol.js';
import SimpleMarkerSymbol from '@arcgis/core/symbols/SimpleMarkerSymbol.js';
import { api, type StationRef } from '../../core/api';
import { MapService } from '../../map/map.service';
import { formatDuration, nowLocal, todayLocal } from '../../shared/format';
import { StationPicker } from '../../shared/station-picker';

interface LegStation {
  id: number;
  name: string;
  lon: number;
  lat: number;
}

interface Leg {
  train: string;
  category: string;
  operator: string;
  from: LegStation;
  to: LegStation;
  departure: string;
  arrival: string;
  depSec: number;
  arrSec: number;
  stops: number;
  geometry: { type: 'LineString'; coordinates: number[][] };
}

interface RouteResponse {
  from: { id: number; name: string };
  to: { id: number; name: string };
  date: string;
  departure: string;
  arrival: string;
  durationMin: number;
  transfers: number;
  legs: Leg[];
}

const LEG_COLORS = ['#e63946', '#1d3557', '#2a9d8f', '#f4a261', '#6a4c93'];

@Component({
  selector: 'app-ruta-panel',
  imports: [FormsModule, StationPicker],
  template: `
    <h2>Rută</h2>

    <label>De la</label>
    <app-station-picker [(station)]="from" />
    <div class="swap">
      <button class="secondary" (click)="swap()" title="Inversează">⇅</button>
    </div>
    <label>La</label>
    <app-station-picker [(station)]="to" />

    <div class="row">
      <div>
        <label>Ziua</label>
        <input type="date" [(ngModel)]="date" />
      </div>
      <div>
        <label>Plecare după</label>
        <input type="time" [(ngModel)]="time" />
      </div>
    </div>

    <div class="actions">
      <button (click)="search()" [disabled]="loading()">{{ loading() ? 'Se caută…' : 'Caută' }}</button>
      @if (route()) {
        <button class="secondary" (click)="clear()">Șterge</button>
      }
    </div>

    @if (error()) {
      <p class="error">{{ error() }}</p>
    }

    @if (route(); as r) {
      <div class="summary">
        <strong>{{ r.departure }} → {{ r.arrival }}</strong>
        <span>{{ duration(r.durationMin) }}, {{ r.transfers === 0 ? 'direct' : r.transfers + (r.transfers === 1 ? ' schimbare' : ' schimbări') }}</span>
      </div>
      @for (leg of r.legs; track $index; let i = $index) {
        @if (i > 0) {
          <div class="transfer">Schimbare în {{ leg.from.name }}, așteptare {{ duration(wait(r.legs[i - 1], leg)) }}</div>
        }
        <div class="leg" [style.border-color]="color(i)">
          <div class="train">{{ leg.category }} {{ leg.train }} <span class="muted">{{ leg.operator }}</span></div>
          <div><strong>{{ leg.departure }}</strong> {{ leg.from.name }}</div>
          <div><strong>{{ leg.arrival }}</strong> {{ leg.to.name }}</div>
          <div class="muted">{{ leg.stops }} {{ leg.stops === 1 ? 'oprire' : 'opriri' }}, {{ duration(minutes(leg)) }}</div>
        </div>
      }
    }
  `,
  styles: `
    .row { display: flex; gap: 0.5rem; }
    .row > div { flex: 1; }
    .swap { text-align: right; margin-top: 0.3rem; }
    .swap button { padding: 0.15rem 0.6rem; }
    .actions { display: flex; gap: 0.5rem; margin-top: 0.9rem; }
    .summary { display: flex; justify-content: space-between; margin: 1rem 0 0.5rem; font-size: 1.05rem; }
    .leg { border-left: 4px solid; padding: 0.3rem 0.6rem; margin: 0.3rem 0; background: #fff; }
    .leg .train { font-weight: 600; margin-bottom: 0.2rem; }
    .transfer { font-size: 0.9em; color: #666; padding: 0.2rem 0 0.2rem 0.6rem; }
  `,
})
export class RutaPanel implements OnDestroy {
  private readonly map = inject(MapService);

  protected from: StationRef | null = null;
  protected to: StationRef | null = null;
  protected date = todayLocal();
  protected time = nowLocal();

  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly route = signal<RouteResponse | null>(null);
  protected readonly duration = formatDuration;

  protected color = (i: number) => LEG_COLORS[i % LEG_COLORS.length];
  protected minutes = (leg: Leg) => Math.round((leg.arrSec - leg.depSec) / 60);
  protected wait = (a: Leg, b: Leg) => Math.round((b.depSec - a.arrSec) / 60);

  protected swap(): void {
    [this.from, this.to] = [this.to, this.from];
  }

  protected async search(): Promise<void> {
    this.error.set('');
    if (!this.from || !this.to) {
      this.error.set('Alege gara de plecare și gara de sosire.');
      return;
    }
    this.loading.set(true);
    try {
      const r = await api<RouteResponse>('/routes', {
        params: { from: this.from.id, to: this.to.id, time: `${this.date}T${this.time}` },
      });
      this.route.set(r);
      this.draw(r);
    } catch (e) {
      this.route.set(null);
      this.map.setOverlay('ruta', null);
      this.error.set((e as Error).message);
    } finally {
      this.loading.set(false);
    }
  }

  private draw(r: RouteResponse): void {
    const layer = new GraphicsLayer({ title: 'Rută', listMode: 'hide' });
    r.legs.forEach((leg, i) => {
      layer.add(
        new Graphic({
          geometry: new Polyline({ paths: [leg.geometry.coordinates], spatialReference: { wkid: 4326 } }),
          symbol: new SimpleLineSymbol({ color: this.color(i), width: 5 }),
        }),
      );
    });
    const stops = [r.legs[0].from, ...r.legs.map((l) => l.to)];
    for (const s of stops) {
      layer.add(
        new Graphic({
          geometry: new Point({ longitude: s.lon, latitude: s.lat }),
          symbol: new SimpleMarkerSymbol({ size: 11, color: '#fff', outline: { color: '#1d3557', width: 2.5 } }),
          attributes: { name: s.name },
        }),
      );
    }
    this.map.setOverlay('ruta', layer);
    void this.map.view()?.goTo(layer.graphics.toArray(), { duration: 800 }).catch(() => undefined);
  }

  protected clear(): void {
    this.route.set(null);
    this.map.setOverlay('ruta', null);
  }

  ngOnDestroy(): void {
    this.map.setOverlay('ruta', null);
  }
}
