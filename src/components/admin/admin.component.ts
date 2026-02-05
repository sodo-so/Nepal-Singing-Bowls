import { Component, ChangeDetectionStrategy, signal, OnInit, inject } from '@angular/core';
import { Router } from '@angular/router';
import { SupabaseService } from '../../services/supabase.service';
import { AdminHeaderComponent } from './admin-header/admin-header.component';
import { AdminProductsComponent } from './admin-products/admin-products.component';
import { AdminCoursesComponent } from './admin-courses/admin-courses.component';
import { AdminTestimonialsComponent } from './admin-testimonials/admin-testimonials.component';
import { AdminOrdersComponent } from './admin-orders/admin-orders.component';
import { AdminSiteContentComponent } from './admin-site-content/admin-site-content.component';
import { AdminPoliciesComponent } from './admin-policies/admin-policies.component';
import { AdminUsersComponent } from './admin-users/admin-users.component';
import { AdminContactComponent } from './admin-contact/admin-contact.component';
import { AdminDataComponent } from './admin-data/admin-data.component';
import { TranslatePipe } from '../../i18n/translate.pipe';

type Section =
  | 'products'
  | 'courses'
  | 'testimonials'
  | 'orders'
  | 'users'
  | 'siteContent'
  | 'contact'
  | 'policies'
  | 'data';

@Component({
  selector: 'app-admin',
  templateUrl: './admin.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AdminHeaderComponent,
    AdminProductsComponent,
    AdminCoursesComponent,
    AdminTestimonialsComponent,
    AdminOrdersComponent,
    AdminSiteContentComponent,
    AdminPoliciesComponent,
    AdminUsersComponent,
    AdminContactComponent,
    AdminDataComponent,
    TranslatePipe,
  ],
})
export class AdminComponent implements OnInit {
  activeSection = signal<Section>('products');
  checkingAuth = signal(true);
  isMobileMenuOpen = signal(false);

  readonly sections: readonly Section[] = [
    'products',
    'courses',
    'testimonials',
    'orders',
    'users',
    'siteContent',
    'contact',
    'policies',
    'data',
  ];

  private supabaseService = inject(SupabaseService);
  private router: Router = inject(Router);

  async ngOnInit() {
    await this.supabaseService.authReady;
    if (!this.supabaseService.canViewAdminPanel()) {
      this.router.navigate(['/']);
    } else {
      this.checkingAuth.set(false);
    }
  }

  setSection(section: Section) {
    this.activeSection.set(section);
    this.isMobileMenuOpen.set(false);
  }

  toggleMobileMenu() {
    this.isMobileMenuOpen.update(o => !o);
  }
}
