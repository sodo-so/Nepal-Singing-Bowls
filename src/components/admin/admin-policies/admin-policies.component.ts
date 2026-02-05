import { Component, ChangeDetectionStrategy, signal, inject, effect, WritableSignal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, FormGroup } from '@angular/forms';
import { TranslatePipe } from '../../../i18n/translate.pipe';
import { SupabaseService } from '../../../services/supabase.service';
import { GeminiService } from '../../../services/gemini.service';
import { TranslationService } from '../../../i18n/translation.service';
import { ErrorDialogService } from '../../../services/error-dialog.service';
import { GeminiApiKeyDialogService } from '../../../services/gemini-api-key-dialog.service';

type Status = 'loading' | 'success' | 'error';

@Component({
  selector: 'app-admin-policies',
  imports: [ReactiveFormsModule, TranslatePipe],
  templateUrl: './admin-policies.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminPoliciesComponent {
  supabaseService = inject(SupabaseService);
  geminiService = inject(GeminiService);
  translationService = inject(TranslationService);
  errorDialogService: ErrorDialogService = inject(ErrorDialogService);
  geminiApiKeyDialogService = inject(GeminiApiKeyDialogService);
  private fb: FormBuilder = inject(FormBuilder);

  status = signal<Status>('success');
  isSubmitting = signal(false);
  siteContent = this.supabaseService.siteContent;
  isFullAdmin = this.supabaseService.isAdmin;
  
  isTranslating = signal<boolean>(false);
  translationError = signal<string | null>(null);
  isPrivacyTranslateMenuOpen = signal(false);
  isRefundTranslateMenuOpen = signal(false);
  isTermsTranslateMenuOpen = signal(false);

  supportedLanguages = this.translationService.supportedLanguages;
  targetLanguages = this.translationService.targetLanguages;
  
  activePrivacyTab = signal('en');
  activeRefundTab = signal('en');
  activeTermsTab = signal('en');

  policiesForm: FormGroup;
  
  private readonly allPolicies = {
      privacy_policy: ['title', 'p1', 's1.title', 's1.p1', 's2.title', 's2.p1', 's2.l1', 's2.l2', 's2.l3', 's2.l4', 's2.l5', 's2.l6', 's2.l7', 's3.title', 's3.p1', 's4.title', 's4.p1', 'effectiveDate'],
      refund_policy: ['title', 'p1', 's1.title', 's1.p1', 's2.title', 's2.p1', 's3.title', 's3.p1', 's4.title', 's4.p1'],
      terms_of_service: ['title', 's1.title', 's1.p1', 's2.title', 's2.p1', 's2.l1', 's2.l2', 's2.l3', 's2.l4', 's2.l5', 's2.p2', 's3.title', 's3.p1', 's4.title', 's4.p1', 's5.title', 's5.p1', 's6.title', 's6.p1', 's7.title', 's7.p1', 's8.title', 's8.p1'],
  };

  constructor() {
    const policyControls: Record<string, any> = {};
    const languages = this.supportedLanguages();

    for (const [policyKey, fields] of Object.entries(this.allPolicies)) {
        for (const field of fields) {
            for (const lang of languages) {
                const langSuffix = lang.code.replace('-', '_').toLowerCase();
                policyControls[`${policyKey}_${field.replace('.', '_')}_${langSuffix}`] = [''];
            }
        }
    }
    this.policiesForm = this.fb.group(policyControls);

    effect(() => {
        const content = this.siteContent();
        if (Object.keys(content).length > 0) {
            this.patchPoliciesForm(content);
        }
    });

    effect(() => {
      if (!this.isFullAdmin()) {
        this.policiesForm.disable();
      } else {
        this.policiesForm.enable();
      }
    });
  }

  patchPoliciesForm(content: Record<string, any>) {
    const patch: Record<string, any> = {};
    Object.keys(content).forEach(key => {
        if (this.allPolicies.hasOwnProperty(key)) {
            const policyData = content[key].content;
            if (policyData) {
              for (const lang in policyData) {
                  const langData = policyData[lang];
                  const langSuffix = lang.replace('-', '_').toLowerCase();
                  
                  const flatten = (obj: any, prefix = '') => {
                      for (const prop in obj) {
                          const newPrefix = prefix ? `${prefix}_${prop}` : prop;
                          if (typeof obj[prop] === 'object' && obj[prop] !== null) {
                              flatten(obj[prop], newPrefix);
                          } else {
                              patch[`${key}_${newPrefix}_${langSuffix}`] = obj[prop];
                          }
                      }
                  };
                  flatten(langData);
              }
            }
        }
    });
    this.policiesForm.patchValue(patch, { emitEvent: false });
  }

  async savePolicies() {
    if (!this.isFullAdmin()) return;
    this.isSubmitting.set(true);
    const formValues = this.policiesForm.getRawValue();
    
    const setNestedValue = (obj: any, path: string[], value: any) => {
        let current = obj;
        for (let i = 0; i < path.length - 1; i++) {
            const part = path[i];
            current = current[part] = current[part] || {};
        }
        current[path[path.length - 1]] = value;
    };

    const finalUpdates: Record<string, any> = {};
    for (const [policyKey, fields] of Object.entries(this.allPolicies)) {
        const policyUpdate: Record<string, any> = {};
        for (const lang of this.supportedLanguages()) {
            policyUpdate[lang.code] = {};
        }

        for (const fieldPath of fields) {
            const formKeyPrefix = `${policyKey}_${fieldPath.replace('.', '_')}`;
            for (const lang of this.supportedLanguages()) {
                const langSuffix = lang.code.replace('-', '_').toLowerCase();
                const val = formValues[`${formKeyPrefix}_${langSuffix}`];
                setNestedValue(policyUpdate[lang.code], fieldPath.split('.'), val || '');
            }
        }
        finalUpdates[policyKey] = policyUpdate;
    }

    const promises = Object.keys(finalUpdates).map(key => 
      this.supabaseService.updateSiteContent(key, { content: finalUpdates[key] })
    );
    
    try {
        const results = await Promise.all(promises);
        results.forEach(res => { if(res.error) throw res.error; });
        this.policiesForm.markAsPristine();
    } catch (e: unknown) {
        console.error("Error saving policies:", e);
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

  async handleAutoTranslatePolicy(
    policyKey: 'privacy_policy' | 'refund_policy' | 'terms_of_service',
    menuSignal: WritableSignal<boolean>,
    sourceLang: { code: string; label: string }
  ) {
    if (!this.isFullAdmin()) return;
    if (!this.geminiService.isClientInitialized()) {
      const keyWasSet = await (this.geminiApiKeyDialogService as any).open();
      if (!keyWasSet) {
        menuSignal.set(false);
        return;
      }
    }
    this.autoTranslatePolicy(policyKey, menuSignal, sourceLang);
  }

  async autoTranslatePolicy(
    policyKey: 'privacy_policy' | 'refund_policy' | 'terms_of_service',
    menuSignal: WritableSignal<boolean>,
    sourceLang: { code: string; label: string }
  ) {
    this.isTranslating.set(true);
    this.translationError.set(null);
    menuSignal.set(false);

    try {
        const formValues = this.policiesForm.getRawValue();
        const request: { [key: string]: string } = {};
        const sourceLangSuffix = `_${sourceLang.code.replace('-', '_').toLowerCase()}`;
        
        for (const key in formValues) {
            if (key.startsWith(policyKey) && key.endsWith(sourceLangSuffix)) {
                const value = formValues[key];
                if (value) {
                    const requestKey = key.replace(`${policyKey}_`, '').replace(sourceLangSuffix, '');
                    request[requestKey] = value;
                }
            }
        }

        if (Object.keys(request).length === 0) {
            this.translationError.set('errors.translationNoSourceText');
            return;
        }

        const targetLangs = this.supportedLanguages().filter(l => l.code !== sourceLang.code);
        if(targetLangs.length === 0) return;

        const translations = await this.geminiService.batchTranslate(request, targetLangs, sourceLang);
        if (translations) {
            const patch: Record<string, string> = {};
            for (const requestKey in translations) {
              for (const lang of targetLangs) {
                const formKey = `${policyKey}_${requestKey}_${lang.code.replace('-', '_').toLowerCase()}`;
                patch[formKey] = translations[requestKey][lang.code];
              }
            }
            this.policiesForm.patchValue(patch);
            this.policiesForm.markAsDirty();
        } else {
            throw new Error('Empty response from translation service.');
        }
    } catch (error) {
        this.translationError.set('errors.translationFailed');
    } finally {
        this.isTranslating.set(false);
    }
  }
  
  setActiveTab(policy: 'privacy' | 'refund' | 'terms', langCode: string) {
    if (policy === 'privacy') this.activePrivacyTab.set(langCode);
    if (policy === 'refund') this.activeRefundTab.set(langCode);
    if (policy === 'terms') this.activeTermsTab.set(langCode);
  }

  resetStatus() {
    this.status.set('success');
  }
}
