import { Component, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { api } from '../../core/api';
import { AuthService } from '../../core/auth.service';

interface AdminReport {
  id: number;
  type: 'intarziere' | 'aglomeratie' | 'facilitati';
  delayMin: number | null;
  description: string | null;
  status: string;
  createdAt: string;
  userEmail: string;
  station: string | null;
  train: string | null;
}

const TYPE_LABELS: Record<string, string> = {
  intarziere: 'Întârziere',
  aglomeratie: 'Aglomerație',
  facilitati: 'Facilități',
};

@Component({
  selector: 'app-admin-panel',
  imports: [FormsModule],
  template: `
    <h2>Administrare</h2>
    @if (auth.user()?.role !== 'administrator') {
      <p>Această pagină este disponibilă doar administratorilor.</p>
    } @else {
      <label>Raportări</label>
      <select [ngModel]="status()" (ngModelChange)="status.set($event)">
        <option value="in_asteptare">În așteptare</option>
        <option value="aprobat">Aprobate</option>
        <option value="respins">Respinse</option>
      </select>

      @if (error()) {
        <p class="error">{{ error() }}</p>
      }
      @if (!reports().length) {
        <p class="muted">Nicio raportare.</p>
      }
      @for (r of reports(); track r.id) {
        <div class="report">
          <div class="head">
            <strong>{{ typeLabel(r.type) }}{{ r.delayMin ? ', ' + r.delayMin + ' min' : '' }}</strong>
            <span class="muted">{{ date(r.createdAt) }}</span>
          </div>
          <div>{{ r.station }}{{ r.train ? ' · ' + r.train : '' }}</div>
          @if (r.description) {
            <div class="desc">"{{ r.description }}"</div>
          }
          <div class="muted">{{ r.userEmail }}</div>
          <div class="actions">
            @if (r.status !== 'aprobat') {
              <button (click)="setStatus(r, 'aprobat')">Aprobă</button>
            }
            @if (r.status !== 'respins') {
              <button class="secondary" (click)="setStatus(r, 'respins')">Respinge</button>
            }
          </div>
        </div>
      }
    }
  `,
  styles: `
    .report { background: #fff; border: 1px solid #e3e3e3; border-radius: 4px; padding: 0.5rem; margin-top: 0.6rem; }
    .head { display: flex; justify-content: space-between; }
    .desc { font-style: italic; margin: 0.2rem 0; }
    .actions { display: flex; gap: 0.4rem; margin-top: 0.4rem; }
  `,
})
export class AdminPanel {
  protected readonly auth = inject(AuthService);
  protected readonly status = signal('in_asteptare');
  protected readonly reports = signal<AdminReport[]>([]);
  protected readonly error = signal('');

  constructor() {
    effect(() => {
      if (this.auth.user()?.role === 'administrator') void this.load(this.status());
    });
  }

  private async load(status: string): Promise<void> {
    this.error.set('');
    try {
      this.reports.set(await api<AdminReport[]>('/admin/reports', { params: { status } }));
    } catch (e) {
      this.error.set((e as Error).message);
    }
  }

  protected async setStatus(r: AdminReport, status: string): Promise<void> {
    try {
      await api(`/admin/reports/${r.id}`, { method: 'PATCH', body: { status } });
      this.reports.update((list) => list.filter((x) => x.id !== r.id));
    } catch (e) {
      this.error.set((e as Error).message);
    }
  }

  protected typeLabel = (t: string) => TYPE_LABELS[t] ?? t;
  protected date = (iso: string) =>
    new Date(iso).toLocaleString('ro-RO', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}
