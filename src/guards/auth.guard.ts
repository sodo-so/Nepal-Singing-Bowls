import { inject } from '@angular/core';
import { CanActivateFn, Router, UrlTree } from '@angular/router';
import { SupabaseService } from '../services/supabase.service';
import { LoginDialogService } from '../services/login-dialog.service';

export const authGuard: CanActivateFn = async (): Promise<boolean | UrlTree> => {
  const supabaseService = inject(SupabaseService);
  const router: Router = inject(Router);
  const loginDialogService = inject(LoginDialogService);

  await supabaseService.authReady;

  if (supabaseService.user()) {
    return true;
  }

  // Open the login dialog and redirect to the home page if not logged in
  loginDialogService.open('login');
  return router.createUrlTree(['/']);
};
