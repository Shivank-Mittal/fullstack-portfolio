import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { NutritionService } from '../../../service/nutrition/nutrition.service';
import { TNutritionDay, TPlannedMeal } from '../../../types/TNutrition';
import { TDayAdherence, weekAdherence } from '../swaps/meal-swaps';
import { shiftDate, todayIso, weekDates, weekSeries } from '../nutrition.utils';
import { weekChartOptions } from './week-chart-options';
import { NutritionWeekChartComponent } from './nutrition-week-chart.component';

const shortDay = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
  });

/** Week by week: planned vs eaten calories and protein, as numbers and a chart. */
@Component({
  selector: 'app-nutrition-statistics',
  imports: [NutritionWeekChartComponent],
  templateUrl: './nutrition-statistics.component.html',
  styleUrls: ['../nutrition-views.css', './eaten-week.css'],
})
export class NutritionStatisticsComponent {
  private readonly nutritionService = inject(NutritionService);

  /** Any date in the week shown first; defaults to today. */
  readonly anchor = input(todayIso());

  private readonly offsetWeeks = signal(0);
  private readonly days = signal<TNutritionDay[]>([]);
  protected readonly failed = signal(false);
  protected readonly date = computed(() => shiftDate(this.anchor(), this.offsetWeeks() * 7));
  protected readonly series = computed(() => weekSeries(this.days(), this.date()));
  protected readonly rangeLabel = computed(() => {
    const dates = this.series().dates;
    return `${shortDay(dates[0])} – ${shortDay(dates[6])}`;
  });
  protected readonly chartOptions = computed(() => weekChartOptions(this.series()));

  private readonly meals = signal<TPlannedMeal[]>([]);
  /** What was actually eaten each day of the week, swaps included. */
  protected readonly eatenWeek = computed(() =>
    weekAdherence(this.meals(), this.series().dates, todayIso()),
  );
  /** The tallest day's meal count, so the daily bars share one scale. */
  private readonly barMax = computed(() =>
    Math.max(1, ...this.eatenWeek().days.map((d) => d.asPlanned + d.swapped + d.skipped)),
  );

  protected barHeight(count: number): number {
    return Math.round((count / this.barMax()) * 100);
  }

  protected dayLabel(day: TDayAdherence): string {
    return `${day.asPlanned} as planned, ${day.swapped} swapped, ${day.skipped} skipped`;
  }

  constructor() {
    this.loadMeals();
    effect(() => {
      const dates = weekDates(this.date());
      untracked(() => this.load(dates[0], dates[6]));
    });
  }

  protected step(by: number) {
    this.offsetWeeks.update((w) => w + by);
  }

  private async loadMeals() {
    try {
      this.meals.set(await this.nutritionService.listPlannedMeals());
    } catch {
      this.meals.set([]);
    }
  }

  private async load(from: string, to: string) {
    try {
      this.days.set(await this.nutritionService.listDays(from, to));
      this.failed.set(false);
    } catch {
      this.days.set([]);
      this.failed.set(true);
    }
  }
}
