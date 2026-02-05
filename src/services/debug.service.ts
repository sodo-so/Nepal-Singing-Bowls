import { Injectable } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class DebugService {
  // Set to true to enable debug mode features, like auto-filling the login form.
  public readonly isDebugMode = true;
}
