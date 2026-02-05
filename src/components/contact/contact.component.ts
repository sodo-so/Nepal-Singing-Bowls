import { Component, ChangeDetectionStrategy, inject, signal, computed } from '@angular/core';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { SupabaseService } from '../../services/supabase.service';
import { LoginDialogService } from '../../services/login-dialog.service';
import { ErrorDialogService } from '../../services/error-dialog.service';

@Component({
  selector: 'app-contact',
  templateUrl: './contact.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, ReactiveFormsModule]
})
export class ContactComponent {
  supabaseService = inject(SupabaseService);
  loginDialogService = inject(LoginDialogService);
  errorDialogService: ErrorDialogService = inject(ErrorDialogService);
  private fb: FormBuilder = inject(FormBuilder);

  isSubmitting = signal(false);
  successMessage = signal<string | null>(null);

  email = computed(() => this.supabaseService.siteContent()['contact_email']?.content?.url || '');
  phone = computed(() => this.supabaseService.siteContent()['contact_phone']?.content?.text || '');
  locationLine1 = computed(() => this.supabaseService.siteContent()['contact_location_line1']?.content?.text || '');
  locationLine2 = computed(() => this.supabaseService.siteContent()['contact_location_line2']?.content?.text || '');

  contactForm = this.fb.group({
    subject: ['', Validators.required],
    message: ['', Validators.required],
  });

  async onSubmit() {
    if (this.contactForm.invalid) {
      this.contactForm.markAllAsTouched();
      return;
    }

    const user = this.supabaseService.user();
    if (!user) {
      this.errorDialogService.open('contact.form.loginRequired');
      this.loginDialogService.open('login');
      return;
    }

    this.isSubmitting.set(true);
    this.successMessage.set(null);

    const fullMessage = `Subject: ${this.contactForm.value.subject}\n\n${this.contactForm.value.message}`;

    try {
      const { error } = await this.supabaseService.sendMessageToUser(
        user.id,
        null,
        fullMessage
      );

      if (error) throw error;
      
      this.successMessage.set('contact.form.success');
      this.contactForm.reset();
    } catch(e: unknown) {
      let message = 'contact.form.error';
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
}
