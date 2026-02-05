import { Component,ChangeDetectionStrategy,signal,inject,OnInit,computed, WritableSignal, OnDestroy, effect } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators, FormGroup } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { TranslatePipe } from '../../../i18n/translate.pipe';
import { SupabaseService } from '../../../services/supabase.service';
import { Course } from '../../../models/course.model';
import { GeminiService } from '../../../services/gemini.service';
import { ConfirmationDialogService } from '../../../services/confirmation-dialog.service';
// FIX: The type `RealtimeChannel` is not available in the user's version of `@supabase/supabase-js`.
// import { RealtimeChannel } from '@supabase/supabase-js';
import { TranslationService } from '../../../i18n/translation.service';
import { GeminiApiKeyDialogService } from '../../../services/gemini-api-key-dialog.service';
import { ErrorDialogService } from '../../../services/error-dialog.service';

type Status = 'loading' | 'success' | 'error';

@Component({
  selector: 'app-admin-courses',
  imports: [ReactiveFormsModule, TranslatePipe, CommonModule],
  templateUrl: './admin-courses.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminCoursesComponent implements OnInit, OnDestroy {
  supabaseService = inject(SupabaseService);
  geminiService = inject(GeminiService);
  confirmationDialogService = inject(ConfirmationDialogService);
  translationService = inject(TranslationService);
  geminiApiKeyDialogService = inject(GeminiApiKeyDialogService);
  errorDialogService = inject(ErrorDialogService);
  private fb: FormBuilder = inject(FormBuilder);

  status = signal<Status>('loading');
  errorMessage = signal<string | null>(null);
  isSubmitting = signal(false);
  readonly pageSize = 20;

  courses = signal<Course[]>([]);
  coursesPage = signal(1);
  coursesTotalCount = signal(0);
  selectedCourseIds = signal<number[]>([]);
  coursesTotalPages = computed(() => Math.ceil(this.coursesTotalCount() / this.pageSize));

  editingCourse = signal<Course | null>(null);

  isTranslating = signal<boolean>(false);
  translationError = signal<string | null>(null);
  isTranslateMenuOpen = signal(false);

  processingImage = signal<boolean>(false);
  imageGenerating = signal<boolean>(false);
  imageError = signal<string | null>(null);
  isBatchProcessingThumbnails = signal(false);
  batchThumbnailStatus = signal('');

  supportedLanguages = this.translationService.supportedLanguages;
  isFullAdmin = this.supabaseService.isAdmin;

  // FIX: Use `any` type for `courseChangesChannel` as `RealtimeChannel` is not available.
  private courseChangesChannel: any | null = null;
  
  courseForm = this.fb.group({
    id: [<number | undefined>undefined],
    title_en: ['', Validators.required],
    title_zh_tw: [''],
    title_ne: [''],
    description_en: [''],
    description_zh_tw: [''],
    description_ne: [''],
    instructor: ['', Validators.required],
    duration: ['', Validators.required],
    price: [0, [Validators.required, Validators.min(0)]],
    image_url: [''],
    thumbnail_url: ['']
  });

  constructor() {
    effect(() => {
      if (!this.isFullAdmin()) {
        this.courseForm.disable();
      } else {
        this.courseForm.enable();
      }
    });
  }

  ngOnInit() {
    this.loadCourses();
    this.setupRealtimeListeners();
  }

  ngOnDestroy(): void {
    if (this.courseChangesChannel) {
      this.supabaseService.unsubscribeFromChannel(this.courseChangesChannel);
    }
  }

  setupRealtimeListeners() {
    this.courseChangesChannel = this.supabaseService.subscribeToTableChanges(
      ['courses'],
      (payload) => this.handleContentChanges(payload)
    );
  }

  private handleContentChanges(payload: any): void {
    const listSignal = this.courses;
    const countSignal = this.coursesTotalCount;

    switch (payload.eventType) {
      case 'INSERT':
        if (!listSignal().some(item => item.id === payload.new.id)) {
          if (this.coursesPage() === 1) {
            listSignal.update(current => [payload.new, ...current]);
            countSignal.update(c => c + 1);
          }
        }
        break;
      case 'UPDATE':
        listSignal.update(current =>
          current.map(item => (item.id === payload.new.id ? payload.new : item))
        );
        break;
      case 'DELETE':
        if (listSignal().some(item => item.id === payload.old.id)) {
          listSignal.update(current =>
            current.filter(item => item.id !== payload.old.id)
          );
          countSignal.update(c => c - 1);
        }
        break;
    }
  }

  async loadCourses() {
    this.status.set('loading');
    this.errorMessage.set(null);
    const { data, error, count } = await this.supabaseService.getCourses(this.coursesPage(), this.pageSize);
    if (error) { 
      this.errorMessage.set(error.message);
      this.status.set('error'); 
    }
    else { 
      const processedData = (data || []).map(c => ({
        ...c,
        image_url: c.image_url?.trim() || undefined,
        thumbnail_url: c.thumbnail_url?.trim() || undefined
      }));
      this.courses.set(processedData); 
      this.coursesTotalCount.set(count || 0); 
      this.status.set('success'); 
    }
  }

  cancelEdit() {
    this.editingCourse.set(null);
    this.courseForm.reset();
    this.translationError.set(null);
    this.processingImage.set(false);
    this.imageGenerating.set(false);
    this.imageError.set(null);
    this.errorMessage.set(null);
  }

  addNewCourse() {
    if (this.editingCourse() && !this.editingCourse()?.id) return;
    this.cancelEdit();
    this.editingCourse.set({} as Course);
    this.courseForm.reset();
    setTimeout(() => {
      const element = document.getElementById('add-course-form');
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

  editCourse(course: Course) {
    if (this.editingCourse()?.id === course.id) { this.cancelEdit(); return; }
    this.cancelEdit();
    this.editingCourse.set(course);
    this.courseForm.patchValue({
      id: course.id,
      title_en: course.title?.en,
      title_zh_tw: course.title?.['zh-TW'],
      title_ne: course.title?.ne,
      description_en: course.description?.en,
      description_zh_tw: course.description?.['zh-TW'],
      description_ne: course.description?.ne,
      instructor: course.instructor,
      duration: course.duration,
      price: course.price,
      image_url: course.image_url,
      thumbnail_url: course.thumbnail_url
    });
    setTimeout(() => {
      const element = document.getElementById(`edit-course-form-${course.id}`);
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

  async saveCourse() {
    if (this.courseForm.invalid || !this.isFullAdmin()) return;
    this.isSubmitting.set(true);
    this.errorMessage.set(null);
    try {
      const formData = this.courseForm.getRawValue();
      const { id, ...courseData } = {
        id: formData.id,
        title: { en: formData.title_en, 'zh-TW': formData.title_zh_tw, ne: formData.title_ne },
        description: { en: formData.description_en, 'zh-TW': formData.description_zh_tw, ne: formData.description_ne },
        instructor: formData.instructor,
        duration: formData.duration,
        price: formData.price,
        image_url: formData.image_url,
        thumbnail_url: formData.thumbnail_url,
      };
      const promise = id
        ? this.supabaseService.updateCourse(id, courseData as Partial<Course>)
        : this.supabaseService.insertCourse(courseData as Omit<Course, 'id' | 'created_at'>);
      const { data, error } = await promise;
      if (error) throw error;
      
      const savedCourse = data?.[0] as Course;
      if (savedCourse) {
        if (id) { this.courses.update(cs => cs.map(c => c.id === id ? savedCourse : c)); } 
        else {
          if (this.coursesPage() === 1) {
            this.courses.update(cs => [savedCourse, ...cs]);
          }
          this.coursesTotalCount.update(c => c + 1);
        }
      }
      this.cancelEdit();
    } catch (e: any) {
      console.error('Failed to save course:', e);
      this.errorMessage.set(e.message || 'errors.saveFailed');
    } finally {
      this.isSubmitting.set(false);
    }
  }

  async deleteCourse(id: number | undefined) {
    if (!id || !this.isFullAdmin()) return;
    const confirmed = await this.confirmationDialogService.open('dialog.confirm.messages.deleteCourse');
    if (!confirmed) return;
    this.isSubmitting.set(true);
    this.errorMessage.set(null);
    try {
      const { error } = await this.supabaseService.deleteCourse(id);
      if (error) throw error;
      this.courses.update(cs => cs.filter(c => c.id !== id));
      this.coursesTotalCount.update(c => c - 1);
    } catch (e: any) {
      console.error('Failed to delete course:', e);
      this.errorMessage.set(e.message || 'errors.deleteFailed');
    } finally {
      this.isSubmitting.set(false);
    }
  }

  async handleAutoTranslate(
    form: FormGroup,
    fieldPrefixes: string[],
    sourceLang: { code: string; label: string }
  ) {
    if (!this.isFullAdmin()) return;
    if (!this.geminiService.isClientInitialized()) {
      const keyWasSet = await (this.geminiApiKeyDialogService as any).open();
      if (!keyWasSet) return;
    }
    this.autoTranslate(form, fieldPrefixes, sourceLang);
  }

  async autoTranslate(
    form: FormGroup,
    fieldPrefixes: string[],
    sourceLang: { code: string; label: string }
  ) {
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
        if (Object.keys(request).length === 0) { 
          this.translationError.set(this.translationService.translate('errors.translationNoSourceText', { lang: sourceLang.label }));
          return; 
        }

        const targetLangs = this.supportedLanguages().filter(l => l.code !== sourceLang.code);
        if (targetLangs.length === 0) return;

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
            throw new Error('errors.translationFailed'); 
        }
    } catch (error) { 
        this.translationError.set('errors.translationFailed');
    } 
    finally { this.isTranslating.set(false); }
  }

  async onFileSelected(event: Event, form: FormGroup) {
    if (!this.isFullAdmin()) return;
    const file = (event.target as HTMLInputElement)?.files?.[0];
    if (!file) return;

    this.processingImage.set(true);
    this.imageError.set(null);

    try {
        const { data, error } = await this.supabaseService.uploadImageAssetWithThumbnail(file);
        if (error) throw error;
        if (data) {
          const patch = { image_url: data.publicUrl, thumbnail_url: data.thumbnailUrl };
          form.patchValue(patch);
        }
    } catch (error) {
        this.imageError.set('errors.imageUploadFailed');
    } finally {
        this.processingImage.set(false);
    }
  }

  private base64ToFile(base64: string, filename: string, mime: string): File {
    const bytes = atob(base64); let n = bytes.length; const u8arr = new Uint8Array(n);
    while(n--){ u8arr[n] = bytes.charCodeAt(n); }
    return new File([u8arr], filename, { type: mime });
  }

  async handleGenerateImage(form: FormGroup) {
    if (!this.isFullAdmin()) return;
    if (!this.geminiService.isClientInitialized()) {
      const keyWasSet = await (this.geminiApiKeyDialogService as any).open();
      if (!keyWasSet) return;
    }
    this.generateImage(form);
  }

  async generateImage(form: FormGroup) {
    this.imageGenerating.set(true);
    this.imageError.set(null);
    try {
        const name = form.get('title_en')?.value;
        const desc = form.get('description_en')?.value || '';
        if (!name) { 
            this.imageError.set('errors.titleRequired');
            return;
        }
        const prompt = `An inspiring image for a sound healing course titled "${name}". Evokes peace, meditation, spiritual learning, with singing bowls or calm landscapes. ${desc}.`;
        const b64 = await this.geminiService.generateImage(prompt, '16:9');
        if (!b64) { 
            this.imageError.set('errors.imageGenerationNoImage');
            return;
        }
        
        this.processingImage.set(true);
        const file = this.base64ToFile(b64, `${name.replace(/\s+/g, '_').toLowerCase()}.jpg`, 'image/jpeg');
        const { data, error } = await this.supabaseService.uploadImageAssetWithThumbnail(file);
        if (error) throw error;

        if (data) {
          const patch = { image_url: data.publicUrl, thumbnail_url: data.thumbnailUrl };
          form.patchValue(patch);
          const courseId = form.get('id')?.value;
          if (courseId) {
            const { error: updateError } = await this.supabaseService.updateCourse(courseId, patch);
            if (updateError) throw updateError;
            // Optimistically update local state for immediate UI feedback
            this.courses.update(courses => courses.map(c => c.id === courseId ? {...c, ...patch} : c));
          }
        }
    } catch (e: any) {
        this.errorDialogService.open(e.message || 'admin.form.imageError');
    } finally {
        this.imageGenerating.set(false);
        this.processingImage.set(false);
    }
  }

  goToPage(page: number) {
    if (page < 1 || page > this.coursesTotalPages()) return;
    this.coursesPage.set(page);
    this.selectedCourseIds.set([]);
    this.loadCourses();
  }

  toggleSelection(id: number) {
    this.selectedCourseIds.update(ids =>
      ids.includes(id) ? ids.filter(i => i !== id) : [...ids, id]
    );
  }

  toggleSelectAll(event: Event) {
    const isChecked = (event.target as HTMLInputElement).checked;
    if (isChecked) { this.selectedCourseIds.set(this.courses().map(item => item.id!)); }
    else { this.selectedCourseIds.set([]); }
  }

  areAllSelected(): boolean {
    const currentItems = this.courses();
    const selectedIds = this.selectedCourseIds();
    return currentItems.length > 0 && currentItems.every(item => selectedIds.includes(item.id!));
  }

  async deleteSelected() {
    if (!this.isFullAdmin()) return;
    const ids = this.selectedCourseIds();
    if (ids.length === 0) return;
    const confirmed = await this.confirmationDialogService.open(
      'dialog.confirm.messages.deleteSelectedItems',
      { count: ids.length.toString() }
    );
    if (!confirmed) return;
    this.isSubmitting.set(true);
    this.errorMessage.set(null);
    try {
      const { error } = await this.supabaseService.deleteCourses(ids);
      if (error) throw error;
      this.courses.update(items => items.filter(item => !ids.includes(item.id!)));
      this.coursesTotalCount.update(c => c - ids.length);
      this.selectedCourseIds.set([]);
    } catch (e: any) {
      console.error('Failed to delete selected courses:', e);
      this.errorMessage.set(e.message || 'errors.deleteFailed');
    } finally {
      this.isSubmitting.set(false);
    }
  }

  async generateMissingThumbnails() {
    if (!this.isFullAdmin()) return;
    this.isBatchProcessingThumbnails.set(true);
    this.batchThumbnailStatus.set(this.translationService.translate('errors.batchThumbnailStart'));
    this.errorMessage.set(null);
    const selectedIds = this.selectedCourseIds();
    const itemsToProcess = this.courses().filter(
      (c) => selectedIds.includes(c.id!) && c.image_url && !c.thumbnail_url
    );

    let processedCount = 0;
    try {
      for (const item of itemsToProcess) {
        this.batchThumbnailStatus.set(this.translationService.translate('errors.batchThumbnailProgress', { processed: (processedCount + 1).toString(), total: itemsToProcess.length.toString()}));
        
        if (item.image_url) {
          const { data, error: createThumbError } =
            await this.supabaseService.createThumbnailForExistingImage(
              item.image_url
            );
          if (createThumbError) throw createThumbError;

          if (data) {
            const { error: updateError } =
              await this.supabaseService.updateCourse(item.id!, {
                thumbnail_url: data.thumbnailUrl,
              });
            if (updateError) throw updateError;
            
            this.courses.update((items) =>
              items.map((i) =>
                i.id === item.id
                  ? { ...i, thumbnail_url: data.thumbnailUrl }
                  : i
              )
            );
            processedCount++;
          }
        }
      }
      this.batchThumbnailStatus.set(this.translationService.translate('errors.batchThumbnailComplete', { count: processedCount.toString() }));
    } catch (e: any) {
      console.error('Thumbnail generation failed:', e);
      const errorMsg = this.translationService.translate('errors.batchThumbnailGenericFail', { processedCount: processedCount.toString(), message: e.message });
      this.batchThumbnailStatus.set(errorMsg);
      this.errorMessage.set(errorMsg);
    } finally {
        this.isBatchProcessingThumbnails.set(false);
    }
  }
}