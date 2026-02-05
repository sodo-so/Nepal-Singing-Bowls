import { Component, ChangeDetectionStrategy, inject, computed } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { SupabaseService } from '../../services/supabase.service';

@Component({
  selector: 'app-footer',
  templateUrl: './footer.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, RouterLink]
})
export class FooterComponent {
  supabaseService = inject(SupabaseService);

  twitterUrl = computed(() => this.supabaseService.siteContent()['social_twitter_url']?.content?.url || '#');
  facebookUrl = computed(() => this.supabaseService.siteContent()['social_facebook_url']?.content?.url || '#');
  instagramUrl = computed(() => this.supabaseService.siteContent()['social_instagram_url']?.content?.url || '#');
}