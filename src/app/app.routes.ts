import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: 'account', loadComponent: () => import('./features/account').then((m) => m.Account) },
  { path: '', loadComponent: () => import('./features/dashboard').then((m) => m.Dashboard) },
  {
    path: 'measurements',
    loadComponent: () => import('./features/measurements').then((m) => m.Measurements),
  },
  {
    path: 'workouts',
    loadComponent: () => import('./features/workouts').then((m) => m.Workouts),
  },
  {
    path: 'notes',
    loadComponent: () => import('./features/notes').then((m) => m.Notes),
  },
  { path: '**', redirectTo: '' },
];
