import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../services/auth.service';

type MenuItem = {
  label: string;
  icon:
    | 'overview'
    | 'work-orders'
    | 'assets'
    | 'building'
    | 'brand'
    | 'category'
    | 'maintenance'
    | 'preventive-maintenance'
    | 'reports'
    | 'user';
  path: string;
};

@Component({
  selector: 'app-default-layout',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './default-layout.html',
  styleUrl: './default-layout.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DefaultLayout {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly logoutError = signal('');
  protected readonly isLoggingOut = signal(false);
  protected readonly isSidebarCollapsed = signal(false);
  protected readonly activeMenuItem = signal('ภาพรวม');
  protected readonly menuItems: MenuItem[] = [
    { label: 'ภาพรวม', icon: 'overview', path: 'overview' },
    { label: 'ใบสั่งงาน', icon: 'work-orders', path: 'work-orders' },
    { label: 'การบำรุงรักษาเชิงป้องกัน (PM)', icon: 'preventive-maintenance', path: 'preventive-maintenance' },
    { label: 'การบำรุงรักษาเชิงปฏิบัติ (OM)', icon: 'maintenance', path: 'operative-maintenance' },
    { label: 'รายงาน', icon: 'reports', path: 'reports' },
    { label: 'รายการเครื่องจักร', icon: 'assets', path: 'assets-list' },
    { label: 'รายชื่ออาคาร', icon: 'building', path: 'building-list' },
    { label: 'รายชื่อยี่ห้อ', icon: 'brand', path: 'brand-list' },
    { label: 'รายชื่อผู้ใช้งาน', icon: 'user', path: 'user-list' },
//    { label: 'รายการประเภทอุปกรณ์', icon: 'category', path: 'category-list' },
  ];

  protected toggleSidebar(): void {
    this.isSidebarCollapsed.update((collapsed) => !collapsed);
  }

  protected selectMenuItem(label: string): void {
    this.activeMenuItem.set(label);
  }

  protected logout(): void {
    if (this.isLoggingOut()) return;
    this.isLoggingOut.set(true);
    this.logoutError.set('');
    this.auth.logout().subscribe({
      next: () => {
        this.isLoggingOut.set(false);
        void this.router.navigate(['/login']);
      },
      error: (error: HttpErrorResponse) => {
        this.isLoggingOut.set(false);
        this.logoutError.set(error.error?.error ?? 'ไม่สามารถออกจากระบบได้');
      },
    });
  }
}
