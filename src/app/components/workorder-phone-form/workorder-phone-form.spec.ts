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
            get: (id: number) =>
              of({ id, equipment_code: 'A2', category: {}, brand: {}, buildings: [] }),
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
    (fixture.nativeElement.querySelector('.pm-job') as HTMLButtonElement).click();
    fixture.detectChanges();
  }

  it('uses the order asset and captures fresh GPS only when saving work', () => {
    const callbacks: PositionCallback[] = [];
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition: vi.fn((success: PositionCallback) => callbacks.push(success)) },
    });
    const assets = TestBed.inject(AssetService);
    const currentAsset = fixture.componentInstance['asset']();
    if (!currentAsset) throw new Error('Current asset missing');
    const lookup = vi.spyOn(assets, 'get').mockReturnValue(of({
      ...currentAsset, id: 2, equipment_code: 'A2', latitude: 0, longitude: 0,
    }));
    fixture.componentInstance['asset'].update((asset) =>
      asset ? { ...asset, latitude: 0, longitude: 0.001 } : asset,
    );
    selectFirstOrder();
    expect(lookup).toHaveBeenCalledWith(2);
    expect(service.update).not.toHaveBeenCalled();
    completion()['workCompletionForm'].patchValue({ workDetails: 'ตรวจแล้ว' });
    service.update.mockImplementationOnce((_id, draft) =>
      of({ ...order, ...draft, distanceMeters: 111.1949266 }));
    const saveButton = button('บันทึกการปฏิบัติงาน');
    saveButton.click();
    expect(service.update).not.toHaveBeenCalled();
    fixture.detectChanges();
    expect(saveButton.disabled).toBe(true);
    const position: GeolocationPosition = {
      coords: { latitude: 0, longitude: 0.001, accuracy: 1, altitude: null,
        altitudeAccuracy: null, heading: null, speed: null, toJSON: () => ({}) },
      timestamp: Date.now(), toJSON: () => ({}),
    };
    callbacks[0](position);
    expect(service.update).not.toHaveBeenCalled();
    callbacks[1](position);
    fixture.detectChanges();
    expect(service.update).toHaveBeenCalledWith(5, expect.objectContaining({
      latitude: 0, longitude: 0.001, workLog: expect.stringContaining('ตรวจแล้ว'),
    }));
    expect(fixture.nativeElement.textContent).toContain('พิกัดการทำงานไม่อยู่ในระยะของเครื่องจักร');
    expect(fixture.nativeElement.textContent).toContain('111.19');
  });

  it('warns when the order asset cannot be loaded but still saves GPS and work', () => {
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition: (success: PositionCallback) => success({
        coords: { latitude: 13, longitude: 100, accuracy: 1, altitude: null,
          altitudeAccuracy: null, heading: null, speed: null, toJSON: () => ({}) },
        timestamp: Date.now(), toJSON: () => ({}),
      }) },
    });
    vi.spyOn(TestBed.inject(AssetService), 'get').mockReturnValue(
      throwError(() => ({ error: { error: 'โหลดเครื่องจักรไม่สำเร็จ' } })),
    );
    selectFirstOrder();
    completion()['workCompletionForm'].patchValue({ workDetails: 'ตรวจแล้ว' });
    button('บันทึกการปฏิบัติงาน').click();
    fixture.detectChanges();
    expect(service.update).toHaveBeenCalledWith(5, expect.objectContaining({ latitude: 13, longitude: 100 }));
    expect(fixture.nativeElement.textContent).toContain('โหลดเครื่องจักรไม่สำเร็จ');
    expect(fixture.nativeElement.textContent).toContain('ไม่สามารถคำนวณระยะจากเครื่องจักรได้');
  });

  it('does not request GPS or write when viewing a completed order', () => {
    const getCurrentPosition = vi.fn();
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition } });
    service.get.mockReturnValue(of([{ ...order, status: 'Completed' }]));
    fixture = TestBed.createComponent(WorkorderPhoneForm);
    fixture.detectChanges();
    selectFirstOrder();
    expect(getCurrentPosition).not.toHaveBeenCalled();
    expect(service.update).not.toHaveBeenCalled();
  });

  function changeDate(value: string): HTMLInputElement {
    const input = fixture.nativeElement.querySelector('#workorder-selected-date') as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    return input;
  }

  it('does not request or display current GPS when creating a work order', () => {
    const getCurrentPosition = vi.fn();
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true, value: { getCurrentPosition },
    });
    fixture.componentInstance['asset'].update((asset) =>
      asset ? { ...asset, latitude: 0, longitude: 0 } : asset,
    );
    expect(getCurrentPosition).not.toHaveBeenCalled();
    button('เพิ่มใบสั่งงาน').click();
    fixture.detectChanges();
    button('กลับไปรายการใบสั่งงาน').click();
    fixture.detectChanges();
    button('เพิ่มใบสั่งงาน').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-work-gps')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('พิกัด GPS ปัจจุบัน');
    expect(fixture.nativeElement.textContent).not.toContain('พิกัดการทำงานไม่อยู่ในระยะของเครื่องจักร');
    expect(getCurrentPosition).not.toHaveBeenCalled();
    fixture.componentInstance['form'].patchValue({ title: 'งานใหม่' });
    button('บันทึกใบสั่งงาน').click();
    fixture.detectChanges();
    expect(service.create).toHaveBeenCalledOnce();
    expect(fixture.nativeElement.querySelector('app-work-completion')).not.toBeNull();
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
    expect(fixture.nativeElement.querySelectorAll('.pm-job')).toHaveLength(1);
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
    expect(fixture.nativeElement.querySelectorAll('.pm-job')).toHaveLength(2);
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
    expect(fixture.nativeElement.querySelectorAll('.pm-job')).toHaveLength(2);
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
    expect(fixture.nativeElement.querySelector('.pm-job-list')).toBeNull();
  });
});
