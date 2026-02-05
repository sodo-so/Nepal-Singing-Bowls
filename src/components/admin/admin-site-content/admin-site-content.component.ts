import { Component,ChangeDetectionStrategy,signal,inject,effect, WritableSignal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, FormGroup } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { TranslatePipe } from '../../../i18n/translate.pipe';
import { SupabaseService } from '../../../services/supabase.service';
import { GeminiService, AspectRatio } from '../../../services/gemini.service';
import { TranslationService } from '../../../i18n/translation.service';
import { ErrorDialogService } from '../../../services/error-dialog.service';

type Status = 'loading' | 'success' | 'error';

@Component({
  selector: 'app-admin-site-content',
  imports: [ReactiveFormsModule, TranslatePipe, CommonModule],
  templateUrl: './admin-site-content.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminSiteContentComponent {
  supabaseService = inject(SupabaseService);
  geminiService = inject(GeminiService);
  translationService = inject(TranslationService);
  errorDialogService: ErrorDialogService = inject(ErrorDialogService);
  private fb: FormBuilder = inject(FormBuilder);

  status = signal<Status>('success');
  errorMessage = signal<string | null>(null); // For load errors only
  isSubmitting = signal(false);
  siteContent = this.supabaseService.siteContent;
  editingSection = signal<string | null>(null);
  isFullAdmin = this.supabaseService.isAdmin;

  supportedLanguages = this.translationService.supportedLanguages;
  targetLanguages = this.translationService.targetLanguages;

  isTranslating = signal(false);
  isHeroTranslateMenuOpen = signal(false);
  isStoryTranslateMenuOpen = signal(false);
  
  activeStoryTab = signal('en');

  processingImage = signal<{ key: string, type: 'uploading' | 'generating' } | null>(null);

  siteContentForm: FormGroup;
  
  private textContentKeys = [
    'hero_title', 'hero_subtitle', 'about_title', 'about_subtitle', 'about_origins_title', 'about_origins_content', 'about_seven_metals_title', 'about_seven_metals_content', 'about_quote_content', 'about_quote_author'
  ];
  
  constructor() {
    const controls: Record<string, any> = {};
    const languages = this.supportedLanguages();

    for (const key of this.textContentKeys) {
      for (const lang of languages) {
        controls[`${key}_${lang.code.replace('-', '_').toLowerCase()}`] = [''];
      }
    }

    controls['social_twitter_url'] = [''];
    controls['social_facebook_url'] = [''];
    controls['social_instagram_url'] = [''];
    controls['hero_background_description'] = [''];
    controls['about_origins_image_description'] = [''];
    controls['about_seven_metals_image_description'] = [''];
    
    this.siteContentForm = this.fb.group(controls);


    effect(() => {
        const content = this.siteContent();
        if (Object.keys(content).length > 0) {
            this.patchSiteContentForm(content);
        }
    });

    effect(() => {
      if (!this.isFullAdmin()) {
        this.siteContentForm.disable();
      } else {
        this.siteContentForm.enable();
      }
    });
  }

  patchSiteContentForm(content: Record<string, any>) {
    const patchData: Record<string, any> = {};
    const languages = this.supportedLanguages();

    for (const key in content) {
      const item = content[key];
      if (item.content_type === 'localized_text_structured') {
        for (const lang of languages) {
          const formKey = `${key}_${lang.code.replace('-', '_').toLowerCase()}`;
          patchData[formKey] = item.content?.[lang.code];
        }
      } else if (item.content_type === 'url') {
         patchData[key] = item.content?.url;
      } else if (item.content_type === 'image') {
         patchData[`${key}_description`] = item.description;
      }
    }
    this.siteContentForm.patchValue(patchData);
  }
  
  async saveSiteContentSection(keys: string[], type: 'text' | 'url') {
    if (!this.isFullAdmin()) return;
    this.isSubmitting.set(true);
    const formValues = this.siteContentForm.getRawValue();
    const promises = [];
    const languages = this.supportedLanguages();
    
    for (const key of keys) {
      if (type === 'text') {
        const content: Record<string, string> = {};
        for (const lang of languages) {
          content[lang.code] = formValues[`${key}_${lang.code.replace('-', '_').toLowerCase()}`];
        }
        promises.push(this.supabaseService.updateSiteContent(key, { content }));
      } else if (type === 'url') {
        const content = { url: formValues[key] };
        promises.push(this.supabaseService.updateSiteContent(key, { content }));
      }
    }
    
    try {
      const results = await Promise.all(promises);
      if (results.some(r => r.error)) {
        const firstError = results.find(r => r.error)?.error;
        throw firstError || new Error('One or more updates failed.');
      }
      this.siteContentForm.markAsPristine();
    } catch (e: unknown) {
      console.error('Error saving site content section:', e);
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

  async autoTranslateSection(
    keys: string[],
    menuSignal: WritableSignal<boolean>,
    sourceLang: { code: string; label: string }
  ) {
    if (!this.isFullAdmin()) return;
    this.isTranslating.set(true);
    menuSignal.set(false);

    try {
      const targetLangs = this.supportedLanguages().filter(l => l.code !== sourceLang.code);
      if(targetLangs.length === 0) return;

      const form = this.siteContentForm;
      const sourceLangSuffix = `_${sourceLang.code.replace('-', '_').toLowerCase()}`;

      const request: { [key: string]: string } = {};
      for (const key of keys) {
        const formKey = `${key}${sourceLangSuffix}`;
        const val = form.get(formKey)?.value;
        if (val) {
          request[key] = val;
        }
      }

      if (Object.keys(request).length === 0) {
        const message = this.translationService.translate('errors.translationNoSourceText', { lang: sourceLang.label });
        this.errorDialogService.open(message);
        return;
      }

      const translations = await this.geminiService.batchTranslate(request, targetLangs, sourceLang);
      if (translations) {
        const patch: Record<string, string> = {};
        for (const key in translations) {
          for (const lang of targetLangs) {
            const formKey = `${key}_${lang.code.replace('-', '_').toLowerCase()}`;
            patch[formKey] = translations[key][lang.code];
          }
        }
        form.patchValue(patch);
        form.markAsDirty();
      } else {
        throw new Error('Empty response from translation service.');
      }
    } catch (error: unknown) {
      console.error('Auto-translation failed:', error);
      let message = 'errors.translationFailed';
      if (error instanceof Error) {
        message = error.message;
      } else if (error && typeof error === 'object' && 'message' in error && typeof (error as { message: unknown }).message === 'string') {
        message = (error as { message: string }).message;
      }
      this.errorDialogService.open(message);
    } finally {
      this.isTranslating.set(false);
    }
  }

  async onFileSelected(event: Event, contentKey: string) {
    if (!this.isFullAdmin()) return;
    const file = (event.target as HTMLInputElement)?.files?.[0];
    if (!file) return;

    this.processingImage.set({ key: contentKey, type: 'uploading' });

    try {
        const { data, error } = await this.supabaseService.uploadImageAssetWithThumbnail(file);
        if (error) throw error;
        if (data) {
          const description = this.siteContentForm.get(`${contentKey}_description`)?.value;
          await this.saveSiteContentImage(contentKey, data.publicUrl, data.thumbnailUrl, description);
        }
    } catch (error: unknown) {
      let message = 'errors.imageUploadFailed';
      if (error instanceof Error) {
        message = error.message;
      } else if (error && typeof error === 'object' && 'message' in error && typeof (error as { message: unknown }).message === 'string') {
        message = (error as { message: string }).message;
      }
      this.errorDialogService.open(message);
      console.error('Image upload failed:', error);
    } finally {
      this.processingImage.set(null);
    }
  }
  
  async saveSiteContentImage(key: string, imageUrl: string, thumbnailUrl: string, description: string | undefined) {
    if (!this.isFullAdmin()) return;
    try {
      const content = {
        image_url: imageUrl,
        thumbnail_url: thumbnailUrl,
      };
      
      const { error } = await this.supabaseService.updateSiteContent(key, { content, description });
      if (error) throw error;

    } catch (e: unknown) {
      console.error('Error saving site content image:', e);
      let message = 'errors.saveFailed';
      if (e instanceof Error) {
        message = e.message;
      } else if (e && typeof e === 'object' && 'message' in e && typeof (e as { message: unknown }).message === 'string') {
        message = (e as { message: string }).message;
      }
      this.errorDialogService.open(message);
    }
  }

  private base64ToFile(
    base64: string,
    filename: string,
    mime: string
  ): File {
    const bytes = atob(base64);
    let n = bytes.length;
    const u8arr = new Uint8Array(n);
    while (n--) {
      u8arr[n] = bytes.charCodeAt(n);
    }
    return new File([u8arr], filename, { type: mime });
  }

  async generateImage(contentKey: string, aspectRatio: AspectRatio) {
    if (!this.isFullAdmin()) return;
    this.processingImage.set({ key: contentKey, type: 'generating' });

    try {
      const description = this.siteContentForm.get(`${contentKey}_description`)?.value;
      const prompt = `A beautiful, serene, mystical photo for a spiritual website about Nepalese singing bowls. Specifics: ${description || 'no specific details'}`;

      const b64 = await this.geminiService.generateImage(prompt, aspectRatio);
      if (!b64) {
        throw new Error('errors.imageGenerationNoImage');
      }
      
      const file = this.base64ToFile(
        b64,
        `${contentKey.replace(/\s+/g, '_').toLowerCase()}.jpg`,
        'image/jpeg'
      );
      
      this.processingImage.set({ key: contentKey, type: 'uploading' });
      const { data, error } =
        await this.supabaseService.uploadImageAssetWithThumbnail(file);
      if (error) throw error;
      if (data) {
        await this.saveSiteContentImage(contentKey, data.publicUrl, data.thumbnailUrl, description);
      }
    } catch (error: unknown) {
      let message = 'admin.form.imageError';
      if (error instanceof Error) {
        message = error.message;
      } else if (error && typeof error === 'object' && 'message' in error && typeof (error as { message: unknown }).message === 'string') {
        message = (error as { message: string }).message;
      }
      this.errorDialogService.open(message);
      console.error('Image generation failed:', error);
    } finally {
      this.processingImage.set(null);
    }
  }
  
  toggleSection(section: string) {
    this.editingSection.update(current => (current === section ? null : section));
  }
  
  setStoryTab(langCode: string) {
    this.activeStoryTab.set(langCode);
  }

  resetStatus() {
    this.status.set('success');
    this.errorMessage.set(null);
  }
}
