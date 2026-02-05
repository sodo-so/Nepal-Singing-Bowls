import { Injectable, signal, computed, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

@Injectable({ providedIn: 'root' })
export class TranslationService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly storageKey = 'nepal-singing-bowls-lang';
  private translations = signal<Record<string, any>>({});
  activeLang = signal('en');

  supportedLanguages = signal([
    { code: 'en', label: 'English', isSource: true },
    { code: 'zh-TW', label: '繁體中文' },
    { code: 'ne', label: 'नेपाली' }
  ]);

  sourceLanguage = computed(() => this.supportedLanguages().find(l => l.isSource)?.code || 'en');
  targetLanguages = computed(() => this.supportedLanguages().filter(l => !l.isSource));

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      const storedLang = localStorage.getItem(this.storageKey);
      this.loadTranslations(storedLang || 'en');
    } else {
      this.loadTranslations('en'); // Default for server-side
    }
  }

  async loadTranslations(lang: string): Promise<void> {
    try {
      // DEPLOYMENT NOTE:
      // This fetch path assumes the 'assets' folder is served from the root of the application,
      // which is standard when it is placed inside the 'public' directory.
      // The expected structure is: `public/assets/i18n/`.
      // If translations fail to load, ensure your deployment includes this folder structure.
      const response = await fetch(`assets/i18n/${lang}.json`);
      if (!response.ok) {
        throw new Error(`Could not load translation file for language: ${lang}`);
      }
      const translations = await response.json();
      this.translations.set(translations);
      this.activeLang.set(lang);
      document.documentElement.lang = lang;
       if (isPlatformBrowser(this.platformId)) {
        localStorage.setItem(this.storageKey, lang);
      }
    } catch (error) {
      console.error('Translation loading failed:', error);
      // Fallback to English if loading fails
      if (lang !== 'en') {
        await this.loadTranslations('en');
      }
    }
  }

  translate(key: string | Record<string, any> | null | undefined, params: Record<string, string> = {}): any {
    if (!key) {
      return '';
    }

    // Handle localized text objects from the database
    if (typeof key === 'object' && key !== null) {
      const lang = this.activeLang();
      // Use active language, fallback to 'en', then return the object itself or empty string
      return key[lang] || key['en'] || (Object.keys(key).length > 0 ? key : '');
    }

    // Handle translation keys for UI elements
    if (typeof key === 'string') {
      const keys = key.split('.');
      let result: any = this.translations();
      for (const k of keys) {
        result = result?.[k];
        if (result === undefined) {
          return key; // Return key if not found
        }
      }
      
      if (typeof result === 'string') {
        Object.keys(params).forEach(paramKey => {
          result = result.replace(new RegExp(`{{\\s*${paramKey}\\s*}}`, 'g'), params[paramKey]);
        });
      }
      return result;
    }
    
    return '';
  }
}