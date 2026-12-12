import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { HttpErrorResponse } from '@angular/common/http';

type LoginForm = {
  username: FormControl<string>;
  password: FormControl<string>;
};

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule],
  templateUrl: './login.html',
  styleUrl: './login.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Login {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly auth = inject(AuthService);
  protected readonly isPasswordVisible = signal(false);
  protected readonly isLoading = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly loginForm = new FormGroup<LoginForm>({
    username: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    password: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  });

  protected togglePasswordVisibility(): void {
    this.isPasswordVisible.update((visible) => !visible);
  }

  protected submit(): void {
    if (this.loginForm.invalid || this.isLoading()) {
      this.loginForm.markAllAsTouched();
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set('');
    const { username, password } = this.loginForm.getRawValue();
    this.auth.login(username.trim(), password).subscribe({
      next: () => {
        this.isLoading.set(false);
        const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
        const mobilePaths = ['/workorder-phone-frm', '/pm-phone-frm', '/om-phone-frm'];
        const validReturnUrl = returnUrl?.startsWith('/') &&
          !returnUrl.startsWith('//') &&
          !/[\\\x00-\x1f\x7f]/.test(returnUrl) &&
          returnUrl.split(/[?#]/, 1)[0] !== '/login';
        if (returnUrl && validReturnUrl) {
          const state = history.state as { equipmentCode?: string; equipmentGps?: unknown } | null;
          if (state?.equipmentGps && mobilePaths.some((path) =>
            returnUrl === path || returnUrl.startsWith(`${path}?`),
          )) {
            void this.router.navigateByUrl(returnUrl, {
              state: { equipmentCode: state.equipmentCode, equipmentGps: state.equipmentGps },
            });
          } else {
            void this.router.navigateByUrl(returnUrl);
          }
        } else {
          const isSmartphone = /iPhone|iPod|Android.*Mobile|Windows Phone/i.test(navigator.userAgent);
          void this.router.navigateByUrl(isSmartphone ? '/equipment' : '/admin/work-orders');
        }
      },
      error: (error: HttpErrorResponse) => {
        this.errorMessage.set(error.error?.error ?? 'ไม่สามารถเข้าสู่ระบบได้');
        this.isLoading.set(false);
      },
    });
  }
}
