import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NutritionDayComponent } from './nutrition-day.component';
import { formatShortDate, shiftDate, todayIso } from '../nutrition.utils';
import { NutritionService } from '../../../service/nutrition/nutrition.service';
import { ToastService } from '../../../service/toast-service/toast.service';
import { TMealType, TNutritionDay, TNutritionMeal, TPlannedMeal } from '../../../types/TNutrition';

const meal = (
  id: string,
  position: number,
  label: string,
  calories: number,
  eaten: boolean,
  meal_type: TMealType,
) =>
  ({
    id,
    position,
    label,
    calories,
    meal_type,
    time_window: null,
    protein_g: 10,
    carbs_g: 10,
    fat_g: 5,
    fiber_g: 2,
    items: [
      {
        name: `${label} food`,
        quantity: '1 bowl',
        calories,
        protein_g: 10,
        carbs_g: 10,
        fat_g: 5,
        fiber_g: 2,
      },
    ],
    eaten_at: eaten ? '2026-10-30T08:00:00Z' : null,
  }) as TNutritionMeal;

const DAY: TNutritionDay = {
  id: 'd53',
  plan_date: '2026-10-30',
  day_number: 53,
  calories: 1460,
  protein_g: 72,
  carbs_g: 170,
  fat_g: 50,
  fiber_g: 30,
  stated_calories: 1450,
  stated_protein_g: 74,
  guidelines: ['Walk 10,000 steps.'],
  meals: [
    meal('m1', 0, 'Morning', 5, true, 'early_morning'),
    meal('m2', 1, 'Breakfast', 520, true, 'breakfast'),
    meal('m3', 2, 'Lunch', 480, false, 'lunch'),
    meal('m4', 3, 'Evening snack', 110, false, 'evening_snack'),
    meal('m5', 4, 'Dinner', 345, false, 'dinner'),
  ],
};

const planned = (day: TNutritionDay): TPlannedMeal[] =>
  day.meals.map((m) => ({ ...m, plan_date: day.plan_date, day_number: day.day_number }));

// Day 45's dinner, from an earlier plan, to swap in.
const DAY45_DINNER: TPlannedMeal = {
  ...meal('d45', 4, 'Dinner', 300, false, 'dinner'),
  items: [
    {
      name: 'mushroom sabzi',
      quantity: '1 bowl',
      calories: 300,
      protein_g: 10,
      carbs_g: 10,
      fat_g: 5,
      fiber_g: 2,
      dish: 'Mushroom sabzi',
    },
  ],
  plan_date: '2026-10-22',
  day_number: 45,
};

describe('NutritionDayComponent', () => {
  let fixture: ComponentFixture<NutritionDayComponent>;
  let service: {
    getDay: ReturnType<typeof vi.fn>;
    getNeighbours: ReturnType<typeof vi.fn>;
    setEaten: ReturnType<typeof vi.fn>;
    canEdit: ReturnType<typeof vi.fn>;
    listPlannedMeals: ReturnType<typeof vi.fn>;
    swapMeal: ReturnType<typeof vi.fn>;
    followDay: ReturnType<typeof vi.fn>;
  };
  let toast: { error: ReturnType<typeof vi.fn> };

  const el = () => fixture.nativeElement as HTMLElement;
  const text = () => el().textContent?.replace(/\s+/g, ' ') ?? '';
  const checkbox = (i: number) =>
    el().querySelectorAll<HTMLInputElement>('input[type=checkbox]')[i];
  const link = (name: string) => el().querySelector(`[data-test=${name}]`);
  const settle = async () => {
    await fixture.whenStable();
    fixture.detectChanges();
  };

  async function create() {
    await TestBed.configureTestingModule({
      imports: [NutritionDayComponent],
      providers: [
        provideRouter([]),
        { provide: NutritionService, useValue: service },
        { provide: ToastService, useValue: toast },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(NutritionDayComponent);
    fixture.componentRef.setInput('date', '2026-10-30');
    fixture.detectChanges();
    await settle();
  }

  beforeEach(() => {
    service = {
      getDay: vi.fn().mockResolvedValue(structuredClone(DAY)),
      getNeighbours: vi.fn().mockResolvedValue({ prev: '2026-10-29', next: null }),
      setEaten: vi.fn().mockResolvedValue('2026-10-30T13:00:00Z'),
      canEdit: vi.fn().mockReturnValue(true),
      listPlannedMeals: vi.fn().mockResolvedValue([...planned(DAY), DAY45_DINNER]),
      swapMeal: vi.fn().mockResolvedValue(undefined),
      followDay: vi.fn().mockResolvedValue(undefined),
    };
    toast = { error: vi.fn() };
  });

  it('shows the headline, totals and eaten progress', async () => {
    await create();
    expect(service.getDay).toHaveBeenCalledWith('2026-10-30');
    expect(text()).toContain('Day 53 · Friday plan');
    expect(text()).toContain('1460 kcal');
    expect(text()).toContain('Plan says 1450 kcal · 74 g protein');
    expect(text()).toContain('Eaten 525 of 1460 kcal');
    expect(text()).toContain('Walk 10,000 steps.');
  });

  it('ticking a meal saves it and updates progress', async () => {
    await create();
    checkbox(2).click();
    await settle();
    expect(service.setEaten).toHaveBeenCalledWith('m3', true);
    expect(text()).toContain('Eaten 1005 of 1460 kcal');
  });

  it('shows every item with its quantity without opening anything', async () => {
    await create();
    expect(el().querySelector('details')).toBeNull();
    expect(text()).toContain('Lunch food · 1 bowl');
    expect(text()).toContain('Dinner food · 1 bowl');
  });

  it('reports the updated day after a tick is saved', async () => {
    await create();
    const seen: TNutritionDay[] = [];
    fixture.componentInstance.dayChange.subscribe((d) => seen.push(d));
    checkbox(2).click();
    await settle();
    expect(seen.at(-1)?.meals[2].eaten_at).toBe('2026-10-30T13:00:00Z');
  });

  it('loads the new day when the date changes', async () => {
    await create();
    fixture.componentRef.setInput('date', '2026-10-29');
    await settle();
    expect(service.getDay).toHaveBeenLastCalledWith('2026-10-29');
  });

  it('is read-only for a viewer', async () => {
    service.canEdit.mockReturnValue(false);
    await create();
    expect(checkbox(0).disabled).toBe(true);
    expect(checkbox(2).disabled).toBe(true);
    expect(text()).toContain('View only');
    expect(link('open-swap')).toBeNull();
  });

  it('swaps a meal: pick a day in the calendar, then one of its meals', async () => {
    await create();
    const swapButtons = el().querySelectorAll<HTMLButtonElement>('[data-test=open-swap]');
    // Morning and breakfast are eaten, so only lunch, snack and dinner can be swapped.
    expect(swapButtons.length).toBe(3);
    expect(swapButtons[2].getAttribute('aria-label')).toBe('Swap Dinner');
    swapButtons[2].click();
    fixture.detectChanges();
    expect(text()).toContain('Swap dinner from…');
    // The icon sits in the meal's tick label; tapping it must not tick the meal.
    expect(checkbox(4).checked).toBe(false);
    expect(service.setEaten).not.toHaveBeenCalled();
    expect(text()).toContain('October 2026');

    const day = (date: string) =>
      el().querySelector<HTMLButtonElement>(`[data-test=cal-day][data-date="${date}"]`)!;
    // Day 45 has a meal left; the day being changed and days without a plan can't be picked.
    expect(day('2026-10-22').disabled).toBe(false);
    expect(day('2026-10-22').querySelector('.cal-dot-missed')).not.toBeNull();
    expect(day('2026-10-30').disabled).toBe(true);
    expect(day('2026-10-21').disabled).toBe(true);

    day('2026-10-22').click();
    fixture.detectChanges();
    expect(text()).toContain('Day 45 · Thu 22 Oct');
    const choice = el().querySelector('[data-test=choice]')!;
    expect(choice.textContent).toContain('Dinner');
    expect(choice.textContent).toContain('Mushroom sabzi');

    service.listPlannedMeals.mockResolvedValue([
      ...planned(DAY),
      { ...DAY45_DINNER, served_on: '2026-10-30', served_as: 'dinner' },
    ]);
    (link('use') as HTMLButtonElement).click();
    await settle();
    expect(service.swapMeal).toHaveBeenCalledWith('d45', '2026-10-30', 'dinner');
    expect(link('from')?.textContent).toContain('From Day 45');
    expect(text()).toContain('instead of Dinner food');
    expect(text()).toContain('mushroom sabzi · 1 bowl');
    expect(text()).not.toContain('Swap dinner from…');
  });

  it("the calendar's back link returns to the month and its arrows change month", async () => {
    await create();
    el().querySelectorAll<HTMLButtonElement>('[data-test=open-swap]')[2].click();
    fixture.detectChanges();
    el().querySelector<HTMLButtonElement>('[aria-label="Next month"]')!.click();
    fixture.detectChanges();
    expect(text()).toContain('November 2026');
    el().querySelector<HTMLButtonElement>('[aria-label="Previous month"]')!.click();
    fixture.detectChanges();
    el().querySelector<HTMLButtonElement>('[data-date="2026-10-22"]')!.click();
    fixture.detectChanges();
    (link('back') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(text()).toContain('October 2026');
  });

  it('undoes a swapped-in meal and shows a moved-away meal with Bring back', async () => {
    const soon = shiftDate(todayIso(), 3);
    const dinnerMoved = { ...planned(DAY)[4], served_on: soon, served_as: 'dinner' as const };
    service.listPlannedMeals.mockResolvedValue([
      ...planned(DAY).slice(0, 4),
      dinnerMoved,
      { ...DAY45_DINNER, served_on: '2026-10-30', served_as: 'lunch' },
    ]);
    await create();
    expect(link('away')?.textContent).toContain(`Moved to ${formatShortDate(soon)}`);
    // Day 45's dinner fills today's lunch slot.
    expect(link('from')?.textContent).toContain('From Day 45');

    const undo = Array.from(el().querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Undo',
    )!;
    undo.click();
    await settle();
    expect(service.swapMeal).toHaveBeenCalledWith('d45', null, null);

    const back = Array.from(el().querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Bring back',
    )!;
    back.click();
    await settle();
    expect(service.swapMeal).toHaveBeenLastCalledWith('m5', '2026-10-30', 'dinner');
  });

  it('follows a whole day from the calendar, counting the meals it replaces', async () => {
    await create();
    el().querySelectorAll<HTMLButtonElement>('[data-test=open-swap]')[0].click();
    fixture.detectChanges();
    el().querySelector<HTMLButtonElement>('[data-date="2026-10-22"]')!.click();
    fixture.detectChanges();
    expect(link('follow')?.textContent).toContain('Follow whole day instead (1 meal)');
    (link('follow') as HTMLButtonElement).click();
    await settle();
    expect(service.followDay).toHaveBeenCalledWith('2026-10-22', '2026-10-30');
  });

  it('toasts the reason when a swap is refused', async () => {
    service.swapMeal.mockRejectedValue(new Error('That meal is already eaten'));
    service.listPlannedMeals.mockResolvedValue([
      ...planned(DAY),
      { ...DAY45_DINNER, served_on: '2026-10-30', served_as: 'dinner' },
    ]);
    await create();
    const undo = Array.from(el().querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Undo',
    )!;
    undo.click();
    await settle();
    expect(toast.error).toHaveBeenCalledWith("Couldn't swap: That meal is already eaten");
  });

  it('rolls back and toasts when saving fails', async () => {
    service.setEaten.mockRejectedValue(new Error('offline'));
    await create();
    checkbox(2).click();
    await settle();
    expect(checkbox(2).checked).toBe(false);
    expect(text()).toContain('Eaten 525 of 1460 kcal');
    expect(toast.error).toHaveBeenCalledWith("Couldn't save, try again");
  });

  it('shows an empty state for a date with no plan but keeps the arrows', async () => {
    service.getDay.mockResolvedValue(null);
    service.getNeighbours.mockResolvedValue({ prev: '2026-10-29', next: null });
    await create();
    expect(text()).toContain('No plan saved for this day');
    expect(link('prev')?.getAttribute('href')).toBe('/nutrition?day=2026-10-29');
    expect(link('next')).toBeNull();
  });
});
