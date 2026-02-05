import { Component, ChangeDetectionStrategy, signal, computed, inject, OnInit, OnDestroy } from '@angular/core';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { SupabaseService } from '../../services/supabase.service';
import { Course } from '../../models/course.model';
import { RouterLink } from '@angular/router';
// FIX: The type `RealtimeChannel` is not available in the user's version of `@supabase/supabase-js`.
// import type { RealtimeChannel } from '@supabase/supabase-js';

type Status = 'loading' | 'success' | 'error';

@Component({
  selector: 'app-courses',
  imports: [TranslatePipe, RouterLink],
  templateUrl: './courses.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CoursesComponent implements OnInit, OnDestroy {
  supabaseService = inject(SupabaseService);
  courses = signal<Course[]>([]);
  status = signal<Status>('loading');
  searchTerm = signal('');

  // FIX: Use `any` type for `courseChangesChannel` as `RealtimeChannel` is not available.
  private courseChangesChannel: any | null = null;
  
  filteredCourses = computed(() => {
    const term = this.searchTerm().toLowerCase();
    
    if (!term) {
        return this.courses();
    }
    
    return this.courses().filter(course => {
        const title = Object.values(course.title || {}).join(' ').toLowerCase();
        const description = Object.values(course.description || {}).join(' ').toLowerCase();
        const instructor = (course.instructor || '').toLowerCase();
        return title.includes(term) || description.includes(term) || instructor.includes(term);
    });
  });

  async ngOnInit() {
    this.status.set('loading');
    const { data, error } = await this.supabaseService.getCourses(1, 1000);
    if (error) {
      console.error('Error fetching courses:', error.message);
      this.status.set('error');
    } else {
      this.courses.set(data || []);
      this.status.set('success');

      this.courseChangesChannel = this.supabaseService.subscribeToTableChanges(
        ['courses'],
        this.supabaseService.getPublicRealtimeListUpdater(this.courses)
      );
    }
  }

  ngOnDestroy(): void {
    if (this.courseChangesChannel) {
      this.supabaseService.unsubscribeFromChannel(this.courseChangesChannel);
    }
  }

  onSearch(event: Event) {
    this.searchTerm.set((event.target as HTMLInputElement).value);
  }
}
