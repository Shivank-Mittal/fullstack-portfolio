import { TMealType, TPlannedMeal } from '../../../types/TNutrition';
import {
  applyFollow,
  applySwap,
  dayChoices,
  dayMarks,
  followPreview,
  mealState,
  mealTitle,
  notEatenYet,
  slotMeal,
  slotsForDate,
  stateLabel,
  weekAdherence,
} from './meal-swaps';

const TYPES: TMealType[] = ['breakfast', 'lunch', 'dinner'];
const DISHES: Record<string, string[]> = {
  '2026-12-02': ['Poha', 'Chole', 'Mushroom sabzi'],
  '2026-12-03': ['Oats cheela', 'Rajma', 'Veg oats daliya'],
  '2026-12-05': ['Uttapam', 'Dal', 'Tofu curry'],
};
const TODAY = '2026-12-04';

// Three plan days with breakfast, lunch and dinner each; ids like "12-03/lunch".
function plan(): TPlannedMeal[] {
  return Object.entries(DISHES).flatMap(([date, dishes], d) =>
    TYPES.map((type, i) => ({
      id: `${date.slice(5)}/${type}`,
      day_id: date,
      plan_date: date,
      day_number: 60 + d,
      meal_type: type,
      label: type[0].toUpperCase() + type.slice(1),
      time_window: null,
      position: i,
      calories: 100 * (i + 1),
      protein_g: 10,
      carbs_g: 0,
      fat_g: 0,
      fiber_g: 0,
      items: [
        {
          name: dishes[i].toLowerCase(),
          quantity: '1',
          calories: 100,
          protein_g: 10,
          carbs_g: 0,
          fat_g: 0,
          fiber_g: 0,
          dish: dishes[i],
        },
      ],
      eaten_at: null,
      served_on: null,
      served_as: null,
    })),
  );
}
const byId = (meals: TPlannedMeal[], id: string) => meals.find((m) => m.id === id)!;
const eat = (meals: TPlannedMeal[], id: string) =>
  (byId(meals, id).eaten_at = '2026-12-03T20:00:00Z');

describe('meal swaps', () => {
  it('serves a meal from another day in a slot and swaps the own meal out', () => {
    const meals = plan();
    applySwap(meals, '12-02/dinner', '2026-12-03', 'dinner');

    expect(slotMeal(meals, '2026-12-03', 'dinner')?.id).toBe('12-02/dinner');
    const dinner = slotsForDate(meals, '2026-12-03')[2];
    expect(dinner.own?.id).toBe('12-03/dinner');
    expect(mealState(byId(meals, '12-03/dinner'), meals, TODAY)).toEqual({ kind: 'swapped_out' });
    // The source day's dinner slot is now empty.
    expect(slotMeal(meals, '2026-12-02', 'dinner')).toBeNull();
  });

  it('names where a meal went', () => {
    const meals = plan();
    applySwap(meals, '12-05/lunch', '2026-12-04', 'lunch');
    expect(stateLabel(mealState(byId(meals, '12-05/lunch'), meals, TODAY))).toBe(
      'Moved to Fri 4 Dec',
    );
    eat(meals, '12-05/lunch');
    expect(stateLabel(mealState(byId(meals, '12-05/lunch'), meals, TODAY))).toBe('Eaten Fri 4 Dec');
    eat(meals, '12-02/lunch');
    expect(stateLabel(mealState(byId(meals, '12-02/lunch'), meals, TODAY))).toBe('Eaten');
    expect(stateLabel(mealState(byId(meals, '12-02/lunch'), meals, TODAY), true)).toBe(
      'Eaten Wed 2 Dec',
    );
    expect(stateLabel(mealState(byId(meals, '12-05/dinner'), meals, TODAY))).toBe('Planned');
  });

  it('serving into a slot sends the meal served there before back to its own day', () => {
    const meals = plan();
    applySwap(meals, '12-02/dinner', '2026-12-03', 'dinner');
    applySwap(meals, '12-05/dinner', '2026-12-03', 'dinner');
    expect(slotMeal(meals, '2026-12-03', 'dinner')?.id).toBe('12-05/dinner');
    expect(slotMeal(meals, '2026-12-02', 'dinner')?.id).toBe('12-02/dinner');
  });

  it('undo and bring-back both clear the swap', () => {
    const meals = plan();
    applySwap(meals, '12-02/dinner', '2026-12-03', 'dinner');
    applySwap(meals, '12-02/dinner', null, null);
    expect(slotMeal(meals, '2026-12-03', 'dinner')?.id).toBe('12-03/dinner');

    applySwap(meals, '12-02/dinner', '2026-12-03', 'dinner');
    applySwap(meals, '12-03/dinner', '2026-12-03', 'dinner');
    expect(slotMeal(meals, '2026-12-03', 'dinner')?.id).toBe('12-03/dinner');
    expect(byId(meals, '12-02/dinner').served_on).toBeNull();
  });

  it('refuses eaten meals on either side', () => {
    const meals = plan();
    eat(meals, '12-02/dinner');
    expect(() => applySwap(meals, '12-02/dinner', '2026-12-03', 'dinner')).toThrow('already eaten');
    eat(meals, '12-03/lunch');
    expect(() => applySwap(meals, '12-05/lunch', '2026-12-03', 'lunch')).toThrow('already eaten');
  });

  it('a meal can fill another meal type', () => {
    const meals = plan();
    applySwap(meals, '12-05/lunch', '2026-12-03', 'dinner');
    expect(slotMeal(meals, '2026-12-03', 'dinner')?.id).toBe('12-05/lunch');
    expect(slotMeal(meals, '2026-12-05', 'lunch')).toBeNull();
  });

  it('follows a whole day, keeping slots already eaten', () => {
    const meals = plan();
    eat(meals, '12-03/breakfast');
    expect(followPreview(meals, '2026-12-05', '2026-12-03')).toEqual({
      replace: ['Lunch', 'Dinner'],
      keep: ['Breakfast'],
    });
    applyFollow(meals, '2026-12-05', '2026-12-03');
    expect(slotsForDate(meals, '2026-12-03').map((s) => s.meal?.id)).toEqual([
      '12-03/breakfast',
      '12-05/lunch',
      '12-05/dinner',
    ]);
    expect(() => applyFollow(meals, '2026-12-03', '2026-12-03')).toThrow('different day');
  });

  it('lists meals not eaten yet: skipped past meals and swapped-out ones', () => {
    const meals = plan();
    eat(meals, '12-02/breakfast');
    applySwap(meals, '12-02/lunch', '2026-12-05', 'lunch');
    applySwap(meals, '12-05/dinner', '2026-12-04', 'dinner');
    const ids = notEatenYet(meals, TODAY).map((m) => m.id);
    // 12-05/lunch is swapped out by 12-02/lunch; the 3 Dec meals were skipped; 12-02/dinner too.
    expect(ids).toEqual([
      '12-05/lunch',
      '12-03/breakfast',
      '12-03/lunch',
      '12-03/dinner',
      '12-02/dinner',
    ]);
  });

  it('dots the calendar: earlier days with meals left are missed, today on is coming', () => {
    const meals = plan();
    TYPES.forEach((t) => eat(meals, `12-02/${t}`));
    eat(meals, '12-03/breakfast');
    const marks = dayMarks(meals, TODAY, TODAY);
    // 2 Dec is fully eaten, so it gets no dot.
    expect([...marks.entries()].sort()).toEqual([
      ['2026-12-03', 'missed'],
      ['2026-12-05', 'coming'],
    ]);
    // The day being changed never gets a dot.
    expect(dayMarks(meals, '2026-12-05', TODAY).has('2026-12-05')).toBe(false);
  });

  it('a day whose last free meal is already served on the target gets no dot', () => {
    const meals = plan();
    eat(meals, '12-05/breakfast');
    eat(meals, '12-05/lunch');
    applySwap(meals, '12-05/dinner', TODAY, 'dinner');
    expect(dayMarks(meals, TODAY, TODAY).has('2026-12-05')).toBe(false);
  });

  it("lists a day's meals with the slot's meal type first", () => {
    const meals = plan();
    expect(dayChoices(meals, '2026-12-03', 'dinner').map((m) => m.meal_type)).toEqual([
      'dinner',
      'breakfast',
      'lunch',
    ]);
    expect(mealTitle(dayChoices(meals, '2026-12-03', 'lunch')[0])).toBe('Rajma');
  });

  it('counts the week by what was eaten where', () => {
    const meals = plan();
    eat(meals, '12-02/breakfast');
    applySwap(meals, '12-05/dinner', '2026-12-02', 'dinner');
    eat(meals, '12-05/dinner');
    const week = weekAdherence(meals, ['2026-12-02', '2026-12-03', '2026-12-05'], TODAY);

    expect(week.days[0]).toMatchObject({ asPlanned: 1, swapped: 1, skipped: 1, calories: 400 });
    expect(week.days[1]).toMatchObject({ asPlanned: 0, swapped: 0, skipped: 3 });
    // 5 Dec is still to come, so nothing there counts.
    expect(week.days[2]).toMatchObject({ asPlanned: 0, swapped: 0, skipped: 0 });
    expect(week.stuckToPlan).toBe(17);
    expect(week.swapped).toBe(1);
    expect(week.avgCalories).toBe(400);
  });
});
