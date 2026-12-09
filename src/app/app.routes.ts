import { Routes } from '@angular/router';
import { authLoginGuard, nutritionGuard, ownerGuard } from './guard/auth.guard';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./page/home/home.component').then((m) => m.HomeComponent),
  },
  {
    path: 'contact',
    loadComponent: () => import('./page/contact/contact.component').then((m) => m.ContactComponent),
  },
  {
    path: 'auth',
    loadComponent: () => import('./components/auth/auth.component').then((m) => m.AuthComponent),
    canActivate: [authLoginGuard],
  },
  {
    path: '',
    loadComponent: () =>
      import('./page/information/information.component').then((m) => m.InformationComponent),
    // Guards sit on each child: resumes and calendar are owner-only; nutrition is for the owner
    // and the viewers on the list (open in dev builds).
    children: [
      {
        path: 'home',
        canActivate: [ownerGuard],
        loadComponent: () => import('./page/hub/hub.component').then((m) => m.HubComponent),
      },
      {
        path: 'resume',
        canActivate: [ownerGuard],
        loadComponent: () =>
          import('./page/resume-collection/resume-collection.component').then(
            (m) => m.ResumeCollectionComponent,
          ),
      },
      {
        path: 'calendar',
        canActivate: [ownerGuard],
        loadComponent: () =>
          import('./features/calender/calender.component').then((m) => m.CalenderComponent),
      },
      {
        path: 'nutrition',
        canActivate: [nutritionGuard],
        loadComponent: () =>
          import('./features/nutrition/nutrition.component').then((m) => m.NutritionComponent),
      },
      {
        // Older links (e.g. the calendar card) open the Plans tab with that day selected.
        path: 'nutrition/:date',
        redirectTo: ({ params }) => `/nutrition?day=${params['date']}`,
      },
      // { path: 'application', loadComponent: ()=> import('./features/applications/applications.component').then((m) => m.ApplicationsComponent)},
    ],
  },
];
