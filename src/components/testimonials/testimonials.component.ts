import {
  Component,
  ChangeDetectionStrategy,
  signal,
  inject,
  OnInit,
} from "@angular/core";
import { TranslatePipe } from "../../i18n/translate.pipe";
import { SupabaseService } from "../../services/supabase.service";
import { Testimonial } from "../../models/testimonial.model";

type Status = "loading" | "success" | "error";

@Component({
  selector: "app-testimonials",
  imports: [TranslatePipe],
  templateUrl: "./testimonials.component.html",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TestimonialsComponent implements OnInit {
  supabaseService = inject(SupabaseService);
  testimonials = signal<Testimonial[]>([]);
  status = signal<Status>("loading");

  async ngOnInit() {
    this.status.set("loading");
    const { data, error } = await this.supabaseService.getTestimonials(1, 1000);
    if (error) {
      console.error("Error fetching testimonials:", error.message);
      this.status.set("error");
    } else {
      this.testimonials.set(data || []);
      this.status.set("success");
    }
  }

  getStars(rating: number): boolean[] {
    return Array(5)
      .fill(false)
      .map((_, i) => i < rating);
  }
}
