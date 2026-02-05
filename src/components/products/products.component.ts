import { Component, ChangeDetectionStrategy, signal, computed, inject, OnInit, OnDestroy } from '@angular/core';
import { Product } from '../../models/product.model';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { CartService } from '../../services/cart.service';
import { SupabaseService } from '../../services/supabase.service';
import { TranslationService } from '../../i18n/translation.service';
// FIX: The type `RealtimeChannel` is not available in the user's version of `@supabase/supabase-js`.
// import type { RealtimeChannel } from '@supabase/supabase-js';

type Status = 'loading' | 'success' | 'error';

@Component({
  selector: 'app-products',
  imports: [TranslatePipe],
  templateUrl: './products.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductsComponent implements OnInit, OnDestroy {
  cartService = inject(CartService);
  supabaseService = inject(SupabaseService);
  translationService = inject(TranslationService);
  justAddedProductId = signal<number | null>(null);

  products = signal<Product[]>([]);
  status = signal<Status>('loading');

  categoryFilter = signal('All');
  searchTerm = signal('');

  // FIX: Use `any` type for `productChangesChannel` as `RealtimeChannel` is not available.
  private productChangesChannel: any | null = null;

  filteredProducts = computed(() => {
    const category = this.categoryFilter();
    const term = this.searchTerm().toLowerCase();
    
    let filtered = this.products();

    if (category !== 'All') {
      filtered = filtered.filter(p => p.category === category);
    }
    
    if (term) {
        filtered = filtered.filter(product => {
            const name = Object.values(product.name || {}).join(' ').toLowerCase();
            const description = Object.values(product.description || {}).join(' ').toLowerCase();
            const note = Object.values(product.note || {}).join(' ').toLowerCase();
            return name.includes(term) || description.includes(term) || note.includes(term);
        });
    }

    return filtered;
  });

  async ngOnInit() {
    this.status.set('loading');
    const { data, error } = await this.supabaseService.getProducts(1, 1000);
    if (error) {
      console.error('Error fetching products:', error.message);
      this.status.set('error');
    } else {
      this.products.set(data || []);
      this.status.set('success');
      
      this.productChangesChannel = this.supabaseService.subscribeToTableChanges(
        ['products'], 
        this.supabaseService.getPublicRealtimeListUpdater(this.products)
      );
    }
  }

  ngOnDestroy(): void {
    if (this.productChangesChannel) {
      this.supabaseService.unsubscribeFromChannel(this.productChangesChannel);
    }
  }

  setCategoryFilter(category: string) {
    this.categoryFilter.set(category);
  }
  
  onSearch(event: Event) {
    this.searchTerm.set((event.target as HTMLInputElement).value);
  }

  addToCart(product: Product) {
    this.cartService.addToCart(product);
    this.justAddedProductId.set(product.id!);
    setTimeout(() => {
      if (this.justAddedProductId() === product.id) {
        this.justAddedProductId.set(null);
      }
    }, 1500);
  }
}
