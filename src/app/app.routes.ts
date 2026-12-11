import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { AuthService } from './core/auth.service';

const signedIn: CanActivateFn = async () => {
  const auth = inject(AuthService);
  await auth.init();
  return auth.signedIn || inject(Router).parseUrl('/login');
};

const signedOut: CanActivateFn = async () => {
  const auth = inject(AuthService);
  await auth.init();
  return !auth.signedIn || inject(Router).parseUrl('/sheets');
};

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'sheets' },
  { path: 'login', canActivate: [signedOut], loadComponent: () => import('./pages/login.page').then((m) => m.LoginPage) },
  { path: 'sheets', canActivate: [signedIn], loadComponent: () => import('./pages/sheets.page').then((m) => m.SheetsPage) },
  { path: 'sheet/:id', canActivate: [signedIn], loadComponent: () => import('./pages/sheet.page').then((m) => m.SheetPage) },
  { path: 'sheet/:id/new', canActivate: [signedIn], loadComponent: () => import('./pages/row-form.page').then((m) => m.RowFormPage) },
  { path: 'sheet/:id/edit/:row', canActivate: [signedIn], loadComponent: () => import('./pages/row-form.page').then((m) => m.RowFormPage) },
  { path: 'sheet/:id/row/:row', canActivate: [signedIn], loadComponent: () => import('./pages/row.page').then((m) => m.RowPage) },
  { path: '**', redirectTo: 'sheets' },
];
