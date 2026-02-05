import { Component, ChangeDetectionStrategy, signal, inject, effect } from '@angular/core';
import { Router } from '@angular/router';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { SupabaseService } from '../../services/supabase.service';
// FIX: The type `AuthError` is not available in the user's version of `@supabase/supabase-js`.
// import { AuthError } from '@supabase/supabase-js';
import { LoginDialogService } from '../../services/login-dialog.service';
import { DebugService } from '../../services/debug.service';

@Component({
  selector: 'app-login-dialog',
  templateUrl: './login.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, ReactiveFormsModule]
})
export class LoginComponent {
  loginDialogService = inject(LoginDialogService);
  
  isOpen = this.loginDialogService.isDialogOpen;
  activeTab = signal<'login' | 'register'>('login');
  loading = signal(false);
  errorMessage = signal<string | null>(null);
  successMessage = signal<string | null>(null);

  private fb: FormBuilder = inject(FormBuilder);
  private supabaseService = inject(SupabaseService);
  private router: Router = inject(Router);
  private debugService = inject(DebugService);

  constructor() {
    effect(() => {
      // When the dialog opens, set the active tab from the service and reset state
      if (this.isOpen()) {
        this.activeTab.set(this.loginDialogService.initialTab());
        this.resetState();

        if (this.debugService.isDebugMode) {
            console.log('%cDEBUG MODE ENABLED: Auto-filling login form.', 'color: orange; font-weight: bold;');
            this.loginForm.patchValue({
                email: 'bbb@bbb.com',
                password: 'bbb12345'
            });
        }
      }
    });
  }

  loginForm = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
  });

  registerForm = this.fb.group({
    fullName: ['', [Validators.required]],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]],
  });

  onBackdropClick(event: MouseEvent) {
    if ((event.target as HTMLElement).classList.contains('fixed')) {
      this.closeDialog();
    }
  }

  closeDialog() {
    this.loginDialogService.close();
  }
  
  private resetState() {
    this.errorMessage.set(null);
    this.successMessage.set(null);
    this.loginForm.reset();
    this.registerForm.reset();
  }

  setActiveTab(tab: 'login' | 'register'): void {
    this.activeTab.set(tab);
    this.resetState();
  }

  async onLogin() {
    if (this.loginForm.invalid) return;
    this.loading.set(true);
    this.errorMessage.set(null);

    try {
      const { email, password } = this.loginForm.value;
      const { error, profile } = await this.supabaseService.signInWithPassword(email!.trim(), password!);
      
      if (error) {
        throw error;
      }

      this.closeDialog();

      if (profile?.role === 'admin') {
        this.router.navigate(['/admin']);
      } else {
        // Successful user login can just close the dialog, letting them stay on the current page.
        // No explicit navigation needed unless we want to force a redirect.
      }
    } catch (e: unknown) {
      let message = 'errors.unexpected';
      if (e instanceof Error) {
        console.error('Login Error:', e.message);
        const lowerCaseMessage = e.message.toLowerCase();
        // FIX: Use duck-typing to check for AuthError as the type is not available.
        if (e.name === 'AuthError') {
          if (lowerCaseMessage.includes('invalid login credentials')) {
            message = 'errors.invalidCredentials';
          } else if (lowerCaseMessage.includes('database error querying schema')) {
            message = 'errors.serverConfig';
          }
        }
      } else {
        console.error('Unexpected Login Error:', e);
      }
      this.errorMessage.set(message);
    } finally {
      this.loading.set(false);
    }
  }

  async onRegister() {
    if (this.registerForm.invalid) return;
    this.loading.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);

    try {
      const { fullName, email, password } = this.registerForm.value;
      const { error } = await this.supabaseService.signUp({
        email: email!.trim(),
        password: password!,
        fullName: fullName!,
      });

      if (error) {
        throw error;
      }
      
      this.successMessage.set('errors.registrationSuccess');
      this.registerForm.reset();
    } catch (e: unknown) {
      let message = 'errors.unexpected';
      if (e instanceof Error) {
        console.error('Registration Error:', e.message);
        const lowerCaseMessage = e.message.toLowerCase();
        // FIX: Use duck-typing to check for AuthError as the type is not available.
        if (e.name === 'AuthError') {
          if (lowerCaseMessage.includes('user already registered')) {
            message = 'errors.emailExists';
          } else if (lowerCaseMessage.includes('is invalid')) {
            message = 'errors.invalidEmail';
          }
        }
      } else {
        console.error('Unexpected Registration Error:', e);
      }
      this.errorMessage.set(message);
    } finally {
      this.loading.set(false);
    }
  }

  async onGoogleLogin() {
    this.loading.set(true);
    this.errorMessage.set(null);
    try {
      const { error } = await this.supabaseService.signInWithGoogle();
      if (error) {
        throw error;
      }
    } catch (e: unknown) {
      if (e instanceof Error) {
        console.error('Google Login Error:', e.message);
      } else {
        console.error('Unexpected Google Login Error:', e);
      }
      this.errorMessage.set('errors.googleSignInFailed');
    } finally {
      if (this.errorMessage()) {
        this.loading.set(false);
      }
    }
  }
}