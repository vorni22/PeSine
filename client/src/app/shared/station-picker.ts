import { Component, inject, input, linkedSignal, model, signal } from '@angular/core';
import { searchStations, type StationRef } from '../core/api';
import { MapService } from '../map/map.service';

// Station input with autocomplete from the API, or a click on the map.
@Component({
  selector: 'app-station-picker',
  template: `
    <div class="picker">
      <input
        [value]="text()"
        [placeholder]="placeholder()"
        (input)="onInput($any($event.target).value)"
        (focus)="open.set(true)"
        (blur)="closeSoon()"
        autocomplete="off"
      />
      <button type="button" class="secondary" (click)="pickOnMap()" [disabled]="map.picking()" title="Alege gara pe hartă">
        {{ pickingHere() ? 'Click pe hartă…' : 'Pe hartă' }}
      </button>
      @if (open() && suggestions().length) {
        <ul class="suggestions">
          @for (s of suggestions(); track s.id) {
            <li (mousedown)="select(s)">
              {{ s.name }} <span class="muted">{{ s.county }}</span>
            </li>
          }
        </ul>
      }
    </div>
  `,
  styles: `
    .picker {
      position: relative;
      display: flex;
      gap: 0.3rem;
    }
    button {
      white-space: nowrap;
    }
    .suggestions {
      position: absolute;
      top: 100%;
      left: 0;
      right: 0;
      z-index: 10;
      margin: 2px 0 0;
      padding: 0;
      list-style: none;
      background: #fff;
      border: 1px solid #bbb;
      border-radius: 4px;
      box-shadow: 0 2px 6px rgba(0, 0, 0, 0.15);
    }
    li {
      padding: 0.35rem 0.5rem;
      cursor: pointer;
    }
    li:hover {
      background: #eef2f7;
    }
  `,
})
export class StationPicker {
  protected readonly map = inject(MapService);
  readonly station = model<StationRef | null>(null);
  readonly placeholder = input('Caută gară');

  protected readonly text = linkedSignal(() => this.station()?.name ?? '');
  protected readonly suggestions = signal<StationRef[]>([]);
  protected readonly open = signal(false);
  protected readonly pickingHere = signal(false);
  private timer?: ReturnType<typeof setTimeout>;

  protected onInput(value: string): void {
    this.text.set(value);
    this.open.set(true);
    if (this.station() && value !== this.station()!.name) this.station.set(null);
    clearTimeout(this.timer);
    this.timer = setTimeout(async () => {
      this.suggestions.set(value.trim().length >= 2 ? await searchStations(value).catch(() => []) : []);
    }, 200);
  }

  protected select(s: StationRef): void {
    this.station.set(s);
    this.suggestions.set([]);
    this.open.set(false);
  }

  protected closeSoon(): void {
    setTimeout(() => this.open.set(false), 150);
  }

  protected async pickOnMap(): Promise<void> {
    this.pickingHere.set(true);
    const s = await this.map.pickStation();
    this.pickingHere.set(false);
    if (s) this.select(s);
  }
}
