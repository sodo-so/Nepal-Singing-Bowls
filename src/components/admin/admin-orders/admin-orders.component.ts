import { Component, ChangeDetectionStrategy, signal, inject, OnInit, computed, OnDestroy, effect } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { TranslatePipe } from '../../../i18n/translate.pipe';
import { SupabaseService } from '../../../services/supabase.service';
import { Order } from '../../../models/order.model';
import { UserMessage } from '../../../models/user-message.model';
import { ConfirmationDialogService } from '../../../services/confirmation-dialog.service';
// FIX: The type `RealtimeChannel` is not available in the user's version of `@supabase/supabase-js`.
// import type { RealtimeChannel } from '@supabase/supabase-js';
import { ErrorDialogService } from '../../../services/error-dialog.service';

type Status = 'loading' | 'success' | 'error';

@Component({
  selector: 'app-admin-orders',
  imports: [ReactiveFormsModule, TranslatePipe, CommonModule],
  templateUrl: './admin-orders.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminOrdersComponent implements OnInit, OnDestroy {
  supabaseService = inject(SupabaseService);
  confirmationDialogService = inject(ConfirmationDialogService);
  errorDialogService: ErrorDialogService = inject(ErrorDialogService);
  private fb: FormBuilder = inject(FormBuilder);

  status = signal<Status>('loading');
  errorMessage = signal<string | null>(null);
  isSubmitting = signal(false);
  readonly pageSize = 20;

  orders = signal<Order[]>([]);
  ordersPage = signal(1);
  ordersTotalCount = signal(0);
  ordersTotalPages = computed(() => Math.ceil(this.ordersTotalCount() / this.pageSize));

  editingOrder = signal<Order | null>(null);
  orderMessageHistory = signal<UserMessage[]>([]);

  orderStatuses = ['Pending', 'Processing', 'Shipped', 'Delivered', 'Cancelled'];
  isFullAdmin = this.supabaseService.isAdmin;

  // FIX: Use `any` type for `orderChangesChannel` as `RealtimeChannel` is not available.
  private orderChangesChannel: any | null = null;
  
  orderManagementForm = this.fb.group({
    status: [''],
    message: ['']
  });

  constructor() {
    effect(() => {
      if (!this.isFullAdmin()) {
        this.orderManagementForm.disable();
      } else {
        this.orderManagementForm.enable();
      }
    });
  }

  async ngOnInit() {
    await this.supabaseService.authReady;
    this.loadOrders();
    this.setupRealtimeListeners();
  }

  ngOnDestroy(): void {
    if (this.orderChangesChannel) {
      this.supabaseService.unsubscribeFromChannel(this.orderChangesChannel);
    }
  }

  setupRealtimeListeners() {
    this.orderChangesChannel = this.supabaseService.subscribeToTableChanges(
      ['orders', 'order_items'],
      (payload) => {
        if (payload.eventType === 'DELETE' && payload.table === 'orders') {
          const deletedOrderId = payload.old.id;
          if (this.orders().some(o => o.id === deletedOrderId)) {
            this.orders.update(current => current.filter(o => o.id !== deletedOrderId));
            this.ordersTotalCount.update(c => c - 1);
          }
        } else {
          // For INSERT, UPDATE, or changes in order_items, a full reload is the safest way 
          // to ensure all joined data (like profiles and product names) is up-to-date.
          this.loadOrders();
        }
      }
    );
  }

  async loadOrders() {
    this.status.set('loading');
    this.errorMessage.set(null);
    const { data, error, count } = await this.supabaseService.getAllOrders(this.ordersPage(), this.pageSize);
     if (error) { 
       this.errorMessage.set(error.message);
       this.status.set('error'); 
      } 
     else {
       this.orders.set(data || []);
       this.ordersTotalCount.set(count || 0);
       this.status.set('success');
     }
  }

  cancelEdit() {
    this.editingOrder.set(null);
    this.orderMessageHistory.set([]);
    this.orderManagementForm.reset();
  }
  
  async editOrder(order: Order) {
    if (this.editingOrder()?.id === order.id) { this.cancelEdit(); return; }
    this.cancelEdit();
    this.editingOrder.set(order);
    this.orderManagementForm.patchValue({ status: order.status });
    const { data } = await this.supabaseService.getMessagesForOrder(order.id);
    this.orderMessageHistory.set(data || []);
    setTimeout(() => {
      const element = document.getElementById(`edit-order-form-${order.id}`);
      if (element) {
        const header = document.querySelector('app-admin-header');
        const headerHeight = header ? header.getBoundingClientRect().height : 96;
        const yOffset = 24; // an extra 24px margin
        const elementPosition = element.getBoundingClientRect().top + window.scrollY;
        const offsetPosition = elementPosition - headerHeight - yOffset;
        window.scrollTo({ top: offsetPosition, behavior: 'smooth' });
      }
    }, 0);
  }

  async saveOrderUpdate(order: Order) {
    if (this.orderManagementForm.invalid || !this.isFullAdmin()) return;
    this.isSubmitting.set(true);
    const { status, message } = this.orderManagementForm.value;

    try {
      if (status && status !== order.status) {
        const { error } = await this.supabaseService.updateOrderStatus(order.id, status);
        if (error) throw error;
      }
      if (message?.trim()) {
        const { error } = await this.supabaseService.sendMessageToUser(order.user_id, order.id, message.trim());
        if (error) throw error;

        this.orderManagementForm.get('message')?.reset();
        const { data } = await this.supabaseService.getMessagesForOrder(order.id);
        this.orderMessageHistory.set(data || []);
      }
      
      await this.loadOrders();
      const updatedOrder = this.orders().find(o => o.id === order.id);
      if (updatedOrder) {
        this.editingOrder.set(updatedOrder);
        this.orderManagementForm.patchValue({ status: updatedOrder.status });
        this.orderManagementForm.markAsPristine();
      } else {
        this.cancelEdit();
      }

    } catch (e: unknown) {
      console.error('Failed to update order:', e);
      let message = 'errors.saveFailed';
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

  async deleteOrder(id: number | undefined) {
    if (!id || !this.isFullAdmin()) return;
    const confirmed = await this.confirmationDialogService.open('dialog.confirm.messages.deleteOrder');
    if (!confirmed) return;
    this.isSubmitting.set(true);
    try {
      const { error } = await this.supabaseService.deleteOrder(id);
      if (error) throw error;

      this.loadOrders();
      if (this.editingOrder()?.id === id) this.cancelEdit();

    } catch (e: unknown) {
      console.error('Error deleting order:', e); 
      let message = 'errors.deleteFailed';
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

  getOrderStatusClass(status: string): string {
    switch (status) {
      case 'Pending': return 'bg-yellow-900 text-yellow-300';
      case 'Processing': return 'bg-blue-900 text-blue-300';
      case 'Shipped': case 'Delivered': return 'bg-green-900 text-green-300';
      case 'Cancelled': return 'bg-red-900 text-red-300';
      default: return 'bg-gray-700 text-gray-300';
    }
  }

  goToPage(page: number) {
    if (page < 1 || page > this.ordersTotalPages()) return;
    this.ordersPage.set(page);
    this.loadOrders();
  }
}
