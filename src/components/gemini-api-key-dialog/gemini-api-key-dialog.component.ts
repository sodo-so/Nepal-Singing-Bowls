import { Component, ChangeDetectionStrategy, inject } from '@angular/core';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { GeminiApiKeyDialogService } from '../../services/gemini-api-key-dialog.service';
import { GeminiService } from '../../services/gemini.service';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-gemini-api-key-dialog',
  imports: [TranslatePipe, FormsModule],
  templateUrl: './gemini-api-key-dialog.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GeminiApiKeyDialogComponent {
  dialogService = inject(GeminiApiKeyDialogService);
  geminiService = inject(GeminiService);
  isOpen = this.dialogService.isDialogOpen;
  apiKey: string = '';

  onBackdropClick(event: MouseEvent) {
    if ((event.target as HTMLElement).classList.contains('fixed')) {
      this.onCancel();
    }
  }

  onSave() {
    if (this.apiKey.trim()) {
      this.geminiService.setApiKey(this.apiKey.trim());
      this.dialogService.close(true);
      this.apiKey = '';
    }
  }

  onCancel() {
    this.dialogService.close(false);
    this.apiKey = '';
  }
}