import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { SupabaseService } from '../services/supabase.service';

export const adminGuard: CanActivateFn = async () => {
  const supabaseService = inject(SupabaseService);
  const router: Router = inject(Router);

  await supabaseService.authReady;

  if (supabaseService.canViewAdminPanel()) {
    return true;
  }

  // Redirect to the home page if not an admin
  router.navigate(['/']);
  return false;
};
