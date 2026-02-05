import { Component, ChangeDetectionStrategy, inject } from '@angular/core';
import { ConfirmationDialogService } from '../../services/confirmation-dialog.service';
import { TranslatePipe } from '../../i18n/translate.pipe';

@Component({
  selector: 'app-confirmation-dialog',
  imports: [TranslatePipe],
  templateUrl: './confirmation-dialog.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConfirmationDialogComponent {
  dialogService = inject(ConfirmationDialogService);
  isOpen = this.dialogService.isDialogOpen;
  messageKey = this.dialogService.messageKey;
  messageParams = this.dialogService.messageParams;

  onBackdropClick(event: MouseEvent) {
    if ((event.target as HTMLElement).classList.contains('fixed')) {
      this.onCancel();
    }
  }

  onConfirm() {
    this.dialogService.confirm();
  }

  onCancel() {
    this.dialogService.cancel();
  }
}