import { Component, ChangeDetectionStrategy, inject, OnInit } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { TranslationService } from './i18n/translation.service';
import { LoginComponent } from './components/login/login.component';
import { ConfirmationDialogComponent } from './components/confirmation-dialog/confirmation-dialog.component';
import { SupabaseService } from './services/supabase.service';
import { ErrorDialogComponent } from './components/error-dialog/error-dialog.component';
import { GeminiApiKeyDialogComponent } from './components/gemini-api-key-dialog/gemini-api-key-dialog.component';

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterOutlet,
    LoginComponent,
    ConfirmationDialogComponent,
    ErrorDialogComponent,
    GeminiApiKeyDialogComponent,
  ],
})
export class AppComponent implements OnInit {
  private translationService = inject(TranslationService);
  private supabaseService = inject(SupabaseService);
  private router: Router = inject(Router);

  async ngOnInit() {
    // The TranslationService now handles loading the default/stored language in its constructor.

    // Initial setup guard logic moved here for async execution
    await this.supabaseService.authReady;
    const adminExists = await this.supabaseService.checkAdminExists();
    const currentUrl = this.router.url.split('?')[0]; // Ignore query params

    if (!adminExists && currentUrl !== '/setup') {
      this.router.navigate(['/setup']);
    } else if (adminExists && currentUrl === '/setup') {
      this.router.navigate(['/']);
    }
  }
}