import { Component, computed, inject, input } from '@angular/core';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs/operators';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { TUserNavInfo } from '../../types/TUserNavItems';

/** The phone's bottom tab bar: one tab per section that's built, the current one highlighted. */
@Component({
  selector: 'app-tabbar',
  imports: [RouterLink, FaIconComponent],
  template: `
    <nav class="tabbar" aria-label="Sections">
      @for (item of tabs(); track item.id) {
        <a
          class="tab"
          [class.active]="isActive(item.router)"
          [routerLink]="item.router"
          [attr.aria-current]="isActive(item.router) ? 'page' : null"
          [attr.data-test]="'tab-' + item.id"
        >
          @if (item.icon) {
            <fa-icon [icon]="item.icon" class="tab-icon" />
          }
          <span class="tab-label">{{ item.name }}</span>
        </a>
      }
    </nav>
  `,
  styles: `
    .tabbar {
      display: flex;
      border-top: 1px solid var(--color-border);
      background: var(--color-bg);
      padding: 6px 4px calc(6px + env(safe-area-inset-bottom));
    }

    .tab {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 3px;
      padding: 6px 0;
      border-radius: 10px;
      color: var(--color-text-secondary);
      text-decoration: none;
      font-size: var(--text-caption);
    }

    .tab-icon {
      font-size: 1.15rem;
    }

    .tab.active {
      color: var(--color-primary);
    }

    .tab:focus-visible {
      outline: 2px solid var(--color-primary);
      outline-offset: -2px;
    }
  `,
})
export class TabbarComponent {
  private readonly router = inject(Router);

  navbarInfo = input.required<TUserNavInfo>();

  protected readonly tabs = computed(() =>
    this.navbarInfo()
      .flatMap((section) => section.items)
      .filter((item) => item.enabled),
  );

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map((e) => (e as NavigationEnd).urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  protected isActive(route: string): boolean {
    const path = this.url().split(/[?#]/)[0];
    return path === route || path.startsWith(route + '/');
  }
}
