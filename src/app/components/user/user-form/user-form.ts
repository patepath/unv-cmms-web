import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  OnInit,
  ViewChild,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { UserRole, UserService } from '../../../services/user.service';
import { AuthService } from '../../../services/auth.service';

@Component({
  selector: 'app-user-form',
  imports: [ReactiveFormsModule],
  templateUrl: './user-form.html',
  styleUrl: './user-form.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UserForm implements OnInit {
  public isSaving = false;
  public isLoading = false;
  public loadFailed = false;
  public errorMessage = '';
  public passwordError = '';
  public passwordMessage = '';
  public isChangingPassword = false;
  public userId: number | null = null;
  private returnPage: number | null = null;
  @ViewChild('passwordDialog') private passwordDialog?: ElementRef<HTMLDialogElement>;
  public readonly passwordForm = new FormGroup({
    password: new FormControl('', { nonNullable: true }),
    confirmPassword: new FormControl('', { nonNullable: true }),
  });
  public readonly userForm = new FormGroup({
    username: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(100)],
    }),
    fullName: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(200)],
    }),
    role: new FormControl<UserRole>('Technician', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    isActive: new FormControl(true, { nonNullable: true }),
  });

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private userService: UserService,
    private auth: AuthService,
    private changeDetector: ChangeDetectorRef,
  ) {}

  ngOnInit(): void {
    const rawPage = this.route.snapshot.queryParamMap.get('page');
    if (rawPage !== null) {
      const page = Number(rawPage);
      if (Number.isSafeInteger(page) && page >= 0) this.returnPage = page;
    }

    const rawId = this.route.snapshot.queryParamMap.get('id');
    if (rawId === null) return;
    const id = Number(rawId);
    if (!Number.isSafeInteger(id) || id <= 0) {
      this.loadFailed = true;
      this.errorMessage = 'รหัสผู้ใช้งานไม่ถูกต้อง';
      return;
    }
    this.userId = id;
    this.isLoading = true;
    this.userService.getById(id).subscribe({
      next: (user) => {
        this.userForm.patchValue(user);
        this.isLoading = false;
        this.changeDetector.markForCheck();
      },
      error: (error: HttpErrorResponse) => {
        this.errorMessage = error.error?.error ?? 'ไม่สามารถโหลดข้อมูลผู้ใช้งานได้';
        this.isLoading = false;
        this.loadFailed = true;
        this.changeDetector.markForCheck();
      },
    });
  }

  public save(): void {
    if (this.isSaving || this.isLoading || this.loadFailed) {
      return;
    }
    if (this.userForm.invalid) {
      this.userForm.markAllAsTouched();
      this.errorMessage = 'กรุณาระบุข้อมูลผู้ใช้งานให้ถูกต้อง';
      return;
    }
    const value = this.userForm.getRawValue();
    const draft = { ...value, username: value.username.trim(), fullName: value.fullName.trim() };
    if (!draft.username || !draft.fullName) {
      this.errorMessage = 'กรุณาระบุชื่อผู้ใช้และชื่อ-นามสกุล';
      return;
    }
    if (this.userId === null && !this.validatePassword()) {
      return;
    }
    this.isSaving = true;
    this.errorMessage = '';
    const request =
      this.userId === null
        ? this.userService.create({ ...draft, password: this.passwordForm.controls.password.value })
        : this.userService.update(this.userId, draft);
    request.subscribe({
      next: () => {
        if (this.userId === this.auth.currentUser()?.id) this.auth.refresh();
        this.cancel();
      },
      error: (error: HttpErrorResponse) => {
        this.errorMessage = error.error?.error ?? 'ไม่สามารถบันทึกข้อมูลผู้ใช้งานได้';
        this.isSaving = false;
        this.changeDetector.markForCheck();
      },
    });
  }

  public cancel(): void {
    if (this.returnPage === null) {
      void this.router.navigate(['/admin/user-list']);
      return;
    }
    void this.router.navigate(['/admin/user-list'], {
      queryParams: { page: this.returnPage },
    });
  }

  public openPasswordDialog(): void {
    this.passwordForm.reset();
    this.passwordError = '';
    this.passwordMessage = '';
    this.passwordDialog?.nativeElement.showModal();
  }

  public closePasswordDialog(): void {
    if (!this.isChangingPassword) {
      this.passwordDialog?.nativeElement.close();
      this.passwordForm.reset();
      this.passwordError = '';
    }
  }

  public onDialogCancel(event: Event): void {
    event.preventDefault();
    this.closePasswordDialog();
  }

  public changePassword(): void {
    if (this.userId === null || this.isChangingPassword || !this.validatePassword()) {
      return;
    }
    this.isChangingPassword = true;
    this.passwordError = '';
    this.userService
      .changePassword(this.userId, this.passwordForm.controls.password.value)
      .subscribe({
        next: () => {
          this.isChangingPassword = false;
          this.closePasswordDialog();
          if (this.userId === this.auth.currentUser()?.id) {
            this.auth.refresh();
            this.passwordMessage = 'เปลี่ยนรหัสผ่านสำเร็จ กรุณาเข้าสู่ระบบอีกครั้ง';
          } else {
            this.passwordMessage = 'เปลี่ยนรหัสผ่านสำเร็จ';
          }
          this.changeDetector.markForCheck();
        },
        error: (error: HttpErrorResponse) => {
          this.passwordError = error.error?.error ?? 'ไม่สามารถเปลี่ยนรหัสผ่านได้';
          this.isChangingPassword = false;
          this.changeDetector.markForCheck();
        },
      });
  }

  private validatePassword(): boolean {
    const { password, confirmPassword } = this.passwordForm.getRawValue();
    this.passwordError = '';
    if (!password.trim() || new TextEncoder().encode(password).length > 72) {
      this.passwordError = 'กรุณาระบุรหัสผ่านที่ไม่ว่างและมีความยาวไม่เกิน 72 ไบต์';
    } else if (password !== confirmPassword) {
      this.passwordError = 'รหัสผ่านและยืนยันรหัสผ่านไม่ตรงกัน';
    }
    return !this.passwordError;
  }
}
