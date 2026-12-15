import { computed, Injectable, signal } from '@angular/core';
import { api, tokenStorage } from './api';

export interface User {
  id: string;
  email: string;
  name: string | null;
  role: 'utilizator' | 'administrator';
}

interface AuthResponse {
  token: string;
  user: User;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  readonly user = signal<User | null>(null);
  readonly loggedIn = computed(() => this.user() !== null);

  async register(email: string, password: string, name: string): Promise<void> {
    this.setSession(await api<AuthResponse>('/auth/register', { method: 'POST', body: { email, password, name } }));
  }

  private setSession(res: AuthResponse): void {
    tokenStorage.set(res.token);
    this.user.set(res.user);
  }
}
