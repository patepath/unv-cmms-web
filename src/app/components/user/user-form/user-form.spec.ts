import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { UserService } from '../../../services/user.service';
import { AuthService } from '../../../services/auth.service';
import { UserForm } from './user-form';

describe('UserForm', () => {
  const user = {
    id: 5,
    username: 'operator',
    fullName: 'ชื่อ ทดสอบ',
    role: 'Technician',
    isActive: true,
  };
  let route: { snapshot: { queryParamMap: ReturnType<typeof convertToParamMap> } };
  let service: {
    getById: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
    changePassword: ReturnType<typeof vi.fn>;
  };
  const auth = { currentUser: vi.fn(), refresh: vi.fn() };

  beforeEach(async () => {
    route = { snapshot: { queryParamMap: convertToParamMap({}) } };
    auth.currentUser.mockReset().mockReturnValue(null);
    auth.refresh.mockReset();
    service = {
      getById: vi.fn().mockReturnValue(of(user)),
      create: vi.fn().mockReturnValue(of(user)),
      update: vi.fn().mockReturnValue(of(user)),
      changePassword: vi.fn().mockReturnValue(of({ message: 'ok' })),
    };
    await TestBed.configureTestingModule({
      imports: [UserForm],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: route },
        { provide: UserService, useValue: service },
        { provide: AuthService, useValue: auth },
      ],
    }).compileComponents();
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  });

  it('creates trimmed user data and returns to the list', () => {
    route.snapshot.queryParamMap = convertToParamMap({ page: '2' });
    const navigate = vi.mocked(TestBed.inject(Router).navigate);
    const fixture = TestBed.createComponent(UserForm);
    fixture.detectChanges();
    fixture.componentInstance.userForm.patchValue({
      username: ' operator ',
      fullName: ' ชื่อ ทดสอบ ',
      role: 'Administrator',
      isActive: false,
    });
    fixture.componentInstance.passwordForm.setValue({
      password: 'secret',
      confirmPassword: 'secret',
    });
    fixture.componentInstance.save();
    expect(service.create).toHaveBeenCalledWith({
      username: 'operator',
      fullName: 'ชื่อ ทดสอบ',
      role: 'Administrator',
      isActive: false,
      password: 'secret',
    });
    expect(navigate).toHaveBeenCalledWith(['/admin/user-list'], {
      queryParams: { page: 2 },
    });
  });

  it('loads and updates an existing user, including inactive status', () => {
    route.snapshot.queryParamMap = convertToParamMap({ id: '5' });
    const fixture = TestBed.createComponent(UserForm);
    fixture.detectChanges();
    expect(fixture.componentInstance.userForm.value.username).toBe('operator');
    fixture.componentInstance.userForm.patchValue({ isActive: false });
    fixture.componentInstance.save();
    expect(service.update).toHaveBeenCalledWith(5, {
      username: 'operator',
      fullName: 'ชื่อ ทดสอบ',
      role: 'Technician',
      isActive: false,
    });
  });

  it('prevents blank names and displays save errors', () => {
    const fixture = TestBed.createComponent(UserForm);
    fixture.detectChanges();
    fixture.componentInstance.userForm.patchValue({ username: ' ', fullName: 'ทดสอบ' });
    fixture.componentInstance.passwordForm.setValue({
      password: 'secret',
      confirmPassword: 'secret',
    });
    fixture.componentInstance.save();
    expect(service.create).not.toHaveBeenCalled();
    expect(fixture.componentInstance.errorMessage).toContain('กรุณาระบุ');
    service.create.mockReturnValue(
      throwError(() => ({ error: { error: 'ชื่อผู้ใช้นี้มีอยู่แล้ว' } })),
    );
    fixture.componentInstance.userForm.patchValue({ username: 'operator' });
    fixture.componentInstance.save();
    expect(fixture.componentInstance.errorMessage).toContain('ชื่อผู้ใช้นี้มีอยู่แล้ว');
    expect(fixture.componentInstance.isSaving).toBe(false);
  });

  it('requires matching passwords within the byte limit when creating', () => {
    const fixture = TestBed.createComponent(UserForm);
    fixture.detectChanges();
    fixture.componentInstance.userForm.patchValue({ username: 'operator', fullName: 'Name' });
    expect(fixture.nativeElement.querySelector('#new-password')).not.toBeNull();
    for (const password of ['', '   ', 'ก'.repeat(25)]) {
      fixture.componentInstance.passwordForm.setValue({ password, confirmPassword: password });
      fixture.componentInstance.save();
      expect(service.create).not.toHaveBeenCalled();
      expect(fixture.componentInstance.passwordError).toContain('รหัสผ่าน');
    }
    fixture.componentInstance.passwordForm.setValue({
      password: 'secret',
      confirmPassword: 'other',
    });
    fixture.componentInstance.save();
    expect(service.create).not.toHaveBeenCalled();
    expect(fixture.componentInstance.passwordError).toContain('ไม่ตรงกัน');
  });

  it('changes an existing password separately and handles errors without closing the dialog', () => {
    route.snapshot.queryParamMap = convertToParamMap({ id: '5' });
    const fixture = TestBed.createComponent(UserForm);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#new-password')).toBeNull();
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    dialog.showModal = vi.fn();
    dialog.close = vi.fn();
    fixture.componentInstance.openPasswordDialog();
    expect(dialog.showModal).toHaveBeenCalled();
    fixture.componentInstance.passwordForm.setValue({ password: 'new', confirmPassword: 'wrong' });
    fixture.componentInstance.changePassword();
    expect(service.changePassword).not.toHaveBeenCalled();
    service.changePassword.mockReturnValueOnce(
      throwError(() => ({ error: { error: 'เกิดข้อผิดพลาด' } })),
    );
    fixture.componentInstance.passwordForm.setValue({ password: 'new', confirmPassword: 'new' });
    fixture.componentInstance.changePassword();
    expect(fixture.componentInstance.passwordError).toBe('เกิดข้อผิดพลาด');
    expect(dialog.close).not.toHaveBeenCalled();
    fixture.componentInstance.changePassword();
    expect(service.changePassword).toHaveBeenCalledWith(5, 'new');
    expect(dialog.close).toHaveBeenCalled();
    expect(fixture.componentInstance.passwordForm.value.password).toBe('');
    expect(fixture.componentInstance.passwordMessage).toContain('สำเร็จ');
  });

  it('does not save when the existing user cannot be loaded', () => {
    route.snapshot.queryParamMap = convertToParamMap({ id: '5' });
    service.getById.mockReturnValue(throwError(() => ({ error: { error: 'ไม่พบผู้ใช้งาน' } })));
    const fixture = TestBed.createComponent(UserForm);
    fixture.detectChanges();
    fixture.componentInstance.save();
    expect(service.update).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('ไม่พบผู้ใช้งาน');
  });

  it('revalidates the session when updating its own account', () => {
    route.snapshot.queryParamMap = convertToParamMap({ id: '5' });
    auth.currentUser.mockReturnValue(user);
    const fixture = TestBed.createComponent(UserForm);
    fixture.detectChanges();
    fixture.componentInstance.save();
    expect(auth.refresh).toHaveBeenCalledOnce();
  });
});
