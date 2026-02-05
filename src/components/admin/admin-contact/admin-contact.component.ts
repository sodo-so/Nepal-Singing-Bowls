import { Component, ChangeDetectionStrategy, signal, inject, effect } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslatePipe } from '../../../i18n/translate.pipe';
import { SupabaseService } from '../../../services/supabase.service';
import { ErrorDialogService } from '../../../services/error-dialog.service';

@Component({
  selector: 'app-admin-contact',
  imports: [ReactiveFormsModule, TranslatePipe],
  templateUrl: './admin-contact.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminContactComponent {
  supabaseService = inject(SupabaseService);
  errorDialogService: ErrorDialogService = inject(ErrorDialogService);
  private fb: FormBuilder = inject(FormBuilder);

  isSubmitting = signal(false);
  siteContent = this.supabaseService.siteContent;
  isFullAdmin = this.supabaseService.isAdmin;

  contactForm = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    phone: [''],
    location_line1: [''],
    location_line2: [''],
  });

  constructor() {
    effect(() => {
      const content = this.siteContent();
      if (Object.keys(content).length > 0) {
        this.contactForm.patchValue({
          email: content['contact_email']?.content?.url,
          phone: content['contact_phone']?.content?.text,
          location_line1: content['contact_location_line1']?.content?.text,
          location_line2: content['contact_location_line2']?.content?.text,
        });
      }
    });

    effect(() => {
      if (!this.isFullAdmin()) {
        this.contactForm.disable();
      } else {
        this.contactForm.enable();
      }
    });
  }

  async saveContactInfo() {
    if (this.contactForm.invalid || !this.isFullAdmin()) return;

    this.isSubmitting.set(true);

    const formValues = this.contactForm.getRawValue();

    const updates = [
      this.supabaseService.updateSiteContent('contact_email', { content: { url: formValues.email } }),
      this.supabaseService.updateSiteContent('contact_phone', { content: { text: formValues.phone } }),
      this.supabaseService.updateSiteContent('contact_location_line1', { content: { text: formValues.location_line1 } }),
      this.supabaseService.updateSiteContent('contact_location_line2', { content: { text: formValues.location_line2 } }),
    ];

    try {
      const results = await Promise.all(updates);
      const error = results.find(r => r.error)?.error;
      if (error) throw error;
      this.contactForm.markAsPristine();
    } catch (e: unknown) {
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
}
