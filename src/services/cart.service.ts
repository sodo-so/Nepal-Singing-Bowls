import { Injectable, signal, computed, effect, inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Product } from '../models/product.model';
import { CartItem } from '../models/cart-item.model';

@Injectable({ providedIn: 'root' })
export class CartService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly storageKey = 'nepal-singing-bowls-cart';

  cartItems = signal<CartItem[]>([]);

  cartCount = computed(() => 
    this.cartItems().reduce((acc, item) => acc + item.quantity, 0)
  );

  cartTotal = computed(() => 
    this.cartItems().reduce((acc, item) => acc + item.product.price * item.quantity, 0)
  );

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      try {
        const storedCart = localStorage.getItem(this.storageKey);
        if (storedCart) {
          this.cartItems.set(JSON.parse(storedCart));
        }
      } catch (e) {
        console.error('Error reading cart from localStorage', e);
        this.cartItems.set([]); 
      }
    }

    effect(() => {
      if (isPlatformBrowser(this.platformId)) {
        try {
          localStorage.setItem(this.storageKey, JSON.stringify(this.cartItems()));
        } catch (e) {
          console.error('Error saving cart to localStorage', e);
        }
      }
    });
  }

  addToCart(product: Product): void {
    this.cartItems.update(items => {
      const itemInCart = items.find(item => item.product.id === product.id);
      if (itemInCart) {
        return items.map(item => 
          item.product.id === product.id 
            ? { ...item, quantity: item.quantity + 1 } 
            : item
        );
      }
      return [...items, { product, quantity: 1 }];
    });
  }

  updateQuantity(productId: number, quantity: number): void {
    this.cartItems.update(items => 
      items
        .map(item => 
          item.product.id === productId ? { ...item, quantity } : item
        )
        .filter(item => item.quantity > 0)
    );
  }

  removeFromCart(productId: number): void {
    this.cartItems.update(items => items.filter(item => item.product.id !== productId));
  }

  clearCart(): void {
    this.cartItems.set([]);
  }
}