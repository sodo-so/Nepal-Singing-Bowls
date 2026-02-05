import { Component, ChangeDetectionStrategy, inject } from '@angular/core';
import { ErrorDialogService } from '../../services/error-dialog.service';
import { TranslatePipe } from '../../i18n/translate.pipe';

@Component({
  selector: 'app-error-dialog',
  imports: [TranslatePipe],
  templateUrl: './error-dialog.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ErrorDialogComponent {
  dialogService = inject(ErrorDialogService);
  isOpen = this.dialogService.isDialogOpen;
  message = this.dialogService.message;

  onBackdropClick(event: MouseEvent) {
    if ((event.target as HTMLElement).classList.contains('fixed')) {
      this.onClose();
    }
  }

  onClose() {
    this.dialogService.close();
  }
}