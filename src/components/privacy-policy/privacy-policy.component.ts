import { Component, ChangeDetectionStrategy, inject, computed } from '@angular/core';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { SupabaseService } from '../../services/supabase.service';

@Component({
  selector: 'app-privacy-policy',
  templateUrl: './privacy-policy.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe]
})
export class PrivacyPolicyComponent {
  supabaseService = inject(SupabaseService);

  policyContent = computed(() => {
    return this.supabaseService.siteContent()['privacy_policy']?.content;
  });
}