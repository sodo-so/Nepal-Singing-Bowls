import {
  Component,
  ChangeDetectionStrategy,
  signal,
  inject,
  OnInit,
  computed,
  effect,
} from '@angular/core';
import {
  FormBuilder,
  ReactiveFormsModule,
  Validators,
  FormGroup,
} from '@angular/forms';
import { CommonModule } from '@angular/common';
import { TranslatePipe } from '../../../i18n/translate.pipe';
import { SupabaseService } from '../../../services/supabase.service';
import { Product } from '../../../models/product.model';
import { GeminiService } from '../../../services/gemini.service';
import { ConfirmationDialogService } from '../../../services/confirmation-dialog.service';
// FIX: The type `RealtimeChannel` is not available in the user's version of `@supabase/supabase-js`.
// import { RealtimeChannel } from '@supabase/supabase-js';
import { WritableSignal } from '@angular/core';
import { TranslationService } from '../../../i18n/translation.service';
import { GeminiApiKeyDialogService } from '../../../services/gemini-api-key-dialog.service';
import { ErrorDialogService } from '../../../services/error-dialog.service';

type Status = 'loading' | 'success' | 'error';

@Component({
  selector: 'app-admin-products',
  imports: [ReactiveFormsModule, TranslatePipe, CommonModule],
  templateUrl: './admin-products.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminProductsComponent implements OnInit {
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

  products = signal<Product[]>([]);
  productsPage = signal(1);
  productsTotalCount = signal(0);
  selectedProductIds = signal<number[]>([]);
  productsTotalPages = computed(() =>
    Math.ceil(this.productsTotalCount() / this.pageSize)
  );

  editingProduct = signal<Product | null>(null);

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

  // FIX: Use `any` type for `productChangesChannel` as `RealtimeChannel` is not available.
  private productChangesChannel: any | null = null;

  productForm = this.fb.group({
    id: [<number | undefined>undefined],
    name_en: ['', Validators.required],
    name_zh_tw: [''],
    name_ne: [''],
    description_en: [''],
    description_zh_tw: [''],
    description_ne: [''],
    note_en: [''],
    note_zh_tw: [''],
    note_ne: [''],
    diameter: [''],
    price: [0, [Validators.required, Validators.min(0)]],
    image_url: [''],
    thumbnail_url: [''],
    category: ['Bowl' as Product['category'], Validators.required],
  });
  
  constructor() {
    effect(() => {
      if (!this.isFullAdmin()) {
        this.productForm.disable();
      } else {
        this.productForm.enable();
      }
    });
  }

  ngOnInit() {
    this.loadProducts();
    this.setupRealtimeListeners();
  }

  ngOnDestroy(): void {
    if (this.productChangesChannel) {
      this.supabaseService.unsubscribeFromChannel(this.productChangesChannel);
    }
  }

  private handleContentChanges(payload: any): void {
    let listSignal: WritableSignal<any[]> = this.products;
    let countSignal: WritableSignal<number> = this.productsTotalCount;

    switch (payload.eventType) {
      case 'INSERT':
        if (!listSignal().some((item) => item.id === payload.new.id)) {
          if (this.productsPage() === 1) {
            listSignal.update((current) => [payload.new, ...current]);
            countSignal.update((c) => c + 1);
          }
        }
        break;
      case 'UPDATE':
        listSignal.update((current) =>
          current.map((item) => (item.id === payload.new.id ? payload.new : item))
        );
        break;
      case 'DELETE':
        if (listSignal().some((item) => item.id === payload.old.id)) {
          listSignal.update((current) =>
            current.filter((item) => item.id !== payload.old.id)
          );
          countSignal.update((c) => c - 1);
        }
        break;
    }
  }

  setupRealtimeListeners() {
    this.productChangesChannel = this.supabaseService.subscribeToTableChanges(
      ['products'],
      (payload) => this.handleContentChanges(payload)
    );
  }

  async loadProducts() {
    this.status.set('loading');
    this.errorMessage.set(null);
    const { data, error, count } = await this.supabaseService.getProducts(
      this.productsPage(),
      this.pageSize
    );
    if (error) {
      this.errorMessage.set(error.message);
      this.status.set('error');
    } else {
      const processedData = (data || []).map(p => ({
        ...p,
        image_url: p.image_url?.trim() || undefined,
        thumbnail_url: p.thumbnail_url?.trim() || undefined
      }));
      this.products.set(processedData);
      this.productsTotalCount.set(count || 0);
      this.status.set('success');
    }
  }

  cancelEdit() {
    this.editingProduct.set(null);
    this.productForm.reset({ category: 'Bowl' });
    this.translationError.set(null);
    this.processingImage.set(false);
    this.imageGenerating.set(false);
    this.imageError.set(null);
    this.errorMessage.set(null);
  }

  addNewProduct() {
    if (this.editingProduct() && !this.editingProduct()?.id) return;
    this.cancelEdit();
    this.editingProduct.set({} as Product);
    this.productForm.reset({ category: 'Bowl' });
    setTimeout(() => {
      const element = document.getElementById('add-product-form');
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

  editProduct(product: Product) {
    if (this.editingProduct()?.id === product.id) {
      this.cancelEdit();
      return;
    }
    this.cancelEdit();
    this.editingProduct.set(product);
    this.productForm.patchValue({
      id: product.id,
      name_en: product.name?.en,
      name_zh_tw: product.name?.['zh-TW'],
      name_ne: product.name?.ne,
      description_en: product.description?.en,
      description_zh_tw: product.description?.['zh-TW'],
      description_ne: product.description?.ne,
      note_en: product.note?.en,
      note_zh_tw: product.note?.['zh-TW'],
      note_ne: product.note?.ne,
      diameter: product.diameter,
      price: product.price,
      image_url: product.image_url,
      thumbnail_url: product.thumbnail_url,
      category: product.category,
    });
    setTimeout(() => {
      const element = document.getElementById(`edit-product-form-${product.id}`);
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

  async saveProduct() {
    if (this.productForm.invalid || !this.isFullAdmin()) return;
    this.isSubmitting.set(true);
    this.errorMessage.set(null);
    try {
      const formData = this.productForm.getRawValue();
      const { id, ...productData } = {
        id: formData.id,
        name: {
          en: formData.name_en,
          'zh-TW': formData.name_zh_tw,
          ne: formData.name_ne,
        },
        description: {
          en: formData.description_en,
          'zh-TW': formData.description_zh_tw,
          ne: formData.description_ne,
        },
        note: {
          en: formData.note_en,
          'zh-TW': formData.note_zh_tw,
          ne: formData.note_ne,
        },
        diameter: formData.diameter,
        price: formData.price,
        image_url: formData.image_url,
        thumbnail_url: formData.thumbnail_url,
        category: formData.category,
      };
      const promise = id
        ? this.supabaseService.updateProduct(id, productData as Partial<Product>)
        : this.supabaseService.insertProduct(
            productData as Omit<Product, 'id' | 'created_at'>
          );
      const { data, error } = await promise;
      if (error) throw error;

      const savedProduct = data?.[0] as Product;
      if (savedProduct) {
        if (id) {
          this.products.update((ps) =>
            ps.map((p) => (p.id === id ? savedProduct : p))
          );
        } else {
          if (this.productsPage() === 1) {
            this.products.update((ps) => [savedProduct, ...ps]);
          }
          this.productsTotalCount.update((c) => c + 1);
        }
      }
      this.cancelEdit();
    } catch (e: any) {
      console.error('Failed to save product:', e);
      this.errorMessage.set(e.message || 'errors.saveFailed');
    } finally {
      this.isSubmitting.set(false);
    }
  }

  async deleteProduct(id: number | undefined) {
    if (!id || !this.isFullAdmin()) return;
    const confirmed = await this.confirmationDialogService.open(
      'dialog.confirm.messages.deleteProduct'
    );
    if (!confirmed) return;
    this.isSubmitting.set(true);
    this.errorMessage.set(null);
    try {
      const { error } = await this.supabaseService.deleteProduct(id);
      if (error) throw error;
      this.products.update((ps) => ps.filter((p) => p.id !== id));
      this.productsTotalCount.update((c) => c - 1);
      if (this.editingProduct()?.id === id) {
        this.cancelEdit();
      }
    } catch (e: any) {
      console.error('Failed to delete product:', e);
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
        if (val) {
          request[prefix] = val;
        }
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
    } finally {
      this.isTranslating.set(false);
    }
  }

  async onFileSelected(event: Event, form: FormGroup) {
    if (!this.isFullAdmin()) return;
    const file = (event.target as HTMLInputElement)?.files?.[0];
    if (!file) return;

    this.processingImage.set(true);
    this.imageError.set(null);

    try {
      const { data, error } =
        await this.supabaseService.uploadImageAssetWithThumbnail(file);
      if (error) throw error;
      if (data) {
        const patch = {
          image_url: data.publicUrl,
          thumbnail_url: data.thumbnailUrl,
        };
        form.patchValue(patch);
      }
    } catch (error) {
      this.imageError.set('errors.imageUploadFailed');
    } finally {
      this.processingImage.set(false);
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
      const name = form.get('name_en')?.value;
      const desc = form.get('description_en')?.value || '';

      if (!name) {
        this.imageError.set('errors.titleRequired');
        return;
      }

      const prompt = `A professional photo of a ${name.toLowerCase()}, a nepalese singing bowl. ${desc}. Serene, spiritual, beautifully lit for e-commerce.`;

      const b64 = await this.geminiService.generateImage(prompt, '1:1');
      if (!b64) {
        this.imageError.set('errors.imageGenerationNoImage');
        return;
      }

      this.processingImage.set(true);
      const file = this.base64ToFile(
        b64,
        `${name.replace(/\s+/g, '_').toLowerCase()}.jpg`,
        'image/jpeg'
      );
      const { data, error } =
        await this.supabaseService.uploadImageAssetWithThumbnail(file);
      if (error) throw error;
      
      if (data) {
        const patch = {
          image_url: data.publicUrl,
          thumbnail_url: data.thumbnailUrl,
        };
        form.patchValue(patch);

        const productId = form.get('id')?.value;
        if (productId) {
          const { error: updateError } = await this.supabaseService.updateProduct(productId, patch);
          if (updateError) throw updateError;
          // Optimistically update local state for immediate UI feedback
          this.products.update(products => products.map(p => p.id === productId ? {...p, ...patch} : p));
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
    if (page < 1 || page > this.productsTotalPages()) return;
    this.productsPage.set(page);
    this.selectedProductIds.set([]);
    this.loadProducts();
  }

  toggleSelection(id: number, listSignal: ReturnType<typeof signal<number[]>>) {
    listSignal.update((ids) =>
      ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id]
    );
  }

  toggleSelectAll(
    event: Event,
    itemsSignal: ReturnType<typeof signal<any[]>>,
    selectedIdsSignal: ReturnType<typeof signal<number[]>>
  ) {
    const isChecked = (event.target as HTMLInputElement).checked;
    if (isChecked) {
      selectedIdsSignal.set(itemsSignal().map((item) => item.id));
    } else {
      selectedIdsSignal.set([]);
    }
  }

  areAllSelected(
    itemsSignal: ReturnType<typeof signal<any[]>>,
    selectedIdsSignal: ReturnType<typeof signal<number[]>>
  ): boolean {
    const currentItems = itemsSignal();
    const selectedIds = selectedIdsSignal();
    return (
      currentItems.length > 0 && currentItems.every((item) => selectedIds.includes(item.id))
    );
  }

  async deleteSelected() {
    if (!this.isFullAdmin()) return;
    const ids = this.selectedProductIds();
    if (ids.length === 0) return;
    const confirmed = await this.confirmationDialogService.open(
      'dialog.confirm.messages.deleteSelectedItems',
      { count: ids.length.toString() }
    );
    if (!confirmed) return;
    this.isSubmitting.set(true);
    this.errorMessage.set(null);
    try {
      const { error } = await this.supabaseService.deleteProducts(ids);
      if (error) throw error;
      this.products.update((items) =>
        items.filter(item => !ids.includes(item.id!))
      );
      this.productsTotalCount.update(c => c - ids.length);
      this.selectedProductIds.set([]);
    } catch (e: any) {
      console.error('Failed to delete selected products:', e);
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
    const selectedIds = this.selectedProductIds();
    const itemsToProcess = this.products().filter(
      p => selectedIds.includes(p.id!) && p.image_url && !p.thumbnail_url
    );

    let processedCount = 0;
    try {
      for (const item of itemsToProcess) {
        this.batchThumbnailStatus.set(this.translationService.translate('errors.batchThumbnailProgress', { processed: (processedCount + 1).toString(), total: itemsToProcess.length.toString()}));
        if (item.image_url) {
          const { data, error: createThumbError } = await this.supabaseService.createThumbnailForExistingImage(item.image_url);
          if (createThumbError) throw createThumbError;
          if (data) {
            const { error: updateError } = await this.supabaseService.updateProduct(item.id!, { thumbnail_url: data.thumbnailUrl });
            if (updateError) throw updateError;
            
            this.products.update(items => items.map(i => i.id === item.id ? { ...i, thumbnail_url: data.thumbnailUrl } : i));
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