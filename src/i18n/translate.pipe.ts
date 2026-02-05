import { Pipe, PipeTransform, inject } from '@angular/core';
import { TranslationService } from './translation.service';

@Pipe({
  name: 'translate',
  pure: false, // Impure pipe to re-evaluate when language changes
})
export class TranslatePipe implements PipeTransform {
  private translationService = inject(TranslationService);

  transform(key: string | Record<string, any> | null | undefined, params: Record<string, string> = {}): any {
    return this.translationService.translate(key, params);
  }
}