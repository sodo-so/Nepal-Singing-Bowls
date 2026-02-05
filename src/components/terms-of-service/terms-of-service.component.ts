import { Component, ChangeDetectionStrategy, inject, computed } from '@angular/core';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { SupabaseService } from '../../services/supabase.service';

@Component({
  selector: 'app-terms-of-service',
  templateUrl: './terms-of-service.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe]
})
export class TermsOfServiceComponent {
  supabaseService = inject(SupabaseService);

  policyContent = computed(() => {
    return this.supabaseService.siteContent()['terms_of_service']?.content;
  });
}