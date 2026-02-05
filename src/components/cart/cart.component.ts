import { Component, ChangeDetectionStrategy, inject } from '@angular/core';
import { CartService } from '../../services/cart.service';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-cart',
  templateUrl: './cart.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, RouterLink],
})
export class CartComponent {
  cartService = inject(CartService);
  cartItems = this.cartService.cartItems;
  cartTotal = this.cartService.cartTotal;

  updateQuantity(id: number, event: Event) {
    const quantity = parseInt((event.target as HTMLInputElement).value, 10);
    if (!isNaN(quantity)) {
      this.cartService.updateQuantity(id, quantity);
    }
  }

  removeItem(id: number) {
    this.cartService.removeFromCart(id);
  }
}