import { Routes } from '@angular/router';
import { authGuard } from './services/auth.guard';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'login' },
  {
    path: 'login',
    loadComponent: () => import('./components/login/login').then((m) => m.Login),
  },
  {
    path: '',
    canActivateChild: [authGuard],
    children: [
      {
        path: 'equipment',
        loadComponent: () => import('./components/equipment/equipment').then((m) => m.Equipment),
      },
      {
        path: 'workorder-phone-frm',
        loadComponent: () =>
          import('./components/workorder-phone-form/workorder-phone-form').then(
            (m) => m.WorkorderPhoneForm,
          ),
      },
      {
        path: 'pm-phone-frm',
        loadComponent: () =>
          import('./components/pm-phone-form/pm-phone-form').then((m) => m.PmPhoneForm),
      },
      {
        path: 'om-phone-frm',
        loadComponent: () =>
          import('./components/om-phone-form/om-phone-form').then((m) => m.OmPhoneForm),
      },
      {
        path: 'equipment/:equipmentCode',
        loadComponent: () => import('./components/equipment/equipment').then((m) => m.Equipment),
      },
      {
        path: 'admin/om-history/:id',
        data: { historyType: 'OM' },
        loadComponent: () =>
          import('./components/assets/maintenance-history-detail/maintenance-history-detail').then(
            (m) => m.MaintenanceHistoryDetail,
          ),
      },
      {
        path: 'admin/pm-history/:id',
        data: { historyType: 'PM' },
        loadComponent: () =>
          import('./components/assets/maintenance-history-detail/maintenance-history-detail').then(
            (m) => m.MaintenanceHistoryDetail,
          ),
      },
      {
        path: 'admin/work-order-history/:id',
        data: { historyType: 'Work Order' },
        loadComponent: () =>
          import('./components/assets/maintenance-history-detail/maintenance-history-detail').then(
            (m) => m.MaintenanceHistoryDetail,
          ),
      },
      {
        path: 'admin',
        loadComponent: () =>
          import('./components/default-layout/default-layout').then((m) => m.DefaultLayout),
        children: [
          { path: '', pathMatch: 'full', redirectTo: 'overview' },
          {
            path: 'overview',
            loadComponent: () => import('./components/overview/overview').then((m) => m.Overview),
          },
          {
            path: 'work-orders',
            loadComponent: () =>
              import('./components/work-orders/work-orders').then((m) => m.WorkOrders),
          },
          {
            path: 'work-order-form',
            data: { formPage: true },
            runGuardsAndResolvers: 'paramsOrQueryParamsChange',
            canDeactivate: [(component: import('./components/work-orders/work-orders').WorkOrders) =>
              component.canDeactivate()],
            loadComponent: () =>
              import('./components/work-orders/work-orders').then((m) => m.WorkOrders),
          },
          {
            path: 'assets-list',
            loadComponent: () => import('./components/assets/assets').then((m) => m.Assets),
          },
          {
            path: 'user-list',
            loadComponent: () => import('./components/user/user').then((m) => m.User),
          },
          {
            path: 'user-form',
            loadComponent: () =>
              import('./components/user/user-form/user-form').then((m) => m.UserForm),
          },
          {
            path: 'asset-form',
            loadComponent: () =>
              import('./components/assets/asset-form/asset-form').then((m) => m.AssetForm),
          },
          {
            path: 'building-list',
            loadComponent: () =>
              import('./components/building-information/building-information').then(
                (m) => m.BuildingInformation,
              ),
          },
          {
            path: 'building-form',
            loadComponent: () =>
              import('./components/building-information/building-form/building-form').then(
                (m) => m.BuildingForm,
              ),
          },
          {
            path: 'brand-list',
            loadComponent: () =>
              import('./components/brand-information/brand-information').then(
                (m) => m.BrandInformation,
              ),
          },
          {
            path: 'brand-form',
            loadComponent: () =>
              import('./components/brand-information/brand-form/brand-form').then(
                (m) => m.BrandForm,
              ),
          },
          {
            path: 'category-list',
            loadComponent: () =>
              import('./components/equipment-categories/equipment-categories').then(
                (m) => m.EquipmentCategories,
              ),
          },
          {
            path: 'category-form',
            loadComponent: () =>
              import('./components/equipment-categories/category-form/category-form').then(
                (m) => m.CategoryForm,
              ),
          },
          {
            path: 'operative-maintenance',
            loadComponent: () =>
              import('./components/operative-maintenance/operative-maintenance').then(
                (m) => m.OperativeMaintenance,
              ),
          },
          {
            path: 'om-form',
            data: { formPage: true },
            runGuardsAndResolvers: 'paramsOrQueryParamsChange',
            canDeactivate: [(component: import('./components/operative-maintenance/operative-maintenance').OperativeMaintenance) =>
              component.canDeactivate()],
            loadComponent: () =>
              import('./components/operative-maintenance/operative-maintenance').then(
                (m) => m.OperativeMaintenance,
              ),
          },
          {
            path: 'preventive-maintenance',
            loadComponent: () =>
              import('./components/preventive-maintenance/preventive-maintenance').then(
                (m) => m.PreventiveMaintenance,
              ),
          },
          {
            path: 'pm-form',
            data: { formPage: true },
            runGuardsAndResolvers: 'paramsOrQueryParamsChange',
            canDeactivate: [(component: import('./components/preventive-maintenance/preventive-maintenance').PreventiveMaintenance) =>
              component.canDeactivate()],
            loadComponent: () =>
              import('./components/preventive-maintenance/preventive-maintenance').then(
                (m) => m.PreventiveMaintenance,
              ),
          },
          {
            path: 'reports',
            loadComponent: () => import('./components/reports/reports').then((m) => m.Reports),
          },
        ],
      },
    ],
  },
  { path: '**', redirectTo: 'login' },
];
