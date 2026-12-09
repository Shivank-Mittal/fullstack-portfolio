import {
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { NutritionService } from '../../../service/nutrition/nutrition.service';
import { ToastService } from '../../../service/toast-service/toast.service';
import { TMealType, TNutritionDay, TPlannedMeal } from '../../../types/TNutrition';
import { dayHeadline, formatShortDate, todayIso } from '../nutrition.utils';
import {
  MEAL_TYPE_LABELS,
  mealState,
  mealTitle,
  notEatenYet,
  slotsForDate,
  stateLabel,
  TSlot,
} from '../swaps/meal-swaps';
import { NutritionSwapCalendarComponent } from '../swaps/swap-calendar.component';

/** How many meals the "Not eaten yet" list shows under today's plan. */
const NOT_EATEN_SHOWN = 8;

/**
 * One day's whole plan, slot by slot: what is eaten in each meal (its own, or one swapped in
 * from another day), with an eaten checkbox, swap controls and the meals still waiting.
 */
@Component({
  selector: 'app-nutrition-day',
  imports: [RouterLink, NgTemplateOutlet, NutritionSwapCalendarComponent],
  templateUrl: './nutrition-day.component.html',
  styleUrl: './nutrition-day.component.css',
})
export class NutritionDayComponent {
  private readonly nutritionService = inject(NutritionService);
  private readonly toastService = inject(ToastService);

  readonly date = input.required<string>();
  /** Emits the day after a meal's eaten state is saved, so lists can stay in step. */
  readonly dayChange = output<TNutritionDay>();

  protected readonly day = signal<TNutritionDay | null>(null);
  protected readonly neighbours = signal<{ prev: string | null; next: string | null }>({
    prev: null,
    next: null,
  });
  protected readonly loading = signal(true);
  /** Every planned meal: slots can hold meals from other days. */
  protected readonly meals = signal<TPlannedMeal[]>([]);
  /** The slot whose swap calendar is open. */
  protected readonly picking = signal<TMealType | null>(null);
  protected readonly busy = signal(false);
  protected readonly today = todayIso();
  protected readonly typeLabels = MEAL_TYPE_LABELS;
  protected readonly title = mealTitle;
  /** Viewers see the plan read-only; only the owner ticks meals. */
  protected readonly canEdit = () => this.nutritionService.canEdit();

  protected readonly headline = computed(() => {
    const day = this.day();
    return day ? dayHeadline(day) : 'Nutrition plan';
  });
  protected readonly dateLabel = computed(() => formatShortDate(this.date()));
  protected readonly slots = computed(() => slotsForDate(this.meals(), this.date()));
  protected readonly eaten = computed(() =>
    this.slots().reduce((sum, s) => sum + (s.meal?.eaten_at ? s.meal.calories : 0), 0),
  );
  protected readonly isToday = computed(() => this.date() === this.today);
  // Today's own swapped-out meals already show above ("instead of …", with Undo).
  protected readonly waiting = computed(() =>
    notEatenYet(this.meals(), this.today)
      .filter((m) => m.plan_date !== this.date())
      .slice(0, NOT_EATEN_SHOWN),
  );
  protected readonly progress = computed(() => {
    const total = this.day()?.calories ?? 0;
    return total ? Math.min(100, Math.round((this.eaten() / total) * 100)) : 0;
  });

  constructor() {
    effect(() => {
      const date = this.date();
      untracked(() => this.load(date));
    });
  }

  /** A meal served in from another day, as "Day 45" or its date. */
  protected fromLabel(meal: TPlannedMeal): string {
    return meal.day_number
      ? `From Day ${meal.day_number}`
      : `From ${formatShortDate(meal.plan_date)}`;
  }

  protected stateTag(meal: TPlannedMeal): string {
    return stateLabel(mealState(meal, this.meals(), this.today));
  }

  protected isWaiting(meal: TPlannedMeal): boolean {
    return mealState(meal, this.meals(), this.today).kind === 'not_eaten';
  }

  protected slotName(slot: TSlot): string {
    return slot.own?.label ?? MEAL_TYPE_LABELS[slot.meal_type];
  }

  protected swappedIn(slot: TSlot): boolean {
    return !!slot.meal && slot.meal.id !== slot.own?.id;
  }

  protected waitingMeta(meal: TPlannedMeal): string {
    const day = meal.day_number ? `Day ${meal.day_number} · ` : '';
    return `${MEAL_TYPE_LABELS[meal.meal_type]} · ${day}${formatShortDate(meal.plan_date)}`;
  }

  protected openSwap(slot: TMealType) {
    this.picking.set(this.picking() === slot ? null : slot);
  }

  /** Serves `mealId` in `slot` on this day; null slot sends it back to its own day. */
  protected swap(mealId: string, slot: TMealType | null, date: string | null = this.date()) {
    return this.change(() => this.nutritionService.swapMeal(mealId, slot ? date : null, slot));
  }

  protected follow(source: string) {
    return this.change(() => this.nutritionService.followDay(source, this.date()));
  }

  private async change(action: () => Promise<void>) {
    this.busy.set(true);
    try {
      await action();
      this.picking.set(null);
      this.meals.set(await this.nutritionService.listPlannedMeals());
    } catch (err) {
      const reason = (err as { message?: string })?.message;
      this.toastService.error(reason ? `Couldn't swap: ${reason}` : "Couldn't swap, try again");
    } finally {
      this.busy.set(false);
    }
  }

  protected async toggle(meal: TPlannedMeal, checkbox: HTMLInputElement) {
    const eaten = checkbox.checked;
    const previous = meal.eaten_at;
    this.setMealEaten(meal.id, eaten ? new Date().toISOString() : null);
    try {
      this.setMealEaten(meal.id, await this.nutritionService.setEaten(meal.id, eaten));
      const day = this.day();
      if (day) this.dayChange.emit(day);
    } catch {
      this.setMealEaten(meal.id, previous);
      // A fast failure can land before change detection runs, so the [checked] binding never
      // changes and would leave the box ticked; reset the element itself.
      checkbox.checked = !!previous;
      this.toastService.error("Couldn't save, try again");
    }
  }

  private setMealEaten(mealId: string, eatenAt: string | null) {
    this.meals.update((meals) =>
      meals.map((m) => (m.id === mealId ? { ...m, eaten_at: eatenAt } : m)),
    );
    this.day.update((day) =>
      day
        ? {
            ...day,
            meals: day.meals.map((m) => (m.id === mealId ? { ...m, eaten_at: eatenAt } : m)),
          }
        : day,
    );
  }

  private async load(date: string) {
    this.loading.set(true);
    try {
      const [day, neighbours, meals] = await Promise.all([
        this.nutritionService.getDay(date),
        this.nutritionService.getNeighbours(date),
        this.nutritionService.listPlannedMeals(),
      ]);
      this.day.set(day);
      this.neighbours.set(neighbours);
      this.meals.set(meals);
      this.picking.set(null);
    } catch {
      this.day.set(null);
      this.toastService.error("Couldn't load this plan");
    } finally {
      this.loading.set(false);
    }
  }
}
