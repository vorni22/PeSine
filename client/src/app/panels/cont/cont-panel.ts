import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../core/auth.service';

@Component({
  selector: 'app-cont-panel',
  imports: [FormsModule],
  template: `
    <h2>Cont</h2>
    @if (auth.user(); as u) {
      <p>Ești conectat ca <strong>{{ u.name || u.email }}</strong>.</p>
    } @else {
      <form (ngSubmit)="submit()">
        <label>Nume (opțional)</label>
        <input name="name" [(ngModel)]="name" maxlength="50" />
        <label>Email</label>
        <input name="email" type="email" [(ngModel)]="email" required autocomplete="email" />
        <label>Parolă (minim 8 caractere)</label>
        <input name="password" type="password" [(ngModel)]="password" required autocomplete="new-password" />
        <div class="actions">
          <button type="submit" [disabled]="busy()">Creează cont</button>
        </div>
      </form>
      @if (error()) {
        <p class="error">{{ error() }}</p>
      }
    }
  `,
  styles: `
    .actions { margin-top: 0.9rem; }
  `,
})
export class ContPanel {
  protected readonly auth = inject(AuthService);
  protected name = '';
  protected email = '';
  protected password = '';
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  protected async submit(): Promise<void> {
    this.error.set('');
    this.busy.set(true);
    try {
      await this.auth.register(this.email, this.password, this.name);
      this.password = '';
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.busy.set(false);
    }
  }
}
