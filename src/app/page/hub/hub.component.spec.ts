import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { HubComponent } from './hub.component';
import { AuthStore } from '../../store/auth/auth.store';
import { NutritionService } from '../../service/nutrition/nutrition.service';
import { CalenderService } from '../../service/calender/calender.service';
import { SuperBaseService } from '../../service/superbase-service/superbase.service';
import { todayIso } from '../../features/nutrition/nutrition.utils';

describe('HubComponent', () => {
  async function render(calendar: () => Promise<unknown>) {
    const today = todayIso();
    await TestBed.configureTestingModule({
      imports: [HubComponent],
      providers: [
        provideRouter([]),
        { provide: AuthStore, useValue: { user: signal({ fullName: 'Shivank Mittal' }) } },
        {
          provide: NutritionService,
          useValue: {
            listPlannedMeals: vi.fn().mockResolvedValue([
              {
                id: 'b',
                meal_type: 'breakfast',
                label: 'Breakfast',
                time_window: null,
                position: 0,
                calories: 500,
                eaten_at: '2026-01-01T08:00:00Z',
                plan_date: today,
                day_number: 53,
              },
              {
                id: 'l',
                meal_type: 'lunch',
                label: 'Lunch',
                time_window: '1-2 PM',
                position: 1,
                calories: 500,
                eaten_at: null,
                plan_date: today,
                day_number: 53,
              },
            ]),
          },
        },
        { provide: CalenderService, useValue: { getCalendarData: vi.fn(calendar) } },
        {
          provide: SuperBaseService,
          useValue: {
            getTableData: vi.fn().mockResolvedValue({
              data: [{ created_at: new Date().toISOString() }],
              error: null,
            }),
          },
        },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(HubComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const text = (el: HTMLElement, test: string) =>
    el.querySelector(`[data-test=${test}]`)!.textContent!.replace(/\s+/g, ' ').trim();

  it('greets by first name and fills every card', async () => {
    const el = await render(() => Promise.resolve({ google: [], apple: [], metadata: {} }));
    expect(el.querySelector('h1')!.textContent).toMatch(
      /^Good (morning|afternoon|evening), Shivank$/,
    );
    expect(text(el, 'card-nutrition')).toContain('Day 53 · 500 of 1000 kcal');
    expect(text(el, 'card-nutrition')).toContain('Next: Lunch · 1-2 PM');
    expect(el.querySelector('[role=progressbar]')!.getAttribute('aria-valuenow')).toBe('50');
    expect(text(el, 'card-calendar')).toContain('Nothing else today');
    expect(text(el, 'card-calendar')).toContain('0 events today');
    expect(text(el, 'card-resumes')).toContain('1 resume · updated today');
    expect(el.querySelector('[data-test=card-nutrition]')!.getAttribute('href')).toBe('/nutrition');
    expect(text(el, 'coming-soon')).toContain('Cover letters');
  });

  it('keeps the other cards when one fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const el = await render(() => Promise.reject(new Error('offline')));
    expect(text(el, 'card-calendar')).toContain("Couldn't load your calendar");
    expect(text(el, 'card-nutrition')).toContain('500 of 1000 kcal');
  });
});
