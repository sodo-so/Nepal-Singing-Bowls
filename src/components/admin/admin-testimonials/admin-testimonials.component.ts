import { Component, ChangeDetectionStrategy, signal, inject, OnInit, computed, WritableSignal, OnDestroy, effect } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators, FormGroup } from '@angular/forms';
import { TranslatePipe } from '../../../i18n/translate.pipe';
import { SupabaseService } from '../../../services/supabase.service';
import { Testimonial } from '../../../models/testimonial.model';
import { GeminiService } from '../../../services/gemini.service';
import { ConfirmationDialogService } from '../../../services/confirmation-dialog.service';
// FIX: The type `RealtimeChannel` is not available in the user's version of `@supabase/supabase-js`.
// import type { RealtimeChannel } from '@supabase/supabase-js';
import { TranslationService } from '../../../i18n/translation.service';
import { CommonModule } from '@angular/common';
import { ErrorDialogService } from '../../../services/error-dialog.service';

type Status = 'loading' | 'success' | 'error';

@Component({
  selector: 'app-admin-testimonials',
  imports: [ReactiveFormsModule, TranslatePipe, CommonModule],
  templateUrl: './admin-testimonials.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminTestimonialsComponent implements OnInit, OnDestroy {
  supabaseService = inject(SupabaseService);
  geminiService = inject(GeminiService);
  confirmationDialogService = inject(ConfirmationDialogService);
  translationService = inject(TranslationService);
  errorDialogService: ErrorDialogService = inject(ErrorDialogService);
  private fb: FormBuilder = inject(FormBuilder);

  status = signal<Status>('loading');
  errorMessage = signal<string | null>(null); // For load errors only
  isSubmitting = signal(false);
  readonly pageSize = 20;

  testimonials = signal<Testimonial[]>([]);
  testimonialsPage = signal(1);
  testimonialsTotalCount = signal(0);
  selectedTestimonialIds = signal<number[]>([]);
  testimonialsTotalPages = computed(() => Math.ceil(this.testimonialsTotalCount() / this.pageSize));

  editingTestimonial = signal<Testimonial | null>(null);

  isTranslating = signal<boolean>(false);
  translationError = signal<string | null>(null);
  isTranslateMenuOpen = signal(false);

  supportedLanguages = this.translationService.supportedLanguages;
  isFullAdmin = this.supabaseService.isAdmin;
  // FIX: Use `any` type for `testimonialChangesChannel` as `RealtimeChannel` is not available.
  private testimonialChangesChannel: any | null = null;

  testimonialForm = this.fb.group({
    id: [<number | undefined>undefined],
    author_name: ['', Validators.required],
    author_location: [''],
    content_en: ['', Validators.required],
    content_zh_tw: [''],
    content_ne: [''],
    rating: [5, [Validators.required, Validators.min(1), Validators.max(5)]]
  });

  constructor() {
    effect(() => {
      if (!this.isFullAdmin()) {
        this.testimonialForm.disable();
      } else {
        this.testimonialForm.enable();
      }
    });
  }

  async ngOnInit() {
    await this.supabaseService.authReady;
    this.loadTestimonials();
    this.setupRealtimeListeners();
  }

  ngOnDestroy(): void {
    if (this.testimonialChangesChannel) {
      this.supabaseService.unsubscribeFromChannel(this.testimonialChangesChannel);
    }
  }

  setupRealtimeListeners() {
    this.testimonialChangesChannel = this.supabaseService.subscribeToTableChanges(
      ['testimonials'],
      this.supabaseService.getRealtimeListUpdater(
        this.testimonials,
        this.testimonialsTotalCount,
        this.testimonialsPage
      )
    );
  }

  async loadTestimonials() {
    this.status.set('loading');
    this.errorMessage.set(null);
    const { data, error, count } = await this.supabaseService.getTestimonials(this.testimonialsPage(), this.pageSize);
    if (error) { 
      this.errorMessage.set(error.message);
      this.status.set('error'); 
    }
    else { this.testimonials.set(data || []); this.testimonialsTotalCount.set(count || 0); this.status.set('success'); }
  }

  cancelEdit() {
    this.editingTestimonial.set(null);
    this.testimonialForm.reset({ rating: 5 });
    this.translationError.set(null);
  }

  addNewTestimonial() {
    if (!this.isFullAdmin()) return;
    if (this.editingTestimonial() && !this.editingTestimonial()?.id) return;
    this.cancelEdit();
    this.editingTestimonial.set({} as Testimonial);
    this.testimonialForm.reset({ rating: 5 });
    setTimeout(() => {
      const element = document.getElementById('add-testimonial-form');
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

  editTestimonial(testimonial: Testimonial) {
    if (this.editingTestimonial()?.id === testimonial.id) { this.cancelEdit(); return; }
    this.cancelEdit();
    this.editingTestimonial.set(testimonial);
    this.testimonialForm.patchValue({
      id: testimonial.id,
      author_name: testimonial.author_name,
      author_location: testimonial.author_location,
      content_en: testimonial.content?.en,
      content_zh_tw: testimonial.content?.['zh-TW'],
      content_ne: testimonial.content?.ne,
      rating: testimonial.rating,
    });
    setTimeout(() => {
      const element = document.getElementById(`edit-testimonial-form-${testimonial.id}`);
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

  async saveTestimonial() {
    if (this.testimonialForm.invalid || !this.isFullAdmin()) return;
    this.isSubmitting.set(true);
    try {
      const formData = this.testimonialForm.getRawValue();
      const { id, ...testimonialData } = {
        id: formData.id,
        author_name: formData.author_name,
        author_location: formData.author_location,
        content: { en: formData.content_en, 'zh-TW': formData.content_zh_tw, ne: formData.content_ne },
        rating: formData.rating,
      };
      const promise = id
        ? this.supabaseService.updateTestimonial(id, testimonialData as Partial<Testimonial>)
        : this.supabaseService.insertTestimonial(testimonialData as Omit<Testimonial, 'id' | 'created_at'>);
      const { data, error } = await promise;
      if (error) throw error;

      if (id && data && data[0]) {
        // Optimistically update the single item in the list for a responsive feel
        const updatedItem = data[0] as Testimonial;
        this.testimonials.update(current => 
            current.map(item => item.id === id ? updatedItem : item)
        );
      }

      this.cancelEdit();
    } catch (e: unknown) {
      console.error('Failed to save testimonial:', e);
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

  async deleteTestimonial(id: number | undefined) {
    if (!id || !this.isFullAdmin()) return;
    const confirmed = await this.confirmationDialogService.open('dialog.confirm.messages.deleteTestimonial');
    if (!confirmed) return;
    this.isSubmitting.set(true);
    try {
      const { error } = await this.supabaseService.deleteTestimonial(id);
      if (error) throw error;
    } catch (e: unknown) {
      console.error('Failed to delete testimonial:', e);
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

  async autoTranslate(
    form: FormGroup,
    fieldPrefixes: string[],
    sourceLang: { code: string; label: string }
  ) {
    if (!this.isFullAdmin()) return;
    this.isTranslating.set(true);
    this.translationError.set(null);
    this.isTranslateMenuOpen.set(false);
    try {
        const request: { [key: string]: string } = {};
        const sourceLangSuffix = `_${sourceLang.code.replace('-', '_').toLowerCase()}`;

        for (const prefix of fieldPrefixes) {
            const val = form.get(`${prefix}${sourceLangSuffix}`)?.value;
            if (val) { request[prefix] = val; }
        }
        if (Object.keys(request).length === 0) { this.translationError.set('errors.translationNoSourceText'); return; }

        const targetLangs = this.supportedLanguages().filter(l => l.code !== sourceLang.code);
        if(targetLangs.length === 0) return;

        const translations = await this.geminiService.batchTranslate(request, targetLangs, sourceLang);
        if (translations) {
            const patch: Record<string, string> = {};
            for (const prefix in translations) {
              for(const lang of targetLangs) {
                  const formKey = `${prefix}_${lang.code.replace('-', '_').toLowerCase()}`;
                  patch[formKey] = translations[prefix][lang.code];
              }
            }
            form.patchValue(patch);
        } else {
            throw new Error('Empty response from translation service.');
        }
    } catch (error) {
        this.translationError.set('errors.translationFailed');
    } finally {
        this.isTranslating.set(false);
    }
  }

  goToPage(page: number) {
    if (page < 1 || page > this.testimonialsTotalPages()) return;
    this.testimonialsPage.set(page);
    this.selectedTestimonialIds.set([]);
    this.loadTestimonials();
  }

  toggleSelection(id: number) {
    this.selectedTestimonialIds.update(ids =>
      ids.includes(id) ? ids.filter(i => i !== id) : [...ids, id]
    );
  }

  toggleSelectAll() {
    if (this.areAllSelected()) {
      this.selectedTestimonialIds.set([]);
    } else {
      this.selectedTestimonialIds.set(this.testimonials().map(item => item.id!));
    }
  }

  areAllSelected(): boolean {
    const currentItems = this.testimonials();
    const selectedIds = this.selectedTestimonialIds();
    return currentItems.length > 0 && currentItems.every(item => selectedIds.includes(item.id!));
  }

  async deleteSelected() {
    if (!this.isFullAdmin()) return;
    const ids = this.selectedTestimonialIds();
    if (ids.length === 0) return;
    const confirmed = await this.confirmationDialogService.open(
      'dialog.confirm.messages.deleteSelectedItems',
      { count: ids.length.toString() }
    );
    if (!confirmed) return;
    this.isSubmitting.set(true);
    try {
      const { error } = await this.supabaseService.deleteTestimonials(ids);
      if (error) throw error;
      this.selectedTestimonialIds.set([]);
    } catch (e: unknown) {
      console.error('Failed to delete selected testimonials:', e);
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
}
