import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { AssetService } from '../../services/asset.service';
import { AuthService } from '../../services/auth.service';
import { User } from '../../services/user.service';
import { ServiceRecordService } from '../../services/service-record.service';
import { WorkOrderService } from '../../services/work-order.service';
import { WorkCompletion } from '../work-completion/work-completion';
import { OmPhoneForm } from './om-phone-form';

describe('OmPhoneForm', () => {
  let fixture: ComponentFixture<OmPhoneForm>;
  const currentUser = signal<User | null>(null);
  const refresh = vi.fn();
  const originalGeolocation = Object.getOwnPropertyDescriptor(navigator, 'geolocation');
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const job = {
    id: 5,
    assetId: 1,
    recordType: 'OM' as const,
    serviceDate: today.toISOString(),
    endDate: new Date(today.getTime() + 3600000).toISOString(),
    details: 'ตรวจเครื่อง',
    workLog: 'สถานะเครื่องจักร: มีปรับแต่ง\nรายละเอียดการปฏิบัติงาน: ผลเดิม',
    isCompleted: false,
    createdAt: today.toISOString(),
    updatedAt: today.toISOString(),
  };
  let service: {
    getByAssetIdAndType: ReturnType<typeof vi.fn>;
    getAttachments: ReturnType<typeof vi.fn>;
    getAttachmentDownloadUrl: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
    uploadAttachments: ReturnType<typeof vi.fn>;
    deleteAttachment: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    currentUser.set({ id: 1, username: 'admin', fullName: 'Admin', role: 'Administrator', isActive: true });
    refresh.mockReset();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    service = {
      getByAssetIdAndType: vi
        .fn()
        .mockReturnValue(
          of([
            job,
            { ...job, id: 6, details: 'งานอีกชิ้น' },
            { ...job, id: 7, serviceDate: yesterday.toISOString(), details: 'งานเมื่อวาน' },
          ]),
        ),
      getAttachments: vi.fn().mockReturnValue(of([])),
      getAttachmentDownloadUrl: vi.fn().mockReturnValue('/attachment'),
      create: vi.fn().mockReturnValue(of({ ...job, id: 8, details: 'งานใหม่', workLog: '' })),
      update: vi.fn().mockImplementation((_id, draft) => of({ ...job, ...draft })),
      uploadAttachments: vi.fn(),
      deleteAttachment: vi.fn(),
    };
    await TestBed.configureTestingModule({
      imports: [OmPhoneForm],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({ equipmentCode: 'A1' }) } },
        },
        {
          provide: AssetService,
          useValue: {
            getByEquipmentCode: () =>
              of({ id: 1, equipment_code: 'A1', category: {}, brand: {}, buildings: [] }),
          },
        },
        { provide: ServiceRecordService, useValue: service },
        { provide: WorkOrderService, useValue: {} },
        { provide: AuthService, useValue: {
          currentUser, refresh, error: signal(''), canRetry: signal(false), isLoading: signal(false),
        } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(OmPhoneForm);
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    history.replaceState(null, '');
    if (originalGeolocation) Object.defineProperty(navigator, 'geolocation', originalGeolocation);
    else Reflect.deleteProperty(navigator, 'geolocation');
  });

  function button(label: string): HTMLButtonElement {
    const buttons = Array.from(
      fixture.nativeElement.querySelectorAll('button'),
    ) as HTMLButtonElement[];
    const found = buttons.find((element) => element.textContent?.trim() === label);
    if (!found) throw new Error(`Button not found: ${label}`);
    return found;
  }

  function completion(): WorkCompletion {
    return fixture.debugElement.query(By.directive(WorkCompletion)).componentInstance;
  }

  function localDate(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  function changeDate(value: string): HTMLInputElement {
    const input = fixture.nativeElement.querySelector('#om-selected-date') as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    return input;
  }

  it('saves the current GPS with OM work and warns when the asset has no coordinates', () => {
    const getCurrentPosition = vi.fn((success: PositionCallback) => success({
      coords: { latitude: 13, longitude: 100, accuracy: 1, altitude: null,
        altitudeAccuracy: null, heading: null, speed: null, toJSON: () => ({}) },
      timestamp: Date.now(), toJSON: () => ({}),
    }));
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition } });
    (fixture.nativeElement.querySelector('.om-job') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(service.update).not.toHaveBeenCalled();
    completion()['workCompletionForm'].patchValue({ workDetails: 'ตรวจแล้ว' });
    button('บันทึกการปฏิบัติงาน').click();
    fixture.detectChanges();
    expect(getCurrentPosition).toHaveBeenCalledTimes(2);
    expect(service.update).toHaveBeenCalledWith(5, expect.objectContaining({
      latitude: 13, longitude: 100, workLog: expect.stringContaining('ตรวจแล้ว'),
    }));
    expect(fixture.nativeElement.textContent).toContain('ไม่สามารถคำนวณระยะจากเครื่องจักรได้');
  });

  it('saves OM work without overwriting existing GPS when permission is denied', () => {
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true, value: { getCurrentPosition: (_success: PositionCallback, error: PositionErrorCallback) =>
        error({ code: 1, message: 'denied', PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 }) },
    });
    (fixture.nativeElement.querySelector('.om-job') as HTMLButtonElement).click();
    fixture.detectChanges();
    completion()['workCompletionForm'].patchValue({ workDetails: 'ตรวจแล้ว' });
    button('บันทึกการปฏิบัติงาน').click();
    fixture.detectChanges();
    expect(service.update.mock.calls[0][1]).not.toHaveProperty('latitude');
    expect(service.update.mock.calls[0][1]).not.toHaveProperty('longitude');
    expect(fixture.nativeElement.textContent).toContain('ไม่สามารถบันทึกพิกัด GPS ปัจจุบันได้');
  });

  it('does not request or display current GPS when creating an OM job', () => {
    const getCurrentPosition = vi.fn();
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true, value: { getCurrentPosition },
    });
    fixture.componentInstance['asset'].update((asset) =>
      asset ? { ...asset, latitude: 0, longitude: 0 } : asset,
    );
    expect(getCurrentPosition).not.toHaveBeenCalled();
    button('เพิ่มงาน OM').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-work-gps')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('พิกัด GPS ปัจจุบัน');
    expect(fixture.nativeElement.textContent).not.toContain('พิกัดการทำงานไม่อยู่ในระยะของเครื่องจักร');
    expect(getCurrentPosition).not.toHaveBeenCalled();
    fixture.componentInstance['form'].patchValue({ details: 'งานใหม่' });
    button('บันทึกงาน OM').click();
    fixture.detectChanges();
    expect(service.create).toHaveBeenCalledOnce();
    expect(service.create.mock.calls[0][0]).not.toHaveProperty('latitude');
    expect(fixture.nativeElement.querySelector('.gps-card')).not.toBeNull();
  });

  it('updates and validates same-day start and end times', () => {
    button('เพิ่มงาน OM').click();
    fixture.detectChanges();
    const form = fixture.componentInstance['form'];
    form.controls.details.setValue('ตรวจเครื่อง');
    form.controls.startTime.setValue('10:30');
    expect(form.controls.endTime.value).toBe('11:30');
    expect(form.hasError('invalidTimeRange')).toBe(false);

    form.controls.endTime.setValue('10:30');
    fixture.detectChanges();
    expect(form.hasError('invalidTimeRange')).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('เวลาสิ้นสุดต้องมากกว่าเวลาเริ่มต้น');
    fixture.componentInstance['save']();
    expect(service.create).not.toHaveBeenCalled();
    form.controls.endTime.setValue('10:31');
    expect(form.hasError('invalidTimeRange')).toBe(false);

    form.controls.startTime.setValue('22:59');
    expect(form.controls.endTime.value).toBe('23:59');
    form.controls.startTime.setValue('23:00');
    fixture.detectChanges();
    expect(form.controls.startTime.hasError('startTimePastLimit')).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('เวลาเริ่มต้นต้องไม่เกิน 22:59');
    expect(service.create).not.toHaveBeenCalled();
  });

  it('defaults to today and uses the selected local date for listing and creating jobs', () => {
    expect((fixture.nativeElement.querySelector('#om-selected-date') as HTMLInputElement).value)
      .toBe(localDate(today));
    changeDate(localDate(yesterday));
    expect(fixture.nativeElement.querySelectorAll('.om-job')).toHaveLength(1);
    expect(fixture.nativeElement.textContent).toContain('งานเมื่อวาน');
    expect(fixture.nativeElement.textContent).not.toContain('งานอีกชิ้น');
    button('เพิ่มงาน OM').click();
    fixture.detectChanges();
    fixture.componentInstance['form'].patchValue({ details: 'งานใหม่' });
    button('บันทึกงาน OM').click();
    expect(service.create).toHaveBeenCalledWith(expect.objectContaining({
      serviceDate: new Date(`${localDate(yesterday)}T08:00:00`).toISOString(),
      endDate: new Date(`${localDate(yesterday)}T09:00:00`).toISOString(),
    }));
  });

  it('reports an empty date and can return to a date with jobs', () => {
    changeDate('2000-01-01');
    expect(fixture.nativeElement.textContent).toContain('ไม่มีงาน OM ในวันที่เลือก');
    changeDate('');
    expect(fixture.nativeElement.textContent).toContain('กรุณาเลือกวันที่ทำงาน');
    expect(button('เพิ่มงาน OM').disabled).toBe(true);
    changeDate(localDate(today));
    expect(fixture.nativeElement.querySelectorAll('.om-job')).toHaveLength(2);
  });

  it('keeps unsaved work and attachments when changing the date is cancelled', () => {
    (fixture.nativeElement.querySelector('.om-job') as HTMLButtonElement).click();
    fixture.detectChanges();
    completion()['workCompletionForm'].patchValue({ workDetails: 'ยังไม่บันทึก' });
    const file = new File(['image'], 'photo.jpg', { type: 'image/jpeg' });
    completion()['mediaItems'].set([{ id: 'a', file, type: 'image', preview: '' }]);
    vi.mocked(window.confirm).mockReturnValueOnce(false);
    expect(changeDate(localDate(yesterday)).value).toBe(localDate(today));
    expect(completion()['workCompletionForm'].controls.workDetails.value).toBe('ยังไม่บันทึก');
    expect(completion()['mediaItems']()).toHaveLength(1);
    changeDate(localDate(yesterday));
    expect(fixture.nativeElement.querySelector('app-work-completion')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('งานเมื่อวาน');
  });

  it('confirms before discarding a new job draft when changing the date', () => {
    button('เพิ่มงาน OM').click();
    fixture.detectChanges();
    fixture.componentInstance['form'].patchValue({ details: 'ร่างงาน' });
    fixture.componentInstance['form'].markAsDirty();
    vi.mocked(window.confirm).mockReturnValueOnce(false);
    expect(changeDate(localDate(yesterday)).value).toBe(localDate(today));
    expect(fixture.componentInstance['form'].controls.details.value).toBe('ร่างงาน');
    changeDate(localDate(yesterday));
    button('เพิ่มงาน OM').click();
    fixture.detectChanges();
    expect(fixture.componentInstance['form'].controls.details.value).toBe('');
    expect(fixture.componentInstance['form'].controls.date.value).toBe(localDate(yesterday));
  });

  it('lists only today’s jobs and allows selecting a specific record', () => {
    expect(service.getByAssetIdAndType).toHaveBeenCalledWith(1, 'OM');
    expect(fixture.nativeElement.querySelectorAll('.om-job')).toHaveLength(2);
    expect(fixture.nativeElement.textContent).not.toContain('งานเมื่อวาน');
    const firstJob = fixture.nativeElement.querySelector('.om-job') as HTMLButtonElement;
    firstJob.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('ตรวจเครื่อง');
    expect(completion()['workCompletionForm'].getRawValue()).toEqual({
      workDetails: 'ผลเดิม',
      machineStatus: 'adjustment',
    });
    expect(fixture.nativeElement.querySelector('[formControlName="details"]')).toBeNull();
    expect(service.getAttachments).toHaveBeenCalledWith(5);
  });

  it('creates a new OM job and opens it for work completion', () => {
    button('เพิ่มงาน OM').click();
    fixture.detectChanges();
    fixture.componentInstance['form'].patchValue({ details: 'งานใหม่' });
    button('บันทึกงาน OM').click();
    fixture.detectChanges();
    expect(service.create.mock.calls[0][0]).toMatchObject({
      assetId: 1,
      recordType: 'OM',
      details: 'งานใหม่',
    });
    expect(fixture.nativeElement.textContent).toContain('ข้อมูลงาน OM');
    expect(service.getAttachments).toHaveBeenCalledWith(8);
    expect(fixture.nativeElement.querySelector('[formControlName="workDetails"]')).not.toBeNull();
  });

  it('saves and closes the selected OM job with confirmation and then locks it', () => {
    (fixture.nativeElement.querySelector('.om-job') as HTMLButtonElement).click();
    fixture.detectChanges();
    completion()['workCompletionForm'].setValue({
      workDetails: 'ซ่อมเสร็จ',
      machineStatus: 'normal',
    });
    button('ปิดงาน').click();
    fixture.detectChanges();
    expect(window.confirm).toHaveBeenCalledWith('ยืนยันการปิดงาน OM?');
    expect(service.update.mock.calls[0][0]).toBe(5);
    expect(service.update.mock.calls[0][1]).toMatchObject({
      recordType: 'OM',
      workLog: 'สถานะเครื่องจักร: ปกติ\nรายละเอียดการปฏิบัติงาน: ซ่อมเสร็จ',
      isCompleted: true,
    });
    expect(service.update.mock.calls[0][1]).not.toHaveProperty('details');
    expect(service.update.mock.calls[0][1].completedAt).toBeTruthy();
    expect(completion()['workCompletionForm'].disabled).toBe(true);
    expect(fixture.nativeElement.querySelector('input[type="file"]')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('ปิดงานแล้ว');
  });

  it('only allows administrators to close OM on mobile but still allows saving work', () => {
    currentUser.set({ id: 2, username: 'tech', fullName: 'Tech', role: 'Technician', isActive: true });
    (fixture.nativeElement.querySelector('.om-job') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .some((element) => element.textContent?.trim() === 'ปิดงาน')).toBe(false);
    completion()['saveWorkCompletion'](true);
    expect(service.update).not.toHaveBeenCalled();
    completion()['workCompletionForm'].patchValue({ workDetails: 'ตรวจแล้ว' });
    button('บันทึกการปฏิบัติงาน').click();
    expect(service.update).toHaveBeenCalledWith(5, expect.not.objectContaining({ isCompleted: true }));
  });

  it('refreshes authorization when closing OM is rejected', () => {
    (fixture.nativeElement.querySelector('.om-job') as HTMLButtonElement).click();
    fixture.detectChanges();
    completion()['workCompletionForm'].patchValue({ workDetails: 'ตรวจแล้ว' });
    service.update.mockReturnValueOnce(throwError(() => ({ status: 403, error: { error: 'ไม่มีสิทธิ์ปิดงาน' } })));
    button('ปิดงาน').click();
    fixture.detectChanges();
    expect(refresh).toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('ไม่มีสิทธิ์ปิดงาน');
  });

  it('warns before signing in with unsaved OM work', () => {
    currentUser.set({ id: 2, username: 'tech', fullName: 'Tech', role: 'Technician', isActive: true });
    (fixture.nativeElement.querySelector('.om-job') as HTMLButtonElement).click();
    fixture.detectChanges();
    completion()['workCompletionForm'].markAsDirty();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    vi.mocked(window.confirm).mockReturnValue(false);
    button('เข้าสู่ระบบด้วยบัญชี Administrator').click();
    expect(navigate).not.toHaveBeenCalled();
    vi.mocked(window.confirm).mockReturnValue(true);
    button('เข้าสู่ระบบด้วยบัญชี Administrator').click();
    expect(navigate).toHaveBeenCalledWith(['/login'], expect.objectContaining({
      state: { equipmentCode: 'A1', equipmentGps: null },
    }));
  });

  it('keeps the OM job open if a selected attachment fails to upload', () => {
    (fixture.nativeElement.querySelector('.om-job') as HTMLButtonElement).click();
    fixture.detectChanges();
    completion()['workCompletionForm'].patchValue({ workDetails: 'ตรวจแล้ว' });
    const file = new File(['a'], 'a.jpg', { type: 'image/jpeg' });
    completion()['mediaItems'].set([{ id: 'a', file, type: 'image', preview: '' }]);
    service.uploadAttachments.mockReturnValue(of({ uploaded: [], failed: ['a.jpg'] }));
    button('ปิดงาน').click();
    fixture.detectChanges();
    expect(service.update).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('อัปโหลดไฟล์ไม่สำเร็จ: a.jpg');
    expect(completion()['mediaItems']()).toHaveLength(1);
  });

  it('prevents leaving while the OM job is being saved', () => {
    (fixture.nativeElement.querySelector('.om-job') as HTMLButtonElement).click();
    fixture.detectChanges();
    completion()['workCompletionForm'].patchValue({ workDetails: 'ตรวจแล้ว' });
    const file = new File(['a'], 'a.jpg', { type: 'image/jpeg' });
    completion()['mediaItems'].set([{ id: 'a', file, type: 'image', preview: '' }]);
    const request = new Subject<{ uploaded: never[]; failed: string[] }>();
    service.uploadAttachments.mockReturnValue(request);

    button('ปิดงาน').click();
    fixture.detectChanges();
    expect(button('กลับไปรายการงาน OM').disabled).toBe(true);
    expect(fixture.nativeElement.querySelector('.back-button').disabled).toBe(true);
    expect((fixture.nativeElement.querySelector('#om-selected-date') as HTMLInputElement).disabled)
      .toBe(true);
    expect(changeDate(localDate(yesterday)).value).toBe(localDate(today));
    request.next({ uploaded: [], failed: ['a.jpg'] });
    request.complete();
    fixture.detectChanges();
    expect(button('กลับไปรายการงาน OM').disabled).toBe(false);
  });

  it('displays an already completed OM job without edit or attachment controls', () => {
    service.getByAssetIdAndType.mockReturnValue(of([{ ...job, isCompleted: true }]));
    service.getAttachments.mockReturnValue(
      of([{ id: 7, fileName: 'a.jpg', fileType: 'image/jpeg' }]),
    );
    fixture = TestBed.createComponent(OmPhoneForm);
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.om-job') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(completion()['workCompletionForm'].disabled).toBe(true);
    expect(fixture.nativeElement.querySelector('img')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('input[type="file"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('.remove-media-button')).toBeNull();
    expect(fixture.nativeElement.querySelector('button[type="submit"]')).toBeNull();
  });

  it('shows an error when the job list cannot be loaded', () => {
    service.getByAssetIdAndType.mockReturnValue(
      throwError(() => ({ error: { error: 'โหลดไม่สำเร็จ' } })),
    );
    fixture = TestBed.createComponent(OmPhoneForm);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('โหลดไม่สำเร็จ');
    expect(fixture.nativeElement.querySelector('.om-job-list')).toBeNull();
  });

  it('saves GPS against the selected OM job', () => {
    history.replaceState({ equipmentCode: 'A1', equipmentGps: { latitude: 13.5, longitude: 100.5 } }, '');
    fixture = TestBed.createComponent(OmPhoneForm);
    fixture.detectChanges();
    (fixture.nativeElement.querySelectorAll('.om-job')[1] as HTMLButtonElement).click();
    fixture.detectChanges();
    button('บันทึกพิกัด GPS').click();
    expect(service.update).toHaveBeenCalledWith(6, expect.objectContaining({
      latitude: 13.5, longitude: 100.5,
    }));
  });
});
