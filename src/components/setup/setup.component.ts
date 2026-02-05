import { Component, ChangeDetectionStrategy, signal, inject } from '@angular/core';
import { Router } from '@angular/router';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { SupabaseService } from '../../services/supabase.service';
// FIX: The type `AuthError` is not available in the user's version of `@supabase/supabase-js`.
// import { AuthError } from '@supabase/supabase-js';
import { CommonModule } from '@angular/common';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { ErrorDialogService } from '../../services/error-dialog.service';

@Component({
  selector: 'app-setup',
  imports: [ReactiveFormsModule, CommonModule, TranslatePipe],
  templateUrl: './setup.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SetupComponent {
  loading = signal(false);

  private fb: FormBuilder = inject(FormBuilder);
  private supabaseService = inject(SupabaseService);
  private router: Router = inject(Router);
  private errorDialogService: ErrorDialogService = inject(ErrorDialogService);

  setupForm = this.fb.group({
    fullName: ['', [Validators.required]],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8)]],
  });

  async onSubmit() {
    if (this.setupForm.invalid) return;
    this.loading.set(true);

    try {
      const { fullName, email, password } = this.setupForm.value;

      // 1. Sign up the user
      const { user, error: signUpError } = await this.supabaseService.signUp({
        email: email!.trim(),
        password: password!,
        fullName: fullName!,
      });

      if (signUpError) throw signUpError;
      if (!user) throw new Error('Sign up did not return a user.');

      // 2. Promote the new user to admin
      const { data: promoData, error: promoError } = await this.supabaseService.promoteToAdmin(user.id);

      if (promoError) throw promoError;
      
      if (promoData === 'User promoted to admin successfully.') {
          // 3. CRITICAL: Refresh the profile in the service to update the role to 'admin'
          await this.supabaseService.getProfile(user.id);
      
          // 4. Navigate to the admin dashboard
          this.router.navigate(['/admin']);
      } else {
        // This case might happen if there's a race condition and another admin was created.
        // Or if the user wasn't found, which shouldn't happen right after creation.
        throw new Error(promoData || 'Failed to promote user to admin.');
      }

    } catch (e: unknown) {
      let message = 'errors.setupUnexpected';
      console.error('Setup Error:', e);
      // FIX: Refactor to check for `Error` instance before accessing `e.message` to satisfy TypeScript's type checker for `unknown` types.
      if (e instanceof Error) {
        // FIX: Use duck-typing to check for AuthError as the type is not available.
        if (e.name === 'AuthError') {
          if (e.message.toLowerCase().includes('user already registered')) {
            message = 'errors.setupEmailExists';
          } else if (e.message.toLowerCase().includes('password should be at least')) {
            message = 'errors.setupWeakPassword';
          }
        } else {
          message = e.message;
        }
      }
      
      this.errorDialogService.open(message);
    } finally {
      this.loading.set(false);
    }
  }
}
