import { Routes } from '@angular/router';
import { ProductsComponent } from './components/products/products.component';
import { ContactComponent } from './components/contact/contact.component';
import { AboutComponent } from './components/about/about.component';
import { PrivacyPolicyComponent } from './components/privacy-policy/privacy-policy.component';
import { RefundPolicyComponent } from './components/refund-policy/refund-policy.component';
import { TermsOfServiceComponent } from './components/terms-of-service/terms-of-service.component';
import { CartComponent } from './components/cart/cart.component';
import { CheckoutComponent } from './components/checkout/checkout.component';
import { CoursesComponent } from './components/courses/courses.component';
import { AdminComponent } from './components/admin/admin.component';
import { HomeComponent } from './components/home/home.component';
import { PurchasesComponent } from './components/purchases/purchases.component';
import { adminGuard } from './guards/admin.guard';
import { authGuard } from './guards/auth.guard';
import { MessagesComponent } from './components/messages/messages.component';
import { MainLayoutComponent } from './components/layouts/main-layout.component';
import { SetupComponent } from './components/setup/setup.component';
import { initGuard } from './guards/init.guard';
import { setupGuard } from './guards/setup.guard';

export const APP_ROUTES: Routes = [
  {
    path: 'setup',
    component: SetupComponent,
    canActivate: [setupGuard]
  },
  {
    path: '',
    component: MainLayoutComponent,
    canActivate: [initGuard],
    children: [
      { path: '', component: HomeComponent, pathMatch: 'full' },
      { path: 'shop', component: ProductsComponent },
      { path: 'courses', component: CoursesComponent },
      { path: 'about', component: AboutComponent },
      { path: 'contact', component: ContactComponent },
      { path: 'privacy', component: PrivacyPolicyComponent },
      { path: 'refund', component: RefundPolicyComponent },
      { path: 'terms', component: TermsOfServiceComponent },
      { path: 'cart', component: CartComponent },
      { path: 'checkout', component: CheckoutComponent },
      { 
        path: 'purchases', 
        component: PurchasesComponent,
        canActivate: [authGuard]
      },
      { 
        path: 'messages', 
        component: MessagesComponent,
        canActivate: [authGuard]
      },
    ]
  },
  { 
    path: 'admin', 
    component: AdminComponent, 
    canActivate: [initGuard, adminGuard] 
  },
  { path: '**', redirectTo: '' }
];