import { Component, computed, inject } from '@angular/core';
import { AuthStore } from '../../store/auth/auth.store';
import { SidebarComponent } from '../../core/sidebar/sidebar.component';
import { TabbarComponent } from '../../core/tabbar/tabbar.component';
import { ResponsiveService } from '../../service/responsive-service/responsive.service';
import { CommonModule } from '@angular/common';
import { RouterOutlet } from '@angular/router';
import { TUserNavInfo } from '../../types/TUserNavItems';
import {
  ACTIVITY_SECTIONS,
  DOCUMENT_SECTIONS,
  HOME_SECTIONS,
  HEALTH_SECTIONS,
  JOB_SECTIONS,
  SCHEDULE_SECTIONS,
} from './information.sections';

@Component({
  selector: 'app-information',
  imports: [SidebarComponent, TabbarComponent, CommonModule, RouterOutlet],
  templateUrl: './information.component.html',
  styleUrl: './information.component.css',
})
export class InformationComponent {
  private readonly responsiveService = inject(ResponsiveService);
  deviceType$ = this.responsiveService.deviceType$;

  private readonly authStore = inject(AuthStore);

  // The owner sees every section; a nutrition viewer only sees the nutrition plans.
  protected readonly userNavbarInfo = computed<TUserNavInfo>(() =>
    this.authStore.isOwner()
      ? [
          HOME_SECTIONS,
          DOCUMENT_SECTIONS,
          SCHEDULE_SECTIONS,
          HEALTH_SECTIONS,
          // JOB_SECTIONS,
          ACTIVITY_SECTIONS,
        ]
      : [HEALTH_SECTIONS],
  );

  // A viewer only has Nutrition, so there is nothing to switch between.
  protected readonly showTabs = computed(
    () =>
      this.userNavbarInfo()
        .flatMap((s) => s.items)
        .filter((i) => i.enabled).length > 1,
  );
}
