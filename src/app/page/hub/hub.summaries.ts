import { TCalendarEvent } from '../../types/TCalendar';
import { TPlannedMeal } from '../../types/TNutrition';
import { MEAL_TYPE_LABELS, slotsForDate } from '../../features/nutrition/swaps/meal-swaps';

/** What the Home screen's Nutrition card shows for today. */
export type TNutritionSummary = {
  dayNumber: number | null;
  eatenKcal: number;
  plannedKcal: number;
  /** "Lunch · 1-2 PM", or null once everything planned for today is eaten. */
  nextMeal: string | null;
};

/** Today's plan as served, counting swapped-in meals; null when there is no plan for today. */
export function nutritionSummary(meals: TPlannedMeal[], today: string): TNutritionSummary | null {
  const slots = slotsForDate(meals, today).filter((slot) => slot.meal);
  if (!slots.length) return null;

  const dayNumber = meals.find((m) => m.plan_date === today)?.day_number ?? null;
  const eatenKcal = slots.reduce((sum, s) => sum + (s.meal!.eaten_at ? s.meal!.calories : 0), 0);
  const plannedKcal = slots.reduce((sum, s) => sum + s.meal!.calories, 0);
  const next = slots.find((s) => !s.meal!.eaten_at);
  const nextMeal = next
    ? [next.own?.label ?? MEAL_TYPE_LABELS[next.meal_type], next.meal!.time_window]
        .filter(Boolean)
        .join(' · ')
    : null;

  return {
    dayNumber,
    eatenKcal: Math.round(eatenKcal),
    plannedKcal: Math.round(plannedKcal),
    nextMeal,
  };
}

/** What the Home screen's Calendar card shows for today. */
export type TCalendarSummary = {
  count: number;
  /** "Standup at 10:00", "Offsite (all day)", or null when nothing is left today. */
  next: string | null;
};

const timeOf = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

/** Today's events that aren't cancelled, and the next one still to come. */
export function calendarSummary(
  events: TCalendarEvent[],
  today: string,
  now: Date,
): TCalendarSummary {
  const todays = events
    .filter((e) => !e.cancelled && e.start.startsWith(today))
    .sort((a, b) => a.start.localeCompare(b.start));
  const allDay = todays.find((e) => !e.start.includes('T'));
  const upcoming = todays.find((e) => e.start.includes('T') && new Date(e.start) >= now);
  const next = upcoming
    ? `${upcoming.title} at ${timeOf(upcoming.start)}`
    : allDay
      ? `${allDay.title} (all day)`
      : null;
  return { count: todays.length, next };
}

/** What the Home screen's Resumes card shows. */
export type TResumeSummary = { count: number; updated: string | null };

/** "today", "yesterday", "3 days ago", "2 weeks ago" or a date for anything older. */
export function ago(iso: string, now: Date): string {
  const days = Math.floor((now.getTime() - new Date(iso).getTime()) / 86_400_000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 14) return `${days} days ago`;
  if (days < 60) return `${Math.floor(days / 7)} weeks ago`;
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function resumeSummary(rows: { created_at: string }[], now: Date): TResumeSummary {
  const latest = rows
    .map((r) => r.created_at)
    .filter(Boolean)
    .sort()
    .at(-1);
  return { count: rows.length, updated: latest ? ago(latest, now) : null };
}

/** "Good morning" before noon, "Good afternoon" until 6 PM, then "Good evening". */
export function greeting(now: Date): string {
  const hour = now.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}
