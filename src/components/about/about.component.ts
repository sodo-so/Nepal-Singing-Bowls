import { Component, ChangeDetectionStrategy, inject, computed } from '@angular/core';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { SupabaseService } from '../../services/supabase.service';

@Component({
  selector: 'app-about',
  templateUrl: './about.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe]
})
export class AboutComponent {
  supabaseService = inject(SupabaseService);

  // Images
  originsImage = computed(() => {
    const defaultImage = 'https://picsum.photos/id/1043/800/600';
    return this.supabaseService.siteContent()['about_origins_image']?.content?.image_url || defaultImage;
  });

  sevenMetalsImage = computed(() => {
    const defaultImage = 'https://picsum.photos/id/225/800/600';
    return this.supabaseService.siteContent()['about_seven_metals_image']?.content?.image_url || defaultImage;
  });

  // Text Content
  title = computed(() => this.supabaseService.siteContent()['about_title']?.content);
  subtitle = computed(() => this.supabaseService.siteContent()['about_subtitle']?.content);
  originsTitle = computed(() => this.supabaseService.siteContent()['about_origins_title']?.content);
  originsContent = computed(() => this.supabaseService.siteContent()['about_origins_content']?.content);
  sevenMetalsTitle = computed(() => this.supabaseService.siteContent()['about_seven_metals_title']?.content);
  sevenMetalsContent = computed(() => this.supabaseService.siteContent()['about_seven_metals_content']?.content);
  quoteContent = computed(() => this.supabaseService.siteContent()['about_quote_content']?.content);
  quoteAuthor = computed(() => this.supabaseService.siteContent()['about_quote_author']?.content);
}