import { Component, effect, inject, OnDestroy, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import '@arcgis/map-components/components/arcgis-time-slider';
import Graphic from '@arcgis/core/Graphic.js';
import Point from '@arcgis/core/geometry/Point.js';
import GraphicsLayer from '@arcgis/core/layers/GraphicsLayer.js';
import PopupTemplate from '@arcgis/core/PopupTemplate.js';
import SimpleMarkerSymbol from '@arcgis/core/symbols/SimpleMarkerSymbol.js';
import TimeExtent from '@arcgis/core/time/TimeExtent.js';
import TimeInterval from '@arcgis/core/time/TimeInterval.js';
import { api } from '../../core/api';
import { OPERATOR_COLORS } from '../../map/layers';
import { MapService } from '../../map/map.service';
import { todayLocal } from '../../shared/format';

interface TrainProps {
  tripId: number;
  train: string;
  category: string;
  operator: string;
  destination: string;
  status: string;
  nextStopId: number;
  nextStop: string;
  nextArrival: string;
  delayMin: number;
}

interface PositionsResponse {
  features: { properties: TrainProps; geometry: { coordinates: [number, number] } }[];
}

const pad = (n: number) => String(n).padStart(2, '0');

const trainPopup = new PopupTemplate({
  title: '{category} {train} spre {destination}',
  outFields: ['*'],
  content: (e: { graphic: { attributes: TrainProps } }) => {
    const a = e.graphic.attributes;
    const el = document.createElement('div');
    const lines = [
      a.status,
      `Următoarea oprire: ${a.nextStop}, ${a.nextArrival}`,
      `Operator: ${a.operator}`,
      a.delayMin ? `Întârziere raportată: ${a.delayMin} min` : 'Fără întârzieri raportate',
    ];
    for (const line of lines) {
      const div = document.createElement('div');
      div.textContent = line;
      el.append(div);
    }
    return el;
  },
  actions: [{ id: 'report-train', title: 'Raportează întârziere', icon: 'exclamation-mark-triangle', type: 'button' } as never],
});

@Component({
  selector: 'app-trenuri-panel',
  imports: [FormsModule],
  template: `
    <h2>Trenuri acum</h2>
    <p class="muted">
      Nu există date publice despre poziția reală a trenurilor. Pozițiile sunt simulate din mersul trenurilor
      și ajustate cu întârzierile raportate de utilizatori și aprobate.
    </p>

    <label>Ziua</label>
    <input type="date" [ngModel]="date()" (ngModelChange)="setDate($event)" />

    <div class="now">
      <span class="clock">{{ clock() }}</span>
      <button class="secondary" (click)="goNow()">Acum</button>
    </div>
    <p>{{ count() }} trenuri în mers{{ delayed() ? ', ' + delayed() + ' cu întârziere' : '' }}.</p>
    <p class="muted">Folosește bara de timp de sub hartă pentru a vedea ziua în reluare. Click pe un tren pentru detalii.</p>

    @if (error()) {
      <p class="error">{{ error() }}</p>
    }
  `,
  styles: `
    .now { display: flex; align-items: center; justify-content: space-between; margin: 0.8rem 0 0.3rem; }
    .clock { font-size: 1.8rem; font-variant-numeric: tabular-nums; }
  `,
})
export class TrenuriPanel implements OnDestroy {
  private readonly map = inject(MapService);
  private readonly layer = new GraphicsLayer({ title: 'Trenuri' });
  private slider?: HTMLArcgisTimeSliderElement;
  private timer?: ReturnType<typeof setTimeout>;
  private requestId = 0;

  protected readonly date = signal(todayLocal());
  protected readonly clock = signal('');
  protected readonly count = signal(0);
  protected readonly delayed = signal(0);
  protected readonly error = signal('');

  constructor() {
    this.map.setOverlay('trenuri', this.layer);
    effect(() => {
      if (this.map.view() && !this.slider) this.createSlider();
    });
  }

  private createSlider(): void {
    const mapEl = document.querySelector('arcgis-map');
    if (!mapEl) return;
    const slider = document.createElement('arcgis-time-slider');
    slider.slot = 'bottom-left';
    slider.style.width = 'min(640px, 55vw)';
    slider.mode = 'instant';
    slider.playRate = 1000;
    slider.stops = { interval: new TimeInterval({ value: 1, unit: 'minutes' }) };
    slider.addEventListener('arcgisPropertyChange', (e) => {
      if ((e as CustomEvent<{ name: string }>).detail.name === 'timeExtent') this.onTimeChange();
    });
    mapEl.appendChild(slider);
    this.slider = slider;
    this.setDate(this.date(), new Date());
  }

  // Day shown on the slider, starting at the given moment (or 08:00).
  protected setDate(date: string, at?: Date): void {
    if (!date || !this.slider) return;
    this.date.set(date);
    const start = new Date(`${date}T00:00:00`);
    const end = new Date(`${date}T23:59:00`);
    const moment = at ?? new Date(`${date}T08:00:00`);
    this.slider.fullTimeExtent = new TimeExtent({ start, end });
    this.slider.timeExtent = new TimeExtent({ start: moment, end: moment });
    // The slider does not report changes made before it is ready, so load directly.
    this.onTimeChange();
  }

  protected goNow(): void {
    this.setDate(todayLocal(), new Date());
  }

  private onTimeChange(): void {
    const t = this.slider?.timeExtent?.start;
    if (!t) return;
    this.clock.set(`${pad(t.getHours())}:${pad(t.getMinutes())}`);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.load(t), 150);
  }

  private async load(t: Date): Promise<void> {
    const id = ++this.requestId;
    const time = `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}T${pad(t.getHours())}:${pad(t.getMinutes())}`;
    try {
      const res = await api<PositionsResponse>('/trains/positions', { params: { time } });
      if (id !== this.requestId) return;
      this.error.set('');
      this.draw(res);
    } catch (e) {
      this.error.set((e as Error).message);
    }
  }

  private draw(res: PositionsResponse): void {
    const graphics = res.features.map(
      (f) =>
        new Graphic({
          geometry: new Point({ longitude: f.geometry.coordinates[0], latitude: f.geometry.coordinates[1] }),
          attributes: f.properties,
          popupTemplate: trainPopup,
          symbol: new SimpleMarkerSymbol({
            size: 10,
            color: OPERATOR_COLORS[f.properties.operator] ?? '#888',
            outline: f.properties.delayMin ? { color: '#d00000', width: 2.5 } : { color: '#fff', width: 1.2 },
          }),
        }),
    );
    this.layer.removeAll();
    this.layer.addMany(graphics);
    this.count.set(graphics.length);
    this.delayed.set(res.features.filter((f) => f.properties.delayMin).length);
  }

  ngOnDestroy(): void {
    clearTimeout(this.timer);
    this.slider?.remove();
    this.map.setOverlay('trenuri', null);
  }
}
