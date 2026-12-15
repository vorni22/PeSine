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
      <p class="muted">{{ u.email }} · {{ u.role }}</p>
      <button class="secondary" (click)="auth.logout()">Deconectare</button>
    } @else {
      <div class="tabs">
        <button type="button" [class.secondary]="mode() !== 'login'" (click)="switch('login')">Autentificare</button>
        <button type="button" [class.secondary]="mode() !== 'register'" (click)="switch('register')">Cont nou</button>
      </div>
      <form (ngSubmit)="submit()">
        @if (mode() === 'register') {
          <label>Nume (opțional)</label>
          <input name="name" [(ngModel)]="name" maxlength="50" />
        }
        <label>Email</label>
        <input name="email" type="email" [(ngModel)]="email" required autocomplete="email" />
        <label>{{ mode() === 'register' ? 'Parolă (minim 8 caractere)' : 'Parolă' }}</label>
        <input
          name="password"
          type="password"
          [(ngModel)]="password"
          required
          [attr.autocomplete]="mode() === 'register' ? 'new-password' : 'current-password'"
        />
        <div class="actions">
          <button type="submit" [disabled]="busy()">{{ mode() === 'register' ? 'Creează cont' : 'Intră în cont' }}</button>
        </div>
      </form>
      @if (error()) {
        <p class="error">{{ error() }}</p>
      }
    }
  `,
  styles: `
    .tabs { display: flex; gap: 0.3rem; margin-bottom: 0.3rem; }
    .tabs button { flex: 1; }
    .actions { margin-top: 0.9rem; }
  `,
})
export class ContPanel {
  protected readonly auth = inject(AuthService);
  protected readonly mode = signal<'login' | 'register'>('login');
  protected name = '';
  protected email = '';
  protected password = '';
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  protected switch(mode: 'login' | 'register'): void {
    this.mode.set(mode);
    this.error.set('');
  }

  protected async submit(): Promise<void> {
    this.error.set('');
    this.busy.set(true);
    try {
      if (this.mode() === 'register') await this.auth.register(this.email, this.password, this.name);
      else await this.auth.login(this.email, this.password);
      this.password = '';
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.busy.set(false);
    }
  }
}
