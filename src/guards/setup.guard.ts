import { inject } from '@angular/core';
import { CanActivateFn, Router, UrlTree } from '@angular/router';
import { SupabaseService } from '../services/supabase.service';

export const setupGuard: CanActivateFn = async (): Promise<boolean | UrlTree> => {
  const supabaseService = inject(SupabaseService);
  const router: Router = inject(Router);

  const adminExists = await supabaseService.checkAdminExists();

  if (!adminExists) {
    return true; // Allow access to setup page
  }

  // Admin exists, redirect to home
  return router.createUrlTree(['/']);
};
