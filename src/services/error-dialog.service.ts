import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class ErrorDialogService {
  isDialogOpen = signal(false);
  message = signal('');

  open(message: string) {
    this.message.set(message);
    this.isDialogOpen.set(true);
  }

  close() {
    this.isDialogOpen.set(false);
    this.message.set('');
  }
}
