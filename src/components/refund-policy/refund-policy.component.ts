import { Component, ChangeDetectionStrategy, inject, computed } from '@angular/core';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { SupabaseService } from '../../services/supabase.service';

@Component({
  selector: 'app-refund-policy',
  templateUrl: './refund-policy.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe]
})
export class RefundPolicyComponent {
  supabaseService = inject(SupabaseService);

  policyContent = computed(() => {
    return this.supabaseService.siteContent()['refund_policy']?.content;
  });
}