import { Component, ChangeDetectionStrategy, inject, signal, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { CartService } from '../../services/cart.service';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { SupabaseService } from '../../services/supabase.service';
import { LoginDialogService } from '../../services/login-dialog.service';
import { ErrorDialogService } from '../../services/error-dialog.service';

@Component({
  selector: 'app-checkout',
  templateUrl: './checkout.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, ReactiveFormsModule],
})
export class CheckoutComponent implements OnInit {
  cartService = inject(CartService);
  supabaseService = inject(SupabaseService);
  router: Router = inject(Router);
  loginDialogService = inject(LoginDialogService);
  errorDialogService: ErrorDialogService = inject(ErrorDialogService);
  private fb: FormBuilder = inject(FormBuilder);

  cartItems = this.cartService.cartItems;
  cartTotal = this.cartService.cartTotal;
  
  orderPlaced = signal(false);
  isSubmitting = signal(false);
  
  shippingForm = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    fullName: ['', Validators.required],
    address: ['', Validators.required],
    city: ['', Validators.required],
    country: ['Nepal', Validators.required],
    zip: ['', Validators.required],
  });

  ngOnInit(): void {
    const user = this.supabaseService.user();
    const profile = this.supabaseService.profile();
    if (user && profile) {
      this.shippingForm.patchValue({
        email: user.email,
        fullName: profile.full_name
      });
    }
  }

  async placeOrder() {
    if (this.shippingForm.invalid) {
      this.shippingForm.markAllAsTouched();
      return;
    }
    
    const user = this.supabaseService.user();
    if (!user) {
        this.errorDialogService.open('errors.loginRequired');
        this.loginDialogService.open('login');
        return;
    }

    this.isSubmitting.set(true);

    try {
      const { error } = await this.supabaseService.createOrder(
          user.id,
          this.cartTotal(),
          this.shippingForm.value,
          this.cartItems()
      );

      if (error) throw error;

      this.cartService.clearCart();
      this.orderPlaced.set(true);
      window.scrollTo(0, 0);

    } catch(e: unknown) {
      let message = 'errors.placeOrderFailed';
      if (e instanceof Error) {
        message = e.message;
      } else if (e && typeof e === 'object' && 'message' in e && typeof (e as { message: unknown }).message === 'string') {
        message = (e as { message: string }).message;
      }
      this.errorDialogService.open(message);
    } finally {
        this.isSubmitting.set(false);
    }
  }

  onNavigateHome() {
    this.router.navigate(['/']);
  }
}