import { Component, ChangeDetectionStrategy, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '../../../i18n/translate.pipe';
import { SupabaseService } from '../../../services/supabase.service';
import { TranslationService } from '../../../i18n/translation.service';

@Component({
  selector: 'app-admin-header',
  imports: [TranslatePipe, RouterLink],
  templateUrl: './admin-header.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminHeaderComponent {
  supabaseService = inject(SupabaseService);
  translationService = inject(TranslationService);
  router: Router = inject(Router);

  user = this.supabaseService.user;
  isLangMenuOpen = signal(false);

  languages = this.translationService.supportedLanguages;

  toggleLangMenu() {
    this.isLangMenuOpen.update((open) => !open);
  }

  changeLanguage(langCode: string) {
    this.translationService.loadTranslations(langCode);
    this.isLangMenuOpen.set(false);
  }

  async signOut() {
    await this.supabaseService.signOut();
    this.router.navigate(['/']);
  }
}