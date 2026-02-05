import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class ConfirmationDialogService {
  isDialogOpen = signal(false);
  messageKey = signal('');
  messageParams = signal<Record<string, string>>({});

  private resolvePromise?: (value: boolean) => void;

  open(
    messageKey: string,
    messageParams: Record<string, string> = {}
  ): Promise<boolean> {
    this.messageKey.set(messageKey);
    this.messageParams.set(messageParams);
    this.isDialogOpen.set(true);
    return new Promise<boolean>((resolve) => {
      this.resolvePromise = resolve;
    });
  }

  confirm() {
    this.isDialogOpen.set(false);
    if (this.resolvePromise) {
      this.resolvePromise(true);
    }
  }

  cancel() {
    this.isDialogOpen.set(false);
    if (this.resolvePromise) {
      this.resolvePromise(false);
    }
  }
}
