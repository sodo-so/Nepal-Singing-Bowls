import { Component, ChangeDetectionStrategy, signal, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { TranslationService } from '../../i18n/translation.service';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { CartService } from '../../services/cart.service';
import { SupabaseService } from '../../services/supabase.service';
import { LoginDialogService } from '../../services/login-dialog.service';
import { ErrorDialogService } from '../../services/error-dialog.service';

@Component({
  selector: 'app-header',
  templateUrl: './header.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, RouterLink]
})
export class HeaderComponent {
  isMenuOpen = signal(false);
  isLangMenuOpen = signal(false);
  isUserMenuOpen = signal(false);
  
  translationService = inject(TranslationService);
  cartService = inject(CartService);
  supabaseService = inject(SupabaseService);
  loginDialogService = inject(LoginDialogService);
  errorDialogService: ErrorDialogService = inject(ErrorDialogService);
  router: Router = inject(Router);

  cartCount = this.cartService.cartCount;
  user = this.supabaseService.user;
  canViewAdminPanel = this.supabaseService.canViewAdminPanel;
  isViewer = this.supabaseService.isViewer;
  unreadMessageCount = this.supabaseService.unreadMessageCount;

  navLinks = [
    { path: '/', labelKey: 'header.nav.home' },
    { path: '/shop', labelKey: 'header.nav.shop' },
    { path: '/courses', labelKey: 'header.nav.courses' },
    { path: '/about', labelKey: 'header.nav.about' },
    { path: '/contact', labelKey: 'header.nav.contact' },
  ];

  languages = this.translationService.supportedLanguages;

  closeMenu(): void {
    this.isMenuOpen.set(false);
  }
  
  toggleMenu() {
    this.isMenuOpen.update(open => !open);
  }

  toggleLangMenu() {
    this.isLangMenuOpen.update(open => !open);
  }
  
  toggleUserMenu() {
    this.isUserMenuOpen.update(open => !open);
  }

  changeLanguage(langCode: string) {
    this.translationService.loadTranslations(langCode);
    this.isLangMenuOpen.set(false);
  }

  openLoginDialog(tab: 'login' | 'register') {
    this.loginDialogService.open(tab);
    this.closeMenu();
  }

  async signOut() {
    this.isUserMenuOpen.set(false);
    this.closeMenu();
    try {
      await this.supabaseService.signOut();
      this.router.navigate(['/']);
    } catch (error: unknown) {
      console.error("Logout failed:", error);
      let message = 'errors.unexpected';
      if (error instanceof Error) {
        message = error.message;
      }
      this.errorDialogService.open(message);
    }
  }
}