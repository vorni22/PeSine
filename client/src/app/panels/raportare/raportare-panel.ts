import { Component, effect, inject, input, OnDestroy, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { api, type StationRef } from '../../core/api';
import { AuthService } from '../../core/auth.service';
import { createReportsHeatmapLayer } from '../../map/layers';
import { MapService } from '../../map/map.service';
import { StationPicker } from '../../shared/station-picker';

interface Departure {
  tripId: number;
  train: string;
  category: string;
  departure: string;
  destination: string;
}

@Component({
  selector: 'app-raportare-panel',
  imports: [FormsModule, RouterLink, StationPicker],
  template: `
    <h2>Raportări</h2>

    <label class="check">
      <input type="checkbox" [ngModel]="heatmap()" (ngModelChange)="toggleHeatmap($event)" />
      Arată harta raportărilor (ultimele 30 de zile)
    </label>

    @if (!auth.loggedIn()) {
      <p>Pentru a raporta o întârziere sau o problemă, <a routerLink="/cont">intră în cont</a>.</p>
    } @else if (sent()) {
      <p>Mulțumim! Raportarea a fost trimisă și va apărea pe hartă după aprobarea unui administrator.</p>
      <button class="secondary" (click)="reset()">Raportare nouă</button>
    } @else {
      <label>Gara</label>
      <app-station-picker [station]="selected()" (stationChange)="setStation($event)" />

      <label>Tip</label>
      <select [(ngModel)]="type">
        <option value="intarziere">Întârziere</option>
        <option value="aglomeratie">Aglomerație</option>
        <option value="facilitati">Facilități gară</option>
      </select>

      @if (type !== 'facilitati') {
        <label>Tren {{ type === 'intarziere' ? '' : '(opțional)' }}</label>
        <select [(ngModel)]="trip" [disabled]="!departures().length">
          <option [ngValue]="null">{{ departures().length ? 'Alege trenul' : 'Alege întâi gara' }}</option>
          @for (d of departures(); track d.tripId) {
            <option [ngValue]="d.tripId">{{ d.departure }} {{ d.category }} {{ d.train }} spre {{ d.destination }}</option>
          }
        </select>
      }

      @if (type === 'intarziere') {
        <label>Întârziere (minute)</label>
        <input type="number" min="1" max="1440" [(ngModel)]="delayMin" />
      }

      <label>Detalii (opțional)</label>
      <textarea rows="3" maxlength="1000" [(ngModel)]="description"></textarea>

      <div class="actions">
        <button (click)="send()" [disabled]="busy()">Trimite</button>
      </div>
      @if (error()) {
        <p class="error">{{ error() }}</p>
      }
    }
  `,
  styles: `
    .check { display: flex; gap: 0.4rem; align-items: center; font-weight: normal; }
    .check input { width: auto; }
    .actions { margin-top: 0.9rem; }
  `,
})
export class RaportarePanel implements OnDestroy {
  protected readonly auth = inject(AuthService);
  private readonly map = inject(MapService);

  // ?station= from the "Raportează" button of a station popup.
  readonly station = input<string>();
  // ?trip= from the "Raportează întârziere" button of a train.
  readonly tripParam = input<string>(undefined, { alias: 'trip' });

  protected readonly selected = signal<StationRef | null>(null);
  protected readonly departures = signal<Departure[]>([]);
  protected readonly heatmap = signal(true);
  protected type = 'intarziere';
  protected trip: number | null = null;
  protected delayMin = 10;
  protected description = '';
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly sent = signal(false);

  constructor() {
    this.toggleHeatmap(true);
    effect(() => {
      const id = Number(this.station());
      const trip = Number(this.tripParam()) || null;
      if (id) void this.loadStation(id, trip);
    });
  }

  private async loadStation(stopId: number, trip: number | null = null): Promise<void> {
    const res = await api<{ station: StationRef; departures: Departure[] }>(`/stations/${stopId}/departures`, {
      params: { limit: 30 },
    }).catch(() => null);
    if (!res) return;
    this.selected.set(res.station);
    this.departures.set(res.departures);
    this.trip = trip !== null && res.departures.some((d) => d.tripId === trip) ? trip : null;
    if (this.trip !== null) this.type = 'intarziere';
  }

  protected setStation(s: StationRef | null): void {
    this.selected.set(s);
    this.departures.set([]);
    this.trip = null;
    if (s) void this.loadStation(s.id);
  }

  protected toggleHeatmap(on: boolean): void {
    this.heatmap.set(on);
    this.map.setOverlay('raportari', on ? createReportsHeatmapLayer() : null);
  }

  protected async send(): Promise<void> {
    this.error.set('');
    this.busy.set(true);
    try {
      await api('/reports', {
        method: 'POST',
        body: {
          type: this.type,
          station: this.selected()?.id,
          trip: this.type === 'facilitati' ? null : this.trip,
          delayMin: this.type === 'intarziere' ? this.delayMin : null,
          description: this.description,
        },
      });
      this.sent.set(true);
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.busy.set(false);
    }
  }

  protected reset(): void {
    this.sent.set(false);
    this.description = '';
    this.trip = null;
  }

  ngOnDestroy(): void {
    this.map.setOverlay('raportari', null);
  }
}
