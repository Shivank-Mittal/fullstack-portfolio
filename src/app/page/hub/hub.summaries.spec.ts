import { TCalendarEvent } from '../../types/TCalendar';
import { TMealType, TPlannedMeal } from '../../types/TNutrition';
import { ago, calendarSummary, greeting, nutritionSummary, resumeSummary } from './hub.summaries';

const TODAY = '2026-12-09';

function meal(
  meal_type: TMealType,
  calories: number,
  extra: Partial<TPlannedMeal> = {},
): TPlannedMeal {
  return {
    id: `${extra.plan_date ?? TODAY}/${meal_type}`,
    day_id: 'd',
    meal_type,
    label: meal_type === 'breakfast' ? 'Breakfast' : meal_type === 'lunch' ? 'Lunch' : 'Dinner',
    time_window: meal_type === 'lunch' ? '1-2 PM' : null,
    position: ['breakfast', 'lunch', 'dinner'].indexOf(meal_type),
    items: [],
    eaten_at: null,
    calories,
    protein_g: 0,
    carbs_g: 0,
    fat_g: 0,
    fiber_g: 0,
    plan_date: TODAY,
    day_number: 53,
    ...extra,
  };
}

describe('nutritionSummary', () => {
  it('sums eaten and planned calories and names the next meal', () => {
    const meals = [
      meal('breakfast', 520, { eaten_at: '2026-12-09T08:00:00Z' }),
      meal('lunch', 480),
      meal('dinner', 345),
    ];
    expect(nutritionSummary(meals, TODAY)).toEqual({
      dayNumber: 53,
      eatenKcal: 520,
      plannedKcal: 1345,
      nextMeal: 'Lunch · 1-2 PM',
    });
  });

  it('counts a meal swapped in from another day', () => {
    const meals = [
      meal('dinner', 345),
      meal('dinner', 600, {
        plan_date: '2026-12-08',
        day_number: 52,
        served_on: TODAY,
        served_as: 'dinner',
        eaten_at: '2026-12-09T20:00:00Z',
      }),
    ];
    const summary = nutritionSummary(meals, TODAY)!;
    expect(summary.plannedKcal).toBe(600);
    expect(summary.eatenKcal).toBe(600);
    expect(summary.nextMeal).toBeNull();
  });

  it('is null when nothing is planned for today', () => {
    expect(nutritionSummary([meal('lunch', 480, { plan_date: '2026-12-08' })], TODAY)).toBeNull();
  });
});

describe('calendarSummary', () => {
  const event = (title: string, start: string, cancelled = false): TCalendarEvent => ({
    title,
    start,
    end: start,
    description: '',
    location: '',
    source: 'google',
    cancelled,
  });
  const now = new Date(2026, 11, 9, 11, 0);

  it('counts today and names the next timed event', () => {
    // No offset, so these read as local times like the browser's own.
    const local = (h: number) => `${TODAY}T${String(h).padStart(2, '0')}:00:00`;
    const summary = calendarSummary(
      [
        event('Standup', local(10)),
        event('Review', local(15)),
        event('Dentist', local(12), true),
        event('Yesterday', '2026-12-08T15:00:00'),
      ],
      TODAY,
      now,
    );
    expect(summary).toEqual({ count: 2, next: 'Review at 15:00' });
  });

  it('falls back to an all-day event, then to nothing', () => {
    expect(calendarSummary([event('Offsite', TODAY)], TODAY, now)).toEqual({
      count: 1,
      next: 'Offsite (all day)',
    });
    expect(calendarSummary([], TODAY, now)).toEqual({ count: 0, next: null });
  });
});

describe('resumeSummary and ago', () => {
  const now = new Date('2026-12-09T12:00:00Z');

  it('counts resumes and dates the latest', () => {
    expect(
      resumeSummary(
        [{ created_at: '2026-11-01T00:00:00Z' }, { created_at: '2026-12-07T09:00:00Z' }],
        now,
      ),
    ).toEqual({ count: 2, updated: '2 days ago' });
    expect(resumeSummary([], now)).toEqual({ count: 0, updated: null });
  });

  it('says today, yesterday, days and weeks', () => {
    expect(ago('2026-12-09T08:00:00Z', now)).toBe('today');
    expect(ago('2026-12-08T08:00:00Z', now)).toBe('yesterday');
    expect(ago('2026-11-25T08:00:00Z', now)).toBe('2 weeks ago');
  });
});

describe('greeting', () => {
  it('follows the time of day', () => {
    expect(greeting(new Date(2026, 11, 9, 8))).toBe('Good morning');
    expect(greeting(new Date(2026, 11, 9, 14))).toBe('Good afternoon');
    expect(greeting(new Date(2026, 11, 9, 20))).toBe('Good evening');
  });
});
