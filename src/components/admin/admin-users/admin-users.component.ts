import { Component, ChangeDetectionStrategy, signal, inject, OnInit, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslatePipe } from '../../../i18n/translate.pipe';
import { SupabaseService } from '../../../services/supabase.service';
import { Profile } from '../../../models/profile.model';
import { UserMessage } from '../../../models/user-message.model';
import { ErrorDialogService } from '../../../services/error-dialog.service';

type Status = 'loading' | 'success' | 'error';
type MessageStatus = 'loading' | 'success' | 'empty' | 'error';

@Component({
  selector: 'app-admin-users',
  imports: [CommonModule, TranslatePipe, ReactiveFormsModule],
  templateUrl: './admin-users.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminUsersComponent implements OnInit {
  supabaseService = inject(SupabaseService);
  errorDialogService: ErrorDialogService = inject(ErrorDialogService);
  private fb: FormBuilder = inject(FormBuilder);

  status = signal<Status>('loading');
  errorMessage = signal<string | null>(null);
  users = signal<Profile[]>([]);
  
  selectedUser = signal<Profile | null>(null);
  
  messages = signal<UserMessage[]>([]);
  messageStatus = signal<MessageStatus>('empty');
  isSubmitting = signal(false);

  isFullAdmin = this.supabaseService.isAdmin;

  messageForm = this.fb.group({
    content: ['', Validators.required],
  });

  constructor() {
    effect(() => {
      if (!this.isFullAdmin()) {
        this.messageForm.disable();
      } else {
        this.messageForm.enable();
      }
    });
  }

  async ngOnInit() {
    this.status.set('loading');
    await this.supabaseService.authReady;
    const { data, error } = await this.supabaseService.getAllProfiles();
    if (error) {
      this.errorMessage.set(error.message);
      this.status.set('error');
    } else {
      this.users.set(data || []);
      this.status.set('success');
    }
  }

  async selectUser(user: Profile) {
    this.selectedUser.set(user);
    this.messageStatus.set('loading');
    this.messages.set([]);
    this.messageForm.reset();

    const { data, error } = await this.supabaseService.getMessagesForUser(user.id);

    if (error) {
      this.messageStatus.set('error');
    } else {
      this.messages.set(data || []);
      this.messageStatus.set(data && data.length > 0 ? 'success' : 'empty');
    }
  }

  async sendMessage() {
    if (this.messageForm.invalid || !this.selectedUser() || !this.isFullAdmin()) return;

    this.isSubmitting.set(true);
    const content = this.messageForm.value.content!;
    const userId = this.selectedUser()!.id;

    try {
      const { error } = await this.supabaseService.sendMessageToUser(userId, null, content);
      if (error) throw error;
      
      // Optimistically add the new message to the top of the list
      const newMessage: UserMessage = {
        id: Date.now(), // Temporary ID
        created_at: new Date().toISOString(),
        user_id: userId,
        order_id: null,
        content: content,
        is_read: true, // It's from the admin
      };
      this.messages.update(current => [newMessage, ...current]);
      this.messageStatus.set('success');
      this.messageForm.reset();
    } catch (e: unknown) {
      console.error('Failed to send message:', e);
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

  async updateRole(event: Event) {
    const newRole = (event.target as HTMLSelectElement).value as Profile['role'];
    const user = this.selectedUser();
    if (!user || !this.isFullAdmin()) return;
    
    this.isSubmitting.set(true);
    try {
      const { data, error } = await this.supabaseService.updateUserRole(user.id, newRole);
      if (error) throw error;
      
      // Update local state
      this.users.update(users => 
        users.map(u => u.id === user.id ? { ...u, role: newRole } : u)
      );
      this.selectedUser.update(su => su ? { ...su, role: newRole } : null);

    } catch (e: any) {
      this.errorDialogService.open(e.message || 'errors.saveFailed');
      // Revert the dropdown if the update fails
      (event.target as HTMLSelectElement).value = user.role;
    } finally {
      this.isSubmitting.set(false);
    }
  }
}
