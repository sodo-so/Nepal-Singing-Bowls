import { Component, ChangeDetectionStrategy, inject, computed } from '@angular/core';
import { Router } from '@angular/router';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { SupabaseService } from '../../services/supabase.service';

@Component({
  selector: 'app-hero',
  templateUrl: './hero.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe]
})
export class HeroComponent {
  router: Router = inject(Router);
  supabaseService = inject(SupabaseService);

  heroImage = computed(() => {
    const defaultImage = 'https://picsum.photos/id/15/1800/1200';
    return this.supabaseService.siteContent()['hero_background']?.content?.image_url || defaultImage;
  });
  
  heroTitle = computed(() => {
    return this.supabaseService.siteContent()['hero_title']?.content || 'hero.defaultTitle';
  });

  heroSubtitle = computed(() => {
    return this.supabaseService.siteContent()['hero_subtitle']?.content || 'hero.defaultSubtitle';
  });

  explore() {
    this.router.navigate(['/shop']);
  }
}