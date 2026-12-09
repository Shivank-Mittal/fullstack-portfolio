import { TMealType, TPlannedMeal } from '../../../types/TNutrition';
import { formatShortDate } from '../nutrition.utils';

// Meal swaps, worked out from the meals alone. A slot is a (date, meal type). A meal fills its
// own slot unless `served_on`/`served_as` move it to another; a meal served into a slot pushes
// that date's own meal out ("swapped out"). The plan itself never changes. The database
// functions swap_meal and follow_day apply the same rules; applySwap/applyFollow mirror them
// for the sample data.

export const MEAL_TYPE_ORDER: TMealType[] = [
  'early_morning',
  'breakfast',
  'mid_morning',
  'lunch',
  'evening_snack',
  'dinner',
  'bedtime',
];

export const MEAL_TYPE_LABELS: Record<TMealType, string> = {
  early_morning: 'Morning',
  breakfast: 'Breakfast',
  mid_morning: 'Mid-morning',
  lunch: 'Lunch',
  evening_snack: 'Evening snack',
  dinner: 'Dinner',
  bedtime: 'Bedtime',
};

export const servedDate = (m: TPlannedMeal) => m.served_on ?? m.plan_date;

/** The meal filling a slot: one served into it, else the date's own meal unless it moved away. */
export function slotMeal(
  meals: TPlannedMeal[],
  date: string,
  slot: TMealType,
): TPlannedMeal | null {
  return (
    meals.find((m) => m.served_on === date && m.served_as === slot) ??
    meals.find((m) => m.plan_date === date && m.meal_type === slot && !m.served_on) ??
    null
  );
}

export type TSlot = {
  meal_type: TMealType;
  /** What is eaten in this slot; null when its own meal moved away and nothing came in. */
  meal: TPlannedMeal | null;
  /** The date's own planned meal for this slot, if the plan has one. */
  own: TPlannedMeal | null;
};

export function slotsForDate(meals: TPlannedMeal[], date: string): TSlot[] {
  const types = new Set<TMealType>();
  for (const m of meals) {
    if (m.plan_date === date) types.add(m.meal_type);
    if (m.served_on === date && m.served_as) types.add(m.served_as);
  }
  return MEAL_TYPE_ORDER.filter((t) => types.has(t)).map((meal_type) => ({
    meal_type,
    meal: slotMeal(meals, date, meal_type),
    own: meals.find((m) => m.plan_date === date && m.meal_type === meal_type) ?? null,
  }));
}

export type TMealState =
  | { kind: 'eaten'; on: string; elsewhere: boolean }
  | { kind: 'moved'; on: string }
  | { kind: 'swapped_out' }
  | { kind: 'not_eaten' }
  | { kind: 'planned' };

export function mealState(meal: TPlannedMeal, meals: TPlannedMeal[], today: string): TMealState {
  if (meal.eaten_at) return { kind: 'eaten', on: servedDate(meal), elsewhere: !!meal.served_on };
  if (meal.served_on) {
    return meal.served_on >= today ? { kind: 'moved', on: meal.served_on } : { kind: 'not_eaten' };
  }
  if (slotMeal(meals, meal.plan_date, meal.meal_type)?.id !== meal.id)
    return { kind: 'swapped_out' };
  return meal.plan_date < today ? { kind: 'not_eaten' } : { kind: 'planned' };
}

/** The tag text for a meal's state; `withDate` names the date even when eaten on its own day. */
export function stateLabel(state: TMealState, withDate = false): string {
  switch (state.kind) {
    case 'eaten':
      return state.elsewhere || withDate ? `Eaten ${formatShortDate(state.on)}` : 'Eaten';
    case 'moved':
      return `Moved to ${formatShortDate(state.on)}`;
    case 'swapped_out':
      return 'Swapped out';
    case 'not_eaten':
      return 'Not eaten yet';
    case 'planned':
      return 'Planned';
  }
}

const waiting = (state: TMealState) => state.kind === 'not_eaten' || state.kind === 'swapped_out';
const byDateDesc = (a: TPlannedMeal, b: TPlannedMeal) =>
  b.plan_date.localeCompare(a.plan_date) || a.position - b.position;

/** Meals skipped or swapped out and not eaten anywhere, newest first. */
export function notEatenYet(meals: TPlannedMeal[], today: string): TPlannedMeal[] {
  return meals.filter((m) => waiting(mealState(m, meals, today))).sort(byDateDesc);
}

/** The meal's dishes in short, for one-line rows: "Rajma, Multigrain roti". */
export function mealTitle(meal: TPlannedMeal): string {
  const names = meal.items.map((i) => i.dish ?? i.name);
  return [...new Set(names)].join(', ') || meal.label;
}

export type TDayMark = 'missed' | 'coming';

/**
 * The calendar dots for picking a meal to eat on `target`: each other plan day with a meal that
 * can still be used, "missed" before today and "coming" from today on.
 */
export function dayMarks(
  meals: TPlannedMeal[],
  target: string,
  today: string,
): Map<string, TDayMark> {
  const marks = new Map<string, TDayMark>();
  for (const m of meals) {
    if (m.plan_date !== target && canUse(m, target)) {
      marks.set(m.plan_date, m.plan_date < today ? 'missed' : 'coming');
    }
  }
  return marks;
}

/** A meal can go on `target` unless it's eaten or already served there. */
export const canUse = (meal: TPlannedMeal, target: string) =>
  !meal.eaten_at && meal.served_on !== target;

/** A day's meals for the picker, the slot's own meal type first, then in plan order. */
export function dayChoices(meals: TPlannedMeal[], source: string, slot: TMealType): TPlannedMeal[] {
  return meals
    .filter((m) => m.plan_date === source)
    .sort(
      (a, b) =>
        Number(b.meal_type === slot) - Number(a.meal_type === slot) || a.position - b.position,
    );
}

/** Which of `target`'s slots following `source` would replace, and which stay because they're eaten. */
export function followPreview(
  meals: TPlannedMeal[],
  source: string,
  target: string,
): { replace: string[]; keep: string[] } {
  const replace: string[] = [];
  const keep: string[] = [];
  for (const m of meals.filter((m) => m.plan_date === source && !m.eaten_at)) {
    const occupant = slotMeal(meals, target, m.meal_type);
    if (occupant?.eaten_at) keep.push(occupant.label);
    else replace.push(MEAL_TYPE_LABELS[m.meal_type]);
  }
  return { replace, keep };
}

/** swap_meal for the sample data: serves a meal in a slot, or back home when `date` is null. */
export function applySwap(
  meals: TPlannedMeal[],
  mealId: string,
  date: string | null,
  slot: TMealType | null,
): void {
  const meal = meals.find((m) => m.id === mealId);
  if (!meal) throw new Error('Unknown meal');
  if (meal.eaten_at) throw new Error('This meal is already eaten');
  const home = () => {
    meal.served_on = null;
    meal.served_as = null;
  };
  if (!date) return home();
  if (!slot) throw new Error('Pick a meal slot');

  const occupant = slotMeal(meals, date, slot);
  if (occupant && occupant.id !== meal.id) {
    if (occupant.eaten_at) throw new Error('That meal is already eaten');
    if (occupant.served_on) {
      occupant.served_on = null;
      occupant.served_as = null;
    }
  }
  if (date === meal.plan_date && slot === meal.meal_type) return home();
  meal.served_on = date;
  meal.served_as = slot;
}

/** follow_day for the sample data. */
export function applyFollow(meals: TPlannedMeal[], source: string, target: string): void {
  if (source === target) throw new Error('Pick a different day');
  const sourceMeals = meals
    .filter((m) => m.plan_date === source && !m.eaten_at)
    .sort((a, b) => a.position - b.position);
  for (const m of sourceMeals) {
    if (!slotMeal(meals, target, m.meal_type)?.eaten_at)
      applySwap(meals, m.id, target, m.meal_type);
  }
}

export type TDayAdherence = {
  date: string;
  asPlanned: number;
  swapped: number;
  skipped: number;
  /** Eaten in this date's slots, wherever the meal was planned. */
  calories: number;
  protein: number;
};

export function dayAdherence(meals: TPlannedMeal[], date: string, today: string): TDayAdherence {
  const result: TDayAdherence = {
    date,
    asPlanned: 0,
    swapped: 0,
    skipped: 0,
    calories: 0,
    protein: 0,
  };
  for (const slot of slotsForDate(meals, date)) {
    const meal = slot.meal;
    if (meal?.eaten_at) {
      if (meal.id === slot.own?.id) result.asPlanned++;
      else result.swapped++;
      result.calories += meal.calories;
      result.protein += meal.protein_g;
    } else if (date < today) {
      result.skipped++;
    }
  }
  return result;
}

export type TWeekAdherence = {
  days: TDayAdherence[];
  /** Share of eaten-or-skipped slots eaten with their own meal, 0-100; null with nothing to count. */
  stuckToPlan: number | null;
  swapped: number;
  avgCalories: number | null;
  avgProtein: number | null;
};

export function weekAdherence(
  meals: TPlannedMeal[],
  dates: string[],
  today: string,
): TWeekAdherence {
  const days = dates.map((d) => dayAdherence(meals, d, today));
  const sum = (pick: (d: TDayAdherence) => number) => days.reduce((s, d) => s + pick(d), 0);
  const counted = sum((d) => d.asPlanned + d.swapped + d.skipped);
  const eatenDays = days.filter((d) => d.asPlanned + d.swapped > 0);
  const average = (pick: (d: TDayAdherence) => number) =>
    eatenDays.length
      ? Math.round(eatenDays.reduce((s, d) => s + pick(d), 0) / eatenDays.length)
      : null;

  return {
    days,
    stuckToPlan: counted ? Math.round((sum((d) => d.asPlanned) / counted) * 100) : null,
    swapped: sum((d) => d.swapped),
    avgCalories: average((d) => d.calories),
    avgProtein: average((d) => d.protein),
  };
}
