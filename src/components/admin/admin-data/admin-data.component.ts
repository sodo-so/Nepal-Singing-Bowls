import { Component, ChangeDetectionStrategy, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TranslatePipe } from '../../../i18n/translate.pipe';
import { SupabaseService } from '../../../services/supabase.service';
import { ConfirmationDialogService } from '../../../services/confirmation-dialog.service';
import { ErrorDialogService } from '../../../services/error-dialog.service';
import { GeminiService } from '../../../services/gemini.service';
import { GeminiApiKeyDialogService } from '../../../services/gemini-api-key-dialog.service';

@Component({
  selector: 'app-admin-data',
  imports: [CommonModule, TranslatePipe],
  templateUrl: './admin-data.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminDataComponent {
  supabaseService = inject(SupabaseService);
  confirmationDialogService = inject(ConfirmationDialogService);
  errorDialogService: ErrorDialogService = inject(ErrorDialogService);
  geminiService = inject(GeminiService);
  geminiApiKeyDialogService = inject(GeminiApiKeyDialogService);

  isExporting = signal(false);
  isImporting = signal(false);
  successMessage = signal<string | null>(null);

  selectedFile = signal<File | null>(null);
  fileContent = signal<string | null>(null);
  
  isGeminiKeySet = this.geminiService.isClientInitialized;
  isFullAdmin = this.supabaseService.isAdmin;

  async exportData() {
    this.isExporting.set(true);
    this.successMessage.set(null);
    try {
      const data = await this.supabaseService.exportAllData();
      const jsonString = JSON.stringify(data, null, 2);
      const blob = new Blob([jsonString], { type: 'application/json' });
      const url = window.URL.createObjectURL(blob);
      
      const a = document.createElement('a');
      a.href = url;
      a.download = `nepal-singing-bowls-backup-${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(a);
      a.click();

      // Add a small delay to ensure the browser has initiated the download before cleanup.
      setTimeout(() => {
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
      }, 100);

    } catch (e: unknown) {
      let message = 'errors.unexpected';
      if (e instanceof Error) {
        message = e.message;
      } else if (e && typeof e === 'object' && 'message' in e && typeof (e as { message: unknown }).message === 'string') {
        message = (e as { message: string }).message;
      }
      this.errorDialogService.open(message);
    } finally {
      this.isExporting.set(false);
    }
  }

  onFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files[0]) {
      const file = input.files[0];
      this.selectedFile.set(file);

      const reader = new FileReader();
      reader.onload = (e) => {
        this.fileContent.set(e.target?.result as string);
      };
      reader.readAsText(file);
    }
  }

  async importData() {
    if (!this.fileContent()) {
      this.errorDialogService.open('admin.data.noFile');
      return;
    }
    
    const confirmed = await this.confirmationDialogService.open('dialog.confirm.messages.importData');
    if (!confirmed) return;

    this.isImporting.set(true);
    this.successMessage.set(null);

    try {
      const { data, error } = await this.supabaseService.importDatabaseBackup(this.fileContent()!);
      if (error) throw error;

      this.successMessage.set('admin.data.importSuccess');
      setTimeout(() => location.reload(), 2000);

    } catch (e: unknown) {
      let message = 'errors.unexpected';
      if (e instanceof Error) {
        message = e.message;
      } else if (e && typeof e === 'object' && 'message' in e && typeof (e as { message: unknown }).message === 'string') {
        message = (e as { message: string }).message;
      }
      this.errorDialogService.open(message);
      this.isImporting.set(false);
    } 
    // Do not set isImporting to false on success, as the page will reload.
  }

  openApiKeyDialog() {
    this.geminiApiKeyDialogService.open();
  }

  clearApiKey() {
    this.geminiService.clearApiKey();
  }
}
