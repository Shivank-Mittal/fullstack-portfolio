import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { faChevronRight } from '@fortawesome/free-solid-svg-icons';
import { AuthStore } from '../../store/auth/auth.store';
import { NutritionService } from '../../service/nutrition/nutrition.service';
import { CalenderService } from '../../service/calender/calender.service';
import { SuperBaseService } from '../../service/superbase-service/superbase.service';
import { todayIso } from '../../features/nutrition/nutrition.utils';
import {
  DOCUMENT_SECTIONS,
  SCHEDULE_SECTIONS,
  HEALTH_SECTIONS,
  ACTIVITY_SECTIONS,
} from '../information/information.sections';
import {
  calendarSummary,
  greeting,
  nutritionSummary,
  resumeSummary,
  TCalendarSummary,
  TNutritionSummary,
  TResumeSummary,
} from './hub.summaries';

/** A card's data: still loading, failed, or ready (null when there's nothing to show, like no plan today). */
type TLoad<T> = { state: 'loading' } | { state: 'error' } | { state: 'ready'; value: T };

/** The owner's landing page after login: one card per section, each with something live from it. */
@Component({
  selector: 'app-hub',
  imports: [RouterLink, FaIconComponent],
  templateUrl: './hub.component.html',
  styleUrl: './hub.component.css',
})
export class HubComponent implements OnInit {
  private readonly authStore = inject(AuthStore);
  private readonly nutritionService = inject(NutritionService);
  private readonly calenderService = inject(CalenderService);
  private readonly db = inject(SuperBaseService);

  protected readonly chevron = faChevronRight;
  private readonly now = new Date();
  private readonly today = todayIso();

  protected readonly greeting = computed(() => {
    const first = this.authStore.user()?.fullName?.split(' ')[0];
    return first ? `${greeting(this.now)}, ${first}` : greeting(this.now);
  });
  protected readonly dateLabel = this.now.toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  protected readonly nutrition = signal<TLoad<TNutritionSummary | null>>({ state: 'loading' });
  protected readonly calendar = signal<TLoad<TCalendarSummary>>({ state: 'loading' });
  protected readonly resumes = signal<TLoad<TResumeSummary>>({ state: 'loading' });

  protected readonly eatenPercent = computed(() => {
    const n = this.nutrition();
    if (n.state !== 'ready' || !n.value?.plannedKcal) return 0;
    return Math.min(100, Math.round((n.value.eatenKcal / n.value.plannedKcal) * 100));
  });

  /** Sections that are listed but not built yet, shown faded as "Coming soon". */
  protected readonly comingSoon = [
    DOCUMENT_SECTIONS,
    SCHEDULE_SECTIONS,
    HEALTH_SECTIONS,
    ACTIVITY_SECTIONS,
  ]
    .flatMap((s) => s.items)
    .filter((item) => !item.enabled);

  ngOnInit(): void {
    // Each card loads on its own, so a slow or failing one doesn't hold up the others.
    this.load(this.nutrition, async () =>
      nutritionSummary(await this.nutritionService.listPlannedMeals(), this.today),
    );
    this.load(this.calendar, async () => {
      const start = new Date(`${this.today}T00:00:00`);
      const end = new Date(start.getTime() + 86_400_000);
      const { google, apple } = await this.calenderService.getCalendarData(
        start.toISOString(),
        end.toISOString(),
      );
      return calendarSummary([...google, ...apple], this.today, this.now);
    });
    this.load(this.resumes, async () => {
      const { data, error } = await this.db.getTableData('resume_collection');
      if (error) throw error;
      return resumeSummary(data ?? [], this.now);
    });
  }

  private async load<T>(target: ReturnType<typeof signal<TLoad<T>>>, fetch: () => Promise<T>) {
    try {
      target.set({ state: 'ready', value: await fetch() });
    } catch (error) {
      console.error('Home card failed to load:', error);
      target.set({ state: 'error' });
    }
  }
}
