import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { GoogleGenAI, Type } from '@google/genai';

interface TranslationRequest {
  [key: string]: string;
}

interface TranslationResponse {
  [key: string]: {
    [langCode: string]: string;
  };
}

export type AspectRatio = '1:1' | '16:9' | '9:16' | '4:3' | '3:4';

@Injectable({ providedIn: 'root' })
export class GeminiService {
  private ai: GoogleGenAI | null = null;
  private readonly platformId = inject(PLATFORM_ID);
  private readonly storageKey = 'gemini-api-key-v1';

  private clientInitialized = signal(false);
  isClientInitialized = this.clientInitialized.asReadonly();

  constructor() {
    // 1. Try to load from localStorage if in a browser environment
    if (isPlatformBrowser(this.platformId)) {
      try {
        const obfuscatedKey = localStorage.getItem(this.storageKey);
        if (obfuscatedKey) {
          const deobfuscatedKey = atob(obfuscatedKey);
          this.initializeClient(deobfuscatedKey, false);
        }
      } catch (e) {
        console.error("Failed to load or decode Gemini API key from storage. Clearing it.", e);
        this.clearApiKey();
      }
    }

    // 2. If not yet initialized, try to load from environment variable as a fallback
    if (!this.isClientInitialized()) {
      // In some environments (like dev servers or bundlers), process.env can be available.
      // This provides a fallback if no key is in local storage.
      const envApiKey = typeof process !== 'undefined' && (process as any).env ? (process as any).env.API_KEY : undefined;

      if (envApiKey) {
        this.initializeClient(envApiKey, false); // Don't save env var to local storage
      }
    }
  }
  
  private initializeClient(apiKey: string, save: boolean = true): void {
    try {
      if (!apiKey || !apiKey.trim()) {
        this.ai = null;
        this.clientInitialized.set(false);
        if (save) this.clearApiKey();
        return;
      }
      this.ai = new GoogleGenAI({ apiKey });
      this.clientInitialized.set(true);
      if (save && isPlatformBrowser(this.platformId)) {
        const obfuscatedKey = btoa(apiKey);
        localStorage.setItem(this.storageKey, obfuscatedKey);
      }
    } catch (e) {
      console.error("Failed to initialize Gemini AI client:", e);
      this.ai = null;
      this.clientInitialized.set(false);
      this.clearApiKey();
    }
  }

  setApiKey(apiKey: string): void {
    this.initializeClient(apiKey);
  }

  clearApiKey(): void {
    this.ai = null;
    this.clientInitialized.set(false);
    if (isPlatformBrowser(this.platformId)) {
      localStorage.removeItem(this.storageKey);
    }
  }


  async batchTranslate(
    request: TranslationRequest,
    targetLanguages: { code: string; label: string }[],
    sourceLanguage: { code: string; label: string }
  ): Promise<TranslationResponse | null> {
    if (!this.isClientInitialized()) {
      throw new Error('errors.translationFailed');
    }

    const fieldsToTranslate = Object.keys(request);
    if (fieldsToTranslate.length === 0 || targetLanguages.length === 0) {
      return {};
    }

    const langProperties: Record<string, any> = {};
    const requiredLangs: string[] = [];
    for (const lang of targetLanguages) {
      langProperties[lang.code] = {
        type: Type.STRING,
        description: `${lang.label} text.`,
      };
      requiredLangs.push(lang.code);
    }

    const properties: Record<string, any> = {};
    for (const key of fieldsToTranslate) {
      properties[key] = {
        type: Type.OBJECT,
        description: `Translations for the field '${key}'.`,
        properties: langProperties,
        required: requiredLangs,
      };
    }
    const schema = {
      type: Type.OBJECT,
      properties,
      required: fieldsToTranslate,
    };

    const sourceLangLabel = sourceLanguage.label;
    const targetLangString = targetLanguages.map(l => `'${l.label}' ('${l.code}')`).join(', ');
    const prompt = `Translate the ${sourceLangLabel} text for each of the following fields:\n${JSON.stringify(
      request,
      null,
      2
    )}`;

    try {
      const response = await this.ai!.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: schema,
          systemInstruction:
            `You are a translation expert. The user will provide a JSON object with ${sourceLangLabel} text. Your task is to translate the value of EACH field into the following languages: ${targetLangString}. You MUST provide a translated value for every field and every language. DO NOT leave any field empty. Respond with a valid JSON object matching the requested schema. All original keys from the input MUST be present in your response.`,
        },
      });

      const jsonString = response.text.trim();
      try {
        const parsed = JSON.parse(jsonString) as TranslationResponse;
        return parsed;
      } catch (parseError) {
        console.error('Failed to parse Gemini JSON response:', parseError);
        console.error('Raw Gemini response text:', jsonString);
        throw new Error('Received malformed JSON from translation service.');
      }
    } catch (error) {
      console.error('Error calling Gemini API for batch translation:', error);
      throw error;
    }
  }

  async generateImage(prompt: string, aspectRatio: AspectRatio = '1:1'): Promise<string | null> {
    if (!this.isClientInitialized()) {
      throw new Error('admin.form.imageError');
    }

    try {
      const response = await this.ai!.models.generateImages({
        model: 'imagen-4.0-generate-001',
        prompt: prompt,
        config: {
          numberOfImages: 1,
          outputMimeType: 'image/jpeg',
          aspectRatio: aspectRatio,
        },
      });

      if (response.generatedImages && response.generatedImages.length > 0) {
        return response.generatedImages[0].image.imageBytes;
      }
      return null;
    } catch (error) {
      console.error('Error calling Gemini API for image generation:', error);
      throw error;
    }
  }
}
