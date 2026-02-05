import {
  Component,
  ChangeDetectionStrategy,
  inject,
  signal,
  OnInit,
} from "@angular/core";
import { CommonModule } from "@angular/common";
import { Router } from "@angular/router";
import { TranslatePipe } from "../../i18n/translate.pipe";
import { SupabaseService } from "../../services/supabase.service";
import { UserMessage } from "../../models/user-message.model";
import { LoginDialogService } from "../../services/login-dialog.service";

type Status = "checking-auth" | "loading" | "success" | "empty" | "error";

@Component({
  selector: "app-messages",
  imports: [CommonModule, TranslatePipe],
  templateUrl: "./messages.component.html",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MessagesComponent implements OnInit {
  supabaseService = inject(SupabaseService);
  router: Router = inject(Router);
  loginDialogService = inject(LoginDialogService);
  messages = signal<UserMessage[]>([]);
  status = signal<Status>("checking-auth");

  async ngOnInit() {
    this.status.set("checking-auth");
    await this.supabaseService.authReady;

    if (!this.supabaseService.user()) {
      this.loginDialogService.open("login");
      this.router.navigate(["/"]);
      return;
    }

    this.status.set("loading");
    const { data, error } = await this.supabaseService.getUserMessages();
    if (error) {
      console.error("Error fetching messages:", error.message);
      this.status.set("error");
    } else {
      const fetchedMessages = data || [];
      this.messages.set(fetchedMessages);
      this.status.set(fetchedMessages.length > 0 ? "success" : "empty");

      // Mark fetched messages as read
      const unreadMessageIds = fetchedMessages
        .filter((m) => !m.is_read)
        .map((m) => m.id);

      if (unreadMessageIds.length > 0) {
        await this.supabaseService.markMessagesAsRead(unreadMessageIds);
      }
    }
  }
}
