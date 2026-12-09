import { Component, computed, input, output, signal } from '@angular/core';
import { TMealType, TPlannedMeal } from '../../../types/TNutrition';
import { formatShortDate, monthCells } from '../nutrition.utils';
import {
  canUse,
  dayChoices,
  dayMarks,
  followPreview,
  MEAL_TYPE_LABELS,
  mealState,
  mealTitle,
  stateLabel,
} from './meal-swaps';

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

function shiftMonth(month: string, by: number): string {
  const [year, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(year, m - 1 + by, 1));
  return d.toISOString().slice(0, 7);
}

/**
 * Picks what to eat in one slot: a month calendar with dots on days that have meals left, then
 * that day's meals to use one of, or the whole day to follow.
 */
@Component({
  selector: 'app-nutrition-swap-calendar',
  templateUrl: './swap-calendar.component.html',
  styleUrl: './swap-picker.css',
})
export class NutritionSwapCalendarComponent {
  readonly meals = input.required<TPlannedMeal[]>();
  /** The day being changed. */
  readonly date = input.required<string>();
  readonly slot = input.required<TMealType>();
  readonly today = input.required<string>();
  readonly picked = output<string>();
  readonly followed = output<string>();
  readonly closed = output<void>();

  protected readonly weekdays = WEEKDAYS;
  private readonly shownMonth = signal<string | null>(null);
  protected readonly chosen = signal<string | null>(null);

  protected readonly month = computed(() => this.shownMonth() ?? this.date().slice(0, 7));
  protected readonly monthLabel = computed(() =>
    new Date(`${this.month()}-01T00:00:00Z`).toLocaleDateString('en-GB', {
      timeZone: 'UTC',
      month: 'long',
      year: 'numeric',
    }),
  );
  protected readonly cells = computed(() => monthCells(this.month()));
  protected readonly marks = computed(() => dayMarks(this.meals(), this.date(), this.today()));
  protected readonly slotLabel = computed(() => MEAL_TYPE_LABELS[this.slot()].toLowerCase());

  protected readonly choices = computed(() => {
    const chosen = this.chosen();
    return chosen ? dayChoices(this.meals(), chosen, this.slot()) : [];
  });
  protected readonly chosenTitle = computed(() => {
    const first = this.choices()[0];
    if (!first) return '';
    return `${first.day_number ? `Day ${first.day_number} · ` : ''}${formatShortDate(first.plan_date)}`;
  });
  protected readonly followCount = computed(() => {
    const chosen = this.chosen();
    return chosen ? followPreview(this.meals(), chosen, this.date()).replace.length : 0;
  });

  protected readonly title = mealTitle;
  protected readonly typeLabels = MEAL_TYPE_LABELS;

  protected stepMonth(by: number) {
    this.shownMonth.set(shiftMonth(this.month(), by));
  }

  protected usable(meal: TPlannedMeal): boolean {
    return canUse(meal, this.date());
  }

  protected tag(meal: TPlannedMeal): string {
    return stateLabel(mealState(meal, this.meals(), this.today()));
  }

  protected dayNumber(date: string): number {
    return Number(date.slice(8));
  }
}
