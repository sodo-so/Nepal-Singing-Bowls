import { Component, ChangeDetectionStrategy, signal, inject, OnInit } from '@angular/core';
import { CommonModule, NgOptimizedImage } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { SupabaseService } from '../../services/supabase.service';
import { Order } from '../../models/order.model';
import { LoginDialogService } from '../../services/login-dialog.service';

type Status = 'checking-auth' | 'loading' | 'success' | 'empty' | 'error';

@Component({
  selector: 'app-purchases',
  templateUrl: './purchases.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, TranslatePipe, NgOptimizedImage, RouterLink],
})
export class PurchasesComponent implements OnInit {
  supabaseService = inject(SupabaseService);
  router: Router = inject(Router);
  loginDialogService = inject(LoginDialogService);
  orders = signal<Order[]>([]);
  status = signal<Status>('checking-auth');

  async ngOnInit() {
    this.status.set('checking-auth');
    await this.supabaseService.authReady;

    if (!this.supabaseService.user()) {
      this.loginDialogService.open('login');
      this.router.navigate(['/']);
      return;
    }

    this.status.set('loading');
    const { data, error } = await this.supabaseService.getOrdersForUser();
    if (error) {
      console.error('Error fetching orders:', error.message);
      this.status.set('error');
    } else {
      this.orders.set(data || []);
      this.status.set(data && data.length > 0 ? 'success' : 'empty');
    }
  }
}
