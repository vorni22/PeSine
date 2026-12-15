import { Component, computed, effect, inject, OnDestroy, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import Graphic from '@arcgis/core/Graphic.js';
import FeatureLayer from '@arcgis/core/layers/FeatureLayer.js';
import PopupTemplate from '@arcgis/core/PopupTemplate.js';
import ClassBreaksRenderer from '@arcgis/core/renderers/ClassBreaksRenderer.js';
import SimpleFillSymbol from '@arcgis/core/symbols/SimpleFillSymbol.js';
import { environment } from '../../../environments/environment';
import { api } from '../../core/api';
import { MapService } from '../../map/map.service';
import { formatDuration, todayLocal } from '../../shared/format';

interface CountyResult {
  code: string;
  name: string;
  shapeName: string;
  seat: string;
  station: string | null;
  reachable: number;
  total: number;
  share: number;
  fastest: { code: string; seat: string; minutes: number }[];
}

interface AccessibilityResponse {
  date: string;
  hours: number;
  average: number;
  counties: CountyResult[];
}

// Share of the other county seats reachable, in percent.
const CLASSES = [
  { min: 0, max: 10, color: '#fee5d9', label: 'sub 10%' },
  { min: 10, max: 20, color: '#fcae91', label: '10–20%' },
  { min: 20, max: 30, color: '#fb6a4a', label: '20–30%' },
  { min: 30, max: 40, color: '#de2d26', label: '30–40%' },
  { min: 40, max: 100.01, color: '#a50f15', label: 'peste 40%' },
];

@Component({
  selector: 'app-judete-panel',
  imports: [FormsModule],
  template: `
    <h2>Județe</h2>
    <p class="muted">
      Pentru fiecare reședință de județ: ce parte din celelalte reședințe se poate atinge cu trenul în cel mult
      {{ hours }} h, cu oricare plecare din ziua aleasă.
    </p>

    <label>Ziua</label>
    <input type="date" [ngModel]="date()" (ngModelChange)="date.set($event)" />

    @if (loading()) {
      <p>Se calculează…</p>
    }
    @if (error()) {
      <p class="error">{{ error() }}</p>
    }

    @if (data(); as d) {
      <p>Media pe țară: <strong>{{ d.average }}%</strong> din reședințe accesibile în {{ d.hours }} h.</p>

      @if (selected(); as c) {
        <div class="detail">
          <div class="head">
            <strong>{{ c.name }}</strong>
            <button class="secondary small" (click)="selectedCode.set(null)">×</button>
          </div>
          <div>Reședință: {{ c.seat }} ({{ c.station }})</div>
          <div>{{ c.reachable }} din {{ c.total }} reședințe ({{ c.share }}%)</div>
          <table class="list">
            @for (f of c.fastest; track f.code) {
              <tr><td>{{ f.seat }}</td><td>{{ duration(f.minutes) }}</td></tr>
            }
          </table>
        </div>
      }

      <table class="list ranking">
        <tr><th>Județ</th><th>Reședințe</th><th>%</th></tr>
        @for (c of ranking(); track c.code) {
          <tr (click)="select(c.code)" [class.active]="c.code === selectedCode()">
            <td><i class="dot" [style.background]="color(c.share)"></i>{{ c.name }}</td>
            <td>{{ c.reachable }}/{{ c.total }}</td>
            <td>{{ c.share }}</td>
          </tr>
        }
      </table>
    }
  `,
  styles: `
    .detail { background: #fff; border: 1px solid #e3e3e3; border-radius: 4px; padding: 0.5rem; margin: 0.6rem 0; }
    .head { display: flex; justify-content: space-between; align-items: center; }
    .small { padding: 0 0.5rem; }
    .list { width: 100%; border-collapse: collapse; margin-top: 0.4rem; }
    .list th, .list td { text-align: left; padding: 0.2rem 0.3rem 0.2rem 0; border-bottom: 1px solid #eee; }
    .ranking tr:not(:first-child) { cursor: pointer; }
    .ranking tr:not(:first-child):hover, .ranking tr.active { background: #eef2f7; }
    .dot { display: inline-block; width: 12px; height: 12px; margin-right: 5px; vertical-align: -1px; border-radius: 2px; }
  `,
})
export class JudetePanel implements OnDestroy {
  private readonly map = inject(MapService);
  protected readonly hours = 4;
  protected readonly date = signal(todayLocal());
  protected readonly data = signal<AccessibilityResponse | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly selectedCode = signal<string | null>(null);
  protected readonly duration = formatDuration;

  protected readonly ranking = computed(() => [...(this.data()?.counties ?? [])].sort((a, b) => b.share - a.share));
  protected readonly selected = computed(() => this.data()?.counties.find((c) => c.code === this.selectedCode()) ?? null);

  // County polygons from the ArcGIS Online judete layer.
  private readonly judete = new FeatureLayer({ portalItem: { id: environment.arcgis.layers.judete } });

  constructor() {
    effect(() => void this.load(this.date()));
  }

  private shapes = new Map<string, Graphic['geometry']>();

  protected select(code: string): void {
    this.selectedCode.set(code);
    setTimeout(() => document.querySelector('app-judete-panel .detail')?.scrollIntoView({ behavior: 'smooth' }));
    const geometry = this.shapes.get(code);
    if (geometry) void this.map.view()?.goTo(geometry, { duration: 600 }).catch(() => undefined);
  }

  protected color(share: number): string {
    return CLASSES.find((c) => share >= c.min && share < c.max)?.color ?? CLASSES[0].color;
  }

  private async load(date: string): Promise<void> {
    if (!date) return;
    this.loading.set(true);
    this.error.set('');
    try {
      const [res, polygons] = await Promise.all([
        api<AccessibilityResponse>('/counties/accessibility', { params: { date, hours: this.hours } }),
        this.judete.queryFeatures({ where: '1=1', outFields: ['shapeName'], returnGeometry: true }),
      ]);
      if (date !== this.date()) return;
      this.data.set(res);
      this.draw(res, polygons.features);
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.loading.set(false);
    }
  }

  // Joins the accessibility values to the county polygons by shapeName and draws a choropleth.
  private draw(res: AccessibilityResponse, polygons: Graphic[]): void {
    const byShape = new Map(res.counties.map((c) => [c.shapeName, c]));
    const source = polygons
      .filter((p) => byShape.has(p.attributes['shapeName']))
      .map((p, i) => {
        const c = byShape.get(p.attributes['shapeName'])!;
        return new Graphic({
          geometry: p.geometry,
          attributes: { oid: i + 1, code: c.code, name: c.name, seat: c.seat, share: c.share, reachable: c.reachable, total: c.total },
        });
      });

    const layer = new FeatureLayer({
      title: `Accesibilitate în ${res.hours} h`,
      source,
      objectIdField: 'oid',
      geometryType: 'polygon',
      fields: [
        { name: 'oid', type: 'oid' },
        { name: 'code', type: 'string' },
        { name: 'name', type: 'string' },
        { name: 'seat', type: 'string' },
        { name: 'share', type: 'double' },
        { name: 'reachable', type: 'integer' },
        { name: 'total', type: 'integer' },
      ],
      opacity: 0.75,
      renderer: new ClassBreaksRenderer({
        field: 'share',
        legendOptions: { title: 'Reședințe accesibile' },
        classBreakInfos: CLASSES.map((c) => ({
          minValue: c.min,
          maxValue: c.max,
          label: c.label,
          symbol: new SimpleFillSymbol({ color: c.color, outline: { color: [255, 255, 255, 0.9], width: 0.8 } }),
        })),
      }),
      popupTemplate: new PopupTemplate({
        title: '{name}',
        content: 'Reședință: {seat}<br>{reachable} din {total} reședințe în ' + res.hours + ' h ({share}%)',
      }),
    });
    this.shapes = new Map(source.map((g) => [g.attributes['code'], g.geometry]));
    this.map.setOverlay('judete', layer);
  }

  ngOnDestroy(): void {
    this.map.setOverlay('judete', null);
  }
}
