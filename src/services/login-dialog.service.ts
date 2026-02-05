import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class LoginDialogService {
  isDialogOpen = signal(false);
  initialTab = signal<'login' | 'register'>('login');

  open(tab: 'login' | 'register' = 'login') {
    this.initialTab.set(tab);
    this.isDialogOpen.set(true);
  }

  close() {
    this.isDialogOpen.set(false);
  }
}
