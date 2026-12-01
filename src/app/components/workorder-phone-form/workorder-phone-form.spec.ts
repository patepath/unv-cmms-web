import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { AssetService } from '../../services/asset.service';
import { AuthService } from '../../services/auth.service';
import { User } from '../../services/user.service';
import { ServiceRecordService } from '../../services/service-record.service';
import { WorkOrder, WorkOrderService } from '../../services/work-order.service';
import { WorkCompletion } from '../work-completion/work-completion';
import { WorkorderPhoneForm } from './workorder-phone-form';

describe('WorkorderPhoneForm', () => {
  let fixture: ComponentFixture<WorkorderPhoneForm>;
  const date = new Date();
  const day = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const order: WorkOrder = {
    id: 5,
    title: 'ตรวจมอเตอร์',
    assetId: 2,
    scheduledDate: day,
    time: '09:00',
    priority: 'High',
    assignee: 'Unassigned',
    status: 'Open',
    details: 'ตรวจสายพาน',
    workLog: 'สถานะเครื่องจักร: มีปรับแต่ง\nรายละเอียดการปฏิบัติงาน: ผลเดิม',
    createdAt: date.toISOString(),
    updatedAt: date.toISOString(),
  };
  let service: {
    get: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
    getAttachments: ReturnType<typeof vi.fn>;
    uploadAttachments: ReturnType<typeof vi.fn>;
    deleteAttachment: ReturnType<typeof vi.fn>;
    getAttachmentDownloadUrl: ReturnType<typeof vi.fn>;
  };
  const currentUser = signal<User | null>(null);
  const refresh = vi.fn();
  const originalGeolocation = Object.getOwnPropertyDescriptor(navigator, 'geolocation');

  beforeEach(async () => {
    currentUser.set({ id: 1, username: 'admin', fullName: 'Admin', role: 'Administrator', isActive: true });
    refresh.mockReset();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    service = {
      get: vi
        .fn()
        .mockReturnValue(
          of([
            order,
            { ...order, id: 6, title: 'งานอีกชิ้น', assetId: 1 },
            { ...order, id: 7, title: 'งานวันอื่น', scheduledDate: '2000-01-01' },
          ]),
        ),
      create: vi.fn().mockImplementation((draft) => of({ ...order, ...draft, id: 8, workLog: '' })),
      update: vi
        .fn()
        .mockImplementation((_id, draft) =>
          of({ ...order, ...draft, completedAt: date.toISOString() }),
        ),
      getAttachments: vi.fn().mockReturnValue(of([])),
      uploadAttachments: vi.fn(),
      deleteAttachment: vi.fn(),
      getAttachmentDownloadUrl: vi.fn().mockReturnValue('/work-order-attachment'),
    };
    await TestBed.configureTestingModule({
      imports: [WorkorderPhoneForm],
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
        { provide: ServiceRecordService, useValue: {} },
        { provide: WorkOrderService, useValue: service },
        { provide: AuthService, useValue: {
          currentUser, isLoading: signal(false), error: signal(''), canRetry: signal(false), refresh,
        } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(WorkorderPhoneForm);
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.restoreAllMocks();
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

  function selectFirstOrder(): void {
    (fixture.nativeElement.querySelector('.om-job') as HTMLButtonElement).click();
    fixture.detectChanges();
  }

  function changeDate(value: string): HTMLInputElement {
    const input = fixture.nativeElement.querySelector('#workorder-selected-date') as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    return input;
  }

  it.each([
    [0, false],
    [29.99, false],
    [30, false],
    [30.01, true],
  ])('warns only when GPS distance is greater than 30 metres (distance %s)', (distance, warn) => {
    const latitude = (distance / 6371000) * (180 / Math.PI);
    const getCurrentPosition = vi.fn((success: PositionCallback) =>
      success({ coords: { latitude, longitude: 0 } } as GeolocationPosition),
    );
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true, value: { getCurrentPosition },
    });
    fixture.componentInstance['asset'].update((asset) =>
      asset ? { ...asset, latitude: 0, longitude: 0 } : asset,
    );
    expect(getCurrentPosition).not.toHaveBeenCalled();
    button('เพิ่มใบสั่งงาน').click();
    fixture.detectChanges();
    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    expect(form.textContent).toContain(`${latitude.toFixed(6)}, 0.000000`);
    expect(form.textContent?.indexOf('พิกัด GPS ปัจจุบัน')).toBeLessThan(
      form.textContent?.indexOf('หัวข้องาน') ?? -1,
    );
    expect(form.textContent?.includes('พิกัดการทำงานไม่อยู่ในระยะของเครื่องจักร')).toBe(warn);
    expect(getCurrentPosition).toHaveBeenCalledWith(
      expect.any(Function), expect.any(Function), expect.objectContaining({ maximumAge: 0 }),
    );
    if (warn) {
      fixture.componentInstance['form'].patchValue({ title: 'งานใหม่' });
      button('บันทึกใบสั่งงาน').click();
      expect(service.create).toHaveBeenCalledOnce();
    }
  });

  it('explains when machine coordinates are missing or GPS permission is denied', () => {
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        getCurrentPosition: (success: PositionCallback) =>
          success({ coords: { latitude: 13, longitude: 100 } } as GeolocationPosition),
      },
    });
    button('เพิ่มใบสั่งงาน').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('13.000000, 100.000000');
    expect(fixture.nativeElement.textContent).toContain('ไม่พบพิกัดเครื่องจักรที่ใช้เปรียบเทียบ');
    button('กลับไปรายการใบสั่งงาน').click();
    fixture.detectChanges();
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        getCurrentPosition: (_success: PositionCallback, error: PositionErrorCallback) =>
          error({ code: 1 } as GeolocationPositionError),
      },
    });
    button('เพิ่มใบสั่งงาน').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('ผู้ใช้ไม่อนุญาตการเข้าถึงตำแหน่ง');
    expect(fixture.nativeElement.textContent).not.toContain('13.000000, 100.000000');
  });

  it('ignores a previous location request when the create form is reopened', () => {
    const callbacks: PositionCallback[] = [];
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition: (success: PositionCallback) => callbacks.push(success) },
    });
    button('เพิ่มใบสั่งงาน').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('กำลังรับพิกัด');
    button('กลับไปรายการใบสั่งงาน').click();
    fixture.detectChanges();
    button('เพิ่มใบสั่งงาน').click();
    fixture.detectChanges();
    callbacks[0]({ coords: { latitude: 10, longitude: 100 } } as GeolocationPosition);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('กำลังรับพิกัด');
    callbacks[1]({ coords: { latitude: 11, longitude: 101 } } as GeolocationPosition);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('11.000000, 101.000000');
    expect(fixture.nativeElement.textContent).not.toContain('10.000000, 100.000000');
  });

  it('defaults to today and lists orders for the chosen date including timestamp responses', () => {
    expect((fixture.nativeElement.querySelector('#workorder-selected-date') as HTMLInputElement).value).toBe(day);
    service.get.mockReturnValue(of([
      order,
      { ...order, id: 7, title: 'งานวันอื่น', scheduledDate: '2000-01-01T00:00:00+07:00' },
    ]));
    fixture = TestBed.createComponent(WorkorderPhoneForm);
    fixture.detectChanges();
    changeDate('2000-01-01');
    expect(fixture.nativeElement.querySelectorAll('.om-job')).toHaveLength(1);
    expect(fixture.nativeElement.textContent).toContain('งานวันอื่น');
    button('เพิ่มใบสั่งงาน').click();
    fixture.detectChanges();
    fixture.componentInstance['form'].patchValue({ title: 'งานใหม่' });
    button('บันทึกใบสั่งงาน').click();
    expect(service.create.mock.calls[0][0].scheduledDate).toBe('2000-01-01');
  });

  it('shows an empty date explicitly and supports selecting another date', () => {
    changeDate('2001-01-01');
    expect(fixture.nativeElement.textContent).toContain('ไม่มีใบสั่งงานในวันที่เลือก');
    changeDate('');
    expect(fixture.nativeElement.textContent).toContain('กรุณาเลือกวันที่ทำงาน');
    expect(button('เพิ่มใบสั่งงาน').disabled).toBe(true);
    changeDate(day);
    expect(fixture.nativeElement.querySelectorAll('.om-job')).toHaveLength(2);
  });

  it('preserves unsaved work and attachments when a date change is cancelled', () => {
    selectFirstOrder();
    completion()['workCompletionForm'].patchValue({ workDetails: 'ยังไม่บันทึก' });
    const file = new File(['image'], 'photo.jpg', { type: 'image/jpeg' });
    completion()['mediaItems'].set([{ id: 'a', file, type: 'image', preview: '' }]);
    vi.mocked(window.confirm).mockReturnValueOnce(false);
    expect(changeDate('2000-01-01').value).toBe(day);
    expect(completion()['workCompletionForm'].controls.workDetails.value).toBe('ยังไม่บันทึก');
    expect(completion()['mediaItems']()).toHaveLength(1);
    changeDate('2000-01-01');
    expect(fixture.nativeElement.querySelector('app-work-completion')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('งานวันอื่น');
  });

  it('lists every order scheduled today regardless of equipment', () => {
    expect(fixture.nativeElement.querySelectorAll('.om-job')).toHaveLength(2);
    expect(fixture.nativeElement.querySelector('[formControlName="asset"]')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('งานวันอื่น');
    selectFirstOrder();
    expect(service.getAttachments).toHaveBeenCalledWith(5);
    expect(fixture.nativeElement.textContent).toContain('ตรวจสายพาน');
    expect(completion()['workCompletionForm'].getRawValue()).toEqual({
      workDetails: 'ผลเดิม',
      machineStatus: 'adjustment',
    });
    expect(fixture.nativeElement.querySelector('[formControlName="title"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[formControlName="details"]')).toBeNull();
  });

  it('creates an order linked to the current equipment and opens its completion form', () => {
    button('เพิ่มใบสั่งงาน').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[formControlName="asset"]')).toBeNull();
    fixture.componentInstance['form'].patchValue({
      title: 'งานใหม่',
      details: 'ตรวจสายพานใหม่',
      assignee: 'Narin K.',
    });
    button('บันทึกใบสั่งงาน').click();
    fixture.detectChanges();
    expect(service.create.mock.calls[0][0]).toMatchObject({
      title: 'งานใหม่',
      assetId: 1,
      details: 'ตรวจสายพานใหม่',
      status: 'Assigned',
      assignee: 'Narin K.',
    });
    expect(service.create.mock.calls[0][0]).not.toHaveProperty('asset');
    expect(service.getAttachments).toHaveBeenCalledWith(8);
    expect(fixture.nativeElement.textContent).toContain('ข้อมูล Work Order');
  });

  it('overwrites the work log without changing the order details', () => {
    selectFirstOrder();
    completion()['workCompletionForm'].setValue({ workDetails: 'ผลใหม่', machineStatus: 'normal' });
    button('บันทึกการปฏิบัติงาน').click();
    expect(service.update).toHaveBeenCalledWith(5, {
      workLog: 'สถานะเครื่องจักร: ปกติ\nรายละเอียดการปฏิบัติงาน: ผลใหม่',
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('ตรวจสายพาน');
    expect(service.uploadAttachments).not.toHaveBeenCalled();
  });

  it('confirms closure, uploads attachments first and locks the completed order', () => {
    selectFirstOrder();
    completion()['workCompletionForm'].patchValue({ workDetails: 'ซ่อมเสร็จ' });
    const file = new File(['image'], 'photo.jpg', { type: 'image/jpeg' });
    completion()['mediaItems'].set([{ id: 'a', file, type: 'image', preview: '' }]);
    service.uploadAttachments.mockReturnValue(
      of({
        uploaded: [{ id: 4, fileName: 'photo.jpg', fileType: 'image/jpeg' }],
        failed: [],
      }),
    );
    button('ปิดงาน').click();
    fixture.detectChanges();
    expect(window.confirm).toHaveBeenCalledWith('ยืนยันการปิดงาน Work Order?');
    expect(service.uploadAttachments).toHaveBeenCalledWith(5, [file]);
    expect(service.uploadAttachments.mock.invocationCallOrder[0]).toBeLessThan(
      service.update.mock.invocationCallOrder[0],
    );
    expect(service.update.mock.calls[0][1]).toMatchObject({ status: 'Completed' });
    expect(completion()['workCompletionForm'].disabled).toBe(true);
    expect(fixture.nativeElement.querySelector('input[type="file"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('.remove-media-button')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('ปิดงานแล้ว');
  });

  it('hides and rejects work order closure for technicians', () => {
    currentUser.set({ id: 2, username: 'tech', fullName: 'Tech', role: 'Technician', isActive: true });
    selectFirstOrder();
    expect(Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .some((element) => element.textContent?.trim() === 'ปิดงาน')).toBe(false);
    completion()['saveWorkCompletion'](true);
    fixture.detectChanges();
    expect(service.update).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('เฉพาะ Administrator');
  });

  it('offers sign-in instead of closure when no user is signed in', () => {
    currentUser.set(null);
    selectFirstOrder();
    expect(Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .some((element) => element.textContent?.trim() === 'ปิดงาน')).toBe(false);
    expect(fixture.nativeElement.textContent).toContain('เข้าสู่ระบบสำหรับ Administrator');
  });

  it('revalidates the user when the API rejects a closure', () => {
    selectFirstOrder();
    service.update.mockReturnValueOnce(throwError(() => ({ status: 403, error: { error: 'ไม่มีสิทธิ์ปิดงาน' } })));
    button('ปิดงาน').click();
    fixture.detectChanges();
    expect(refresh).toHaveBeenCalledOnce();
    expect(fixture.nativeElement.textContent).toContain('ไม่มีสิทธิ์ปิดงาน');
  });

  it('does not close when confirmation is cancelled or an upload fails', () => {
    selectFirstOrder();
    completion()['workCompletionForm'].patchValue({ workDetails: 'ตรวจแล้ว' });
    const file = new File(['a'], 'a.jpg', { type: 'image/jpeg' });
    completion()['mediaItems'].set([{ id: 'a', file, type: 'image', preview: '' }]);
    vi.mocked(window.confirm).mockReturnValueOnce(false);
    button('ปิดงาน').click();
    expect(service.uploadAttachments).not.toHaveBeenCalled();
    service.uploadAttachments.mockReturnValue(of({ uploaded: [], failed: ['a.jpg'] }));
    button('ปิดงาน').click();
    fixture.detectChanges();
    expect(service.update).not.toHaveBeenCalled();
    expect(completion()['mediaItems']()).toHaveLength(1);
    expect(fixture.nativeElement.textContent).toContain('อัปโหลดไฟล์ไม่สำเร็จ: a.jpg');
  });

  it('rejects duplicate file names before saving to avoid losing failed attachments', () => {
    selectFirstOrder();
    completion()['workCompletionForm'].patchValue({ workDetails: 'ตรวจแล้ว' });
    const first = new File(['a'], 'same.jpg', { type: 'image/jpeg' });
    const second = new File(['b'], 'same.jpg', { type: 'image/jpeg' });
    completion()['mediaItems'].set([
      { id: 'a', file: first, type: 'image', preview: '' },
      { id: 'b', file: second, type: 'image', preview: '' },
    ]);
    button('ปิดงาน').click();
    fixture.detectChanges();
    expect(service.uploadAttachments).not.toHaveBeenCalled();
    expect(service.update).not.toHaveBeenCalled();
    expect(completion()['mediaItems']()).toHaveLength(2);
    expect(fixture.nativeElement.textContent).toContain('ชื่อไฟล์ซ้ำกัน');
  });

  it('shows a completed order read-only with its attachments', () => {
    service.get.mockReturnValue(of([{ ...order, status: 'Completed' }]));
    service.getAttachments.mockReturnValue(
      of([{ id: 4, fileName: 'a.jpg', fileType: 'image/jpeg' }]),
    );
    fixture = TestBed.createComponent(WorkorderPhoneForm);
    fixture.detectChanges();
    selectFirstOrder();
    expect(completion()['workCompletionForm'].disabled).toBe(true);
    expect(fixture.nativeElement.querySelector('img')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('button[type="submit"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('input[type="file"]')).toBeNull();
  });

  it('shows loading errors instead of an empty order list', () => {
    service.get.mockReturnValue(throwError(() => ({ error: { error: 'โหลดไม่สำเร็จ' } })));
    fixture = TestBed.createComponent(WorkorderPhoneForm);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('โหลดไม่สำเร็จ');
    expect(fixture.nativeElement.querySelector('.om-job-list')).toBeNull();
  });
});
