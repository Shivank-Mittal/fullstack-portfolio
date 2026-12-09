import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { TabbarComponent } from './tabbar.component';
import {
  ACTIVITY_SECTIONS,
  DOCUMENT_SECTIONS,
  HEALTH_SECTIONS,
  HOME_SECTIONS,
  SCHEDULE_SECTIONS,
} from '../../page/information/information.sections';

@Component({ template: '' })
class BlankComponent {}

describe('TabbarComponent', () => {
  it('shows only the built sections and highlights the current one', async () => {
    await TestBed.configureTestingModule({
      imports: [TabbarComponent],
      providers: [provideRouter([{ path: '**', component: BlankComponent }])],
    }).compileComponents();
    await TestBed.inject(Router).navigateByUrl('/nutrition?day=2026-12-09');

    const fixture = TestBed.createComponent(TabbarComponent);
    fixture.componentRef.setInput('navbarInfo', [
      HOME_SECTIONS,
      DOCUMENT_SECTIONS,
      SCHEDULE_SECTIONS,
      HEALTH_SECTIONS,
      ACTIVITY_SECTIONS,
    ]);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    const labels = [...el.querySelectorAll('.tab-label')].map((t) => t.textContent);
    expect(labels).toEqual(['Home', 'Resumes', 'Calendar', 'Nutrition']);
    const active = el.querySelector('[aria-current=page]')!;
    expect(active.getAttribute('data-test')).toBe('tab-nutrition');
    expect(active.getAttribute('href')).toBe('/nutrition');
  });
});
