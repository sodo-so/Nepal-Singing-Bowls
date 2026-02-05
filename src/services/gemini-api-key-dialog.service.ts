import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class GeminiApiKeyDialogService {
  isDialogOpen = signal(false);
  private resolvePromise?: (value: boolean) => void;

  open(): Promise<boolean> {
    this.isDialogOpen.set(true);
    return new Promise<boolean>((resolve) => {
      this.resolvePromise = resolve;
    });
  }

  close(keyWasSet: boolean) {
    this.isDialogOpen.set(false);
    if (this.resolvePromise) {
      this.resolvePromise(keyWasSet);
      this.resolvePromise = undefined;
    }
  }
}
