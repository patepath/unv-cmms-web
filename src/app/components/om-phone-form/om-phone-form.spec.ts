import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { By } from '@angular/platform-browser';
import { AssetService } from '../../services/asset.service';
import { AuthService } from '../../services/auth.service';
import { User } from '../../services/user.service';
import { ServiceRecordService } from '../../services/service-record.service';
import { WorkOrderService } from '../../services/work-order.service';
import { OmPhoneForm } from './om-phone-form';
import { WorkCompletion } from '../work-completion/work-completion';

describe('OmPhoneForm', () => {
  let fixture: ComponentFixture<OmPhoneForm>;
  const currentUser = signal<User | null>(null);
  const refresh = vi.fn();
  let categoryName = '';
  const originalGeolocation = Object.getOwnPropertyDescriptor(navigator, 'geolocation');
  const job = {
    id: 5,
    assetId: 1,
    recordType: 'OM' as const,
    serviceDate: new Date().toISOString(),
    details: 'ตรวจเครื่อง',
    workLog: '',
    isCompleted: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  let service: {
    getByAssetIdAndType: ReturnType<typeof vi.fn>;
    getAttachments: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
    uploadAttachments: ReturnType<typeof vi.fn>;
    getAttachmentDownloadUrl: ReturnType<typeof vi.fn>;
    deleteAttachment: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    categoryName = '';
    currentUser.set({ id: 1, username: 'admin', fullName: 'Admin', role: 'Administrator', isActive: true });
    refresh.mockReset();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    service = {
      getByAssetIdAndType: vi.fn().mockReturnValue(of([job])),
      getAttachments: vi.fn().mockReturnValue(of([])),
      update: vi.fn().mockImplementation((_id, draft) => of({ ...job, ...draft })),
      uploadAttachments: vi.fn(),
      getAttachmentDownloadUrl: vi.fn().mockReturnValue('/attachment'),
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
              of({ id: 1, equipment_code: 'A1', category: { name: categoryName }, brand: {}, buildings: [] }),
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

  function chooseDate(value: string): void {
    const input = fixture.nativeElement.querySelector('#om-selected-date') as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  }

  it('saves and reloads the actual results for the matched machine', () => {
    categoryName = 'เครื่องกำเนิดไฟฟ้า';
    fixture.destroy();
    fixture = TestBed.createComponent(OmPhoneForm);
    fixture.detectChanges();
    const checklist = fixture.nativeElement.querySelector('app-om-checklist') as HTMLElement;
    expect(checklist.textContent).toContain('FO-BGM-MAN-07');
    expect(checklist.textContent).toContain('สตาร์ทเครื่องกำเนิดไฟฟ้า 30 นาที');
    const status = checklist.querySelector('select') as HTMLSelectElement;
    const value = checklist.querySelector('input') as HTMLInputElement;
    const remarks = checklist.querySelector('textarea') as HTMLTextAreaElement;
    expect(status.value).toBe('');
    expect(value.value).toBe('');
    status.value = 'abnormal';
    status.dispatchEvent(new Event('change'));
    value.value = '1200 RPM';
    value.dispatchEvent(new Event('input'));
    remarks.value = 'ต้องตรวจซ่อม';
    remarks.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    completion()['workCompletionForm'].patchValue({ workDetails: 'ตรวจแล้ว' });
    button('บันทึกการปฏิบัติงาน').click();
    fixture.detectChanges();
    const draft = service.update.mock.calls.at(-1)?.[1];
    expect(draft.omChecklist.formCode).toBe('FO-BGM-MAN-07');
    expect(draft.omChecklist.items[0]).toEqual(expect.objectContaining({
      status: 'abnormal', measuredValue: '1200 RPM', remarks: 'ต้องตรวจซ่อม',
    }));
    expect(fixture.componentInstance['omChecklist']?.hasUnsavedChanges()).toBe(false);
    service.getByAssetIdAndType.mockReturnValue(of([{ ...job, omChecklist: draft.omChecklist }]));
    fixture.destroy();
    fixture = TestBed.createComponent(OmPhoneForm);
    fixture.detectChanges();
    expect((fixture.nativeElement.querySelector('app-om-checklist select') as HTMLSelectElement).value).toBe('abnormal');
    expect((fixture.nativeElement.querySelector('app-om-checklist input') as HTMLInputElement).value).toBe('1200 RPM');
  });

  it('does not guess a checklist for an ambiguous or conflicting category', () => {
    for (const name of ['เครื่องสูบน้ำ', 'ระบบป้องกันฟ้าผ่า', 'ระบบดักไขมัน']) {
      categoryName = name;
      fixture.destroy();
      fixture = TestBed.createComponent(OmPhoneForm);
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('app-om-checklist').textContent)
        .toContain('ไม่มีแบบฟอร์มตรวจเช็คที่จับคู่');
      expect(fixture.nativeElement.querySelector('app-om-checklist select')).toBeNull();
    }
  });

  it('selects distinct workbook forms only for exact equipment category names', () => {
    for (const [name, code] of [
      ['เครื่องสูบน้ำแบบจุ่ม', '05'],
      ['ปั้มจุ่ม', '05'],
      ['กังหันตีน้ำ', '06'],
      ['เครื่องกำเนิดไฟฟ้า', '07'],
      ['ระบบไฟฟ้า (MDB, EMDB, DB, EDB)', '09'],
      ['ตู้ไฟฟ้า', '09'],
      ['ระบบแจ้งเหตุเพลิงไหม้', '10'],
      ['แจ้งเหตุเพลิงไหม้', '10'],
      ['ปั้มส่งน้ำ', '11'],
      ['เครื่องสูบน้ำเสริมแรงดัน', '12'],
      ['เครื่องสูบน้ำระบายน้ำ (ไฟฟ้า)', '13'],
      ['สูบน้ำระบบไฟฟ้า', '13'],
      ['เครื่องสูบน้ำระบายน้ำ (เครื่องยนต์ดีเซล)', '14'],
      ['สูบน้ำระบบเครื่องยนต์', '14'],
      ['เครื่องสูบน้ำรดน้ำต้นไม้', '15'],
      ['สปริงเกอร์', '15'],
      ['เครื่องสูบน้ำดับเพลิง', '16'],
      ['ดับเพลิงชะลอน้ำ', '16'],
      ['เครื่องสูบน้ำรักษาแรงดัน', '17'],
      ['เครื่องเติมอากาศ', '18'],
    ]) {
      categoryName = name;
      fixture.destroy();
      fixture = TestBed.createComponent(OmPhoneForm);
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('app-om-checklist').textContent)
        .toContain(`FO-BGM-MAN-${code}`);
    }
  });

  it('shows saved checklist results read-only after a job is closed', () => {
    categoryName = 'เครื่องกำเนิดไฟฟ้า';
    service.getByAssetIdAndType.mockReturnValue(of([{
      ...job,
      isCompleted: true,
      omChecklist: {
        formCode: 'FO-BGM-MAN-07', formName: 'เครื่องกำเนิดไฟฟ้า',
        items: [{ id: '1.1', group: 'ทั่วไป', title: 'ตรวจรอบ', criteria: '1500 RPM',
          status: 'normal', measuredValue: '1500 RPM', remarks: '' }],
      },
    }]));
    fixture.destroy();
    fixture = TestBed.createComponent(OmPhoneForm);
    fixture.detectChanges();
    expect((fixture.nativeElement.querySelector('app-om-checklist select') as HTMLSelectElement).disabled).toBe(true);
    expect((fixture.nativeElement.querySelector('app-om-checklist input') as HTMLInputElement).value).toBe('1500 RPM');
  });

  it('keeps checklist results separate between jobs on the same machine', () => {
    categoryName = 'เครื่องกำเนิดไฟฟ้า';
    const second = { ...job, id: 6, details: 'งานที่สอง' };
    service.getByAssetIdAndType.mockReturnValue(of([job, second]));
    service.update.mockImplementation((id, draft) => of({ ...job, ...draft, id }));
    fixture.destroy();
    fixture = TestBed.createComponent(OmPhoneForm);
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.pm-job') as HTMLButtonElement).click();
    fixture.detectChanges();
    const firstStatus = fixture.nativeElement.querySelector('app-om-checklist select') as HTMLSelectElement;
    firstStatus.value = 'abnormal';
    firstStatus.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    completion()['workCompletionForm'].patchValue({ workDetails: 'ตรวจแล้ว' });
    button('บันทึกการปฏิบัติงาน').click();
    fixture.detectChanges();
    button('กลับไปรายการงาน OM').click();
    fixture.detectChanges();
    (fixture.nativeElement.querySelectorAll('.pm-job')[1] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect((fixture.nativeElement.querySelector('app-om-checklist select') as HTMLSelectElement).value).toBe('');
  });

  it('warns before discarding an unsaved checklist', () => {
    categoryName = 'เครื่องกำเนิดไฟฟ้า';
    fixture.destroy();
    fixture = TestBed.createComponent(OmPhoneForm);
    fixture.detectChanges();
    const status = fixture.nativeElement.querySelector('app-om-checklist select') as HTMLSelectElement;
    status.value = 'normal';
    status.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    vi.mocked(window.confirm).mockReturnValue(false);
    const originalDate = (fixture.nativeElement.querySelector('#om-selected-date') as HTMLInputElement).value;
    chooseDate('2026-03-02');
    expect((fixture.nativeElement.querySelector('#om-selected-date') as HTMLInputElement).value).toBe(originalDate);
    expect(fixture.nativeElement.querySelector('app-om-checklist select').value).toBe('normal');
  });

  it('captures current GPS when closing OM', () => {
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true, value: { getCurrentPosition: (success: PositionCallback) => success({
        coords: { latitude: 13, longitude: 100, accuracy: 1, altitude: null,
          altitudeAccuracy: null, heading: null, speed: null, toJSON: () => ({}) },
        timestamp: Date.now(), toJSON: () => ({}),
      }) },
    });
    completion()['workCompletionForm'].patchValue({ workDetails: 'ตรวจแล้ว' });
    button('ปิดงาน').click();
    fixture.detectChanges();
    expect(service.update).toHaveBeenCalledWith(5, expect.objectContaining({
      latitude: 13, longitude: 100, isCompleted: true, workLog: expect.stringContaining('ตรวจแล้ว'),
    }));
  });

  it('saves OM work without coordinates when GPS times out', () => {
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true, value: { getCurrentPosition: (_success: PositionCallback, error: PositionErrorCallback) =>
        error({ code: 3, message: 'timeout', PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 }) },
    });
    completion()['workCompletionForm'].patchValue({ workDetails: 'ตรวจแล้ว' });
    button('บันทึกการปฏิบัติงาน').click();
    fixture.detectChanges();
    expect(service.update.mock.calls[0][1]).not.toHaveProperty('latitude');
    expect(fixture.nativeElement.textContent).toContain('ขอพิกัดใช้เวลานานเกินไป');
    expect(fixture.nativeElement.textContent).toContain('ไม่สามารถบันทึกพิกัด GPS ปัจจุบันได้');
  });

  it('only allows administrators to close OM on mobile but still allows saving work', () => {
    currentUser.set({ id: 2, username: 'tech', fullName: 'Tech', role: 'Technician', isActive: true });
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
    completion()['workCompletionForm'].patchValue({ workDetails: 'ตรวจแล้ว' });
    service.update.mockReturnValueOnce(throwError(() => ({ status: 403, error: { error: 'ไม่มีสิทธิ์ปิดงาน' } })));
    button('ปิดงาน').click();
    fixture.detectChanges();
    expect(refresh).toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('ไม่มีสิทธิ์ปิดงาน');
  });

  it('preserves the selected OM date on login and warns about unsaved work', () => {
    const chosenJob = { ...job, serviceDate: new Date(2026, 2, 2, 10).toISOString() };
    service.getByAssetIdAndType.mockReturnValue(of([chosenJob]));
    chooseDate('2026-03-02');
    currentUser.set({ id: 2, username: 'tech', fullName: 'Tech', role: 'Technician', isActive: true });
    fixture.detectChanges();
    completion()['workCompletionForm'].markAsDirty();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    vi.mocked(window.confirm).mockReturnValue(false);
    button('เข้าสู่ระบบด้วยบัญชี Administrator').click();
    expect(navigate).not.toHaveBeenCalled();
    vi.mocked(window.confirm).mockReturnValue(true);
    button('เข้าสู่ระบบด้วยบัญชี Administrator').click();
    expect(navigate).toHaveBeenCalledWith(['/login'], {
      queryParams: { returnUrl: '/om-phone-frm?equipmentCode=A1&date=2026-03-02' },
      state: { equipmentCode: 'A1', equipmentGps: null },
    });
  });

  it('restores a valid selected OM date after login', () => {
    const params = TestBed.inject(ActivatedRoute).snapshot.queryParamMap;
    vi.spyOn(params, 'get').mockImplementation((name) =>
      name === 'equipmentCode' ? 'A1' : name === 'date' ? '2026-03-02' : null,
    );
    service.getByAssetIdAndType.mockReturnValue(of([
      { ...job, serviceDate: new Date(2026, 2, 2, 10).toISOString() },
    ]));
    fixture = TestBed.createComponent(OmPhoneForm);
    fixture.detectChanges();
    expect((fixture.nativeElement.querySelector('#om-selected-date') as HTMLInputElement).value).toBe('2026-03-02');
    expect(fixture.componentInstance['selectedOMJob']()).not.toBeNull();
  });

  it('defaults to the local current date and loads the job for a selected local date', () => {
    const dateInput = fixture.nativeElement.querySelector('#om-selected-date') as HTMLInputElement;
    const today = new Date();
    const todayLabel = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    expect(dateInput.value).toBe(todayLabel);
    const selectedJob = {
      ...job,
      id: 8,
      serviceDate: new Date(2026, 2, 2, 0, 30).toISOString(),
      details: 'งานวันที่เลือก',
    };
    service.getByAssetIdAndType.mockReturnValue(of([job, selectedJob]));
    chooseDate('2026-03-02');

    expect(service.getByAssetIdAndType).toHaveBeenLastCalledWith(1, 'OM');
    expect(fixture.nativeElement.textContent).toContain('งานวันที่เลือก');
    expect(fixture.componentInstance['selectedOMJob']()?.id).toBe(8);
  });

  it('shows all jobs on the selected date and lets the user work on each job', () => {
    const date = '2026-03-02';
    const first = { ...job, id: 6, serviceDate: new Date(2026, 2, 2, 8).toISOString(), details: 'งานแรก' };
    const second = { ...job, id: 7, serviceDate: new Date(2026, 2, 2, 10).toISOString(), details: 'งานที่สอง' };
    service.getByAssetIdAndType.mockReturnValue(of([first, second]));
    service.update.mockImplementation((id, draft) => of({ ...second, ...draft, id }));
    chooseDate(date);
    const jobs = fixture.nativeElement.querySelectorAll('.pm-job') as NodeListOf<HTMLButtonElement>;
    expect(jobs).toHaveLength(2);
    jobs[1].click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('งานที่สอง');
    expect(completion().record.id).toBe(7);
    completion()['workCompletionForm'].patchValue({ workDetails: 'ตรวจแล้ว' });
    button('บันทึกการปฏิบัติงาน').click();
    expect(service.update.mock.calls[0][0]).toBe(7);
    button('กลับไปรายการงาน OM').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.pm-job')).toHaveLength(2);
  });

  it('does not show attachments from a previously selected date', () => {
    const firstAttachments = new Subject<{ id: number; fileName: string; fileType: string }[]>();
    const secondAttachments = new Subject<{ id: number; fileName: string; fileType: string }[]>();
    service.getAttachments.mockReturnValueOnce(firstAttachments).mockReturnValueOnce(secondAttachments);
    fixture = TestBed.createComponent(OmPhoneForm);
    fixture.detectChanges();
    service.getByAssetIdAndType.mockReturnValue(of([
      { ...job, id: 8, serviceDate: new Date(2026, 2, 2, 10).toISOString() },
    ]));
    chooseDate('2026-03-02');
    secondAttachments.next([{ id: 8, fileName: 'new.jpg', fileType: 'image/jpeg' }]);
    firstAttachments.next([{ id: 7, fileName: 'old.jpg', fileType: 'image/jpeg' }]);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('new.jpg');
    expect(fixture.nativeElement.textContent).not.toContain('old.jpg');
  });

  it('allows another date after no job or a load error', () => {
    service.getByAssetIdAndType.mockReturnValue(of([]));
    chooseDate('2026-03-02');
    expect(fixture.nativeElement.textContent).toContain('ไม่มีงาน OM ในวันที่เลือก');
    expect(fixture.nativeElement.querySelector('#om-selected-date')).not.toBeNull();

    service.getByAssetIdAndType.mockReturnValue(throwError(() => ({ error: { error: 'โหลดไม่สำเร็จ' } })));
    chooseDate('2026-03-03');
    expect(fixture.nativeElement.textContent).toContain('โหลดไม่สำเร็จ');
    service.getByAssetIdAndType.mockReturnValue(of([]));
    button('ลองอีกครั้ง').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('ไม่มีงาน OM ในวันที่เลือก');
  });

  it('does not replace the selected date with an earlier pending response', () => {
    const first = new Subject<typeof job[]>();
    const second = new Subject<typeof job[]>();
    service.getByAssetIdAndType.mockReturnValueOnce(first).mockReturnValueOnce(second);
    chooseDate('2026-03-02');
    chooseDate('2026-03-03');
    second.next([{ ...job, id: 7, serviceDate: new Date(2026, 2, 3, 10).toISOString(), details: 'วันที่สาม' }]);
    first.next([{ ...job, id: 6, serviceDate: new Date(2026, 2, 2, 10).toISOString(), details: 'วันที่สอง' }]);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('วันที่สาม');
    expect(fixture.nativeElement.textContent).not.toContain('วันที่สอง');
  });

  it('keeps unsaved work when the user cancels changing the date', () => {
    const oldDate = (fixture.nativeElement.querySelector('#om-selected-date') as HTMLInputElement).value;
    completion()['workCompletionForm'].patchValue({ workDetails: 'ยังไม่บันทึก' });
    completion()['workCompletionForm'].markAsDirty();
    vi.mocked(window.confirm).mockReturnValue(false);
    const calls = service.getByAssetIdAndType.mock.calls.length;
    chooseDate('2026-03-02');
    expect((fixture.nativeElement.querySelector('#om-selected-date') as HTMLInputElement).value).toBe(oldDate);
    expect(completion()['workCompletionForm'].value.workDetails).toBe('ยังไม่บันทึก');
    expect(service.getByAssetIdAndType).toHaveBeenCalledTimes(calls);
  });

  it('prompts before leaving a job with unsaved media for the job list', () => {
    service.getByAssetIdAndType.mockReturnValue(of([
      { ...job, id: 6, serviceDate: new Date(2026, 2, 2, 8).toISOString() },
      { ...job, id: 7, serviceDate: new Date(2026, 2, 2, 10).toISOString() },
    ]));
    chooseDate('2026-03-02');
    (fixture.nativeElement.querySelector('.pm-job') as HTMLButtonElement).click();
    fixture.detectChanges();
    const file = new File(['a'], 'a.jpg', { type: 'image/jpeg' });
    completion()['mediaItems'].set([{ id: 'a', file, type: 'image', preview: '' }]);
    vi.mocked(window.confirm).mockReturnValue(false);
    button('กลับไปรายการงาน OM').click();
    fixture.detectChanges();
    expect(completion().record.id).toBe(6);
    expect(completion()['mediaItems']()).toHaveLength(1);
    vi.mocked(window.confirm).mockReturnValue(true);
    button('กลับไปรายการงาน OM').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.pm-job')).toHaveLength(2);
  });

  it('closes the job and saves the work details and completion time', () => {
    completion()['workCompletionForm'].setValue({
      workDetails: 'เปลี่ยนอะไหล่',
      machineStatus: 'adjustment',
    });
    const before = Date.now();
    button('ปิดงาน').click();
    fixture.detectChanges();

    expect(service.update).toHaveBeenCalledOnce();
    const [id, draft] = service.update.mock.calls[0];
    expect(id).toBe(job.id);
    expect(draft.isCompleted).toBe(true);
    expect(Date.parse(draft.completedAt)).toBeGreaterThanOrEqual(before);
    expect(Date.parse(draft.completedAt)).toBeLessThanOrEqual(Date.now());
    expect(draft).not.toHaveProperty('details');
    expect(draft.workLog).toBe('สถานะเครื่องจักร: มีปรับแต่ง\nรายละเอียดการปฏิบัติงาน: เปลี่ยนอะไหล่');
    expect(fixture.nativeElement.textContent).toContain('ปิดงานแล้ว');
    expect(fixture.nativeElement.textContent).toContain('ปิดงาน OM เรียบร้อยแล้ว');
    expect(completion()['workCompletionForm'].disabled).toBe(true);
    expect(
      Array.from(fixture.nativeElement.querySelectorAll('button')).some(
        (element) => (element as HTMLButtonElement).textContent?.trim() === 'ปิดงาน',
      ),
    ).toBe(false);
  });

  it('displays a completed job and its attachments without allowing changes', () => {
    service.getByAssetIdAndType.mockReturnValue(
      of([{ ...job, latitude: 0, longitude: 100, isCompleted: true, workLog: 'สถานะเครื่องจักร: ปกติ\nรายละเอียดการปฏิบัติงาน: เสร็จแล้ว' }]),
    );
    service.getAttachments.mockReturnValue(
      of([{ id: 7, fileName: 'a.jpg', fileType: 'image/jpeg' }]),
    );
    fixture = TestBed.createComponent(OmPhoneForm);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('textarea').value).toBe('เสร็จแล้ว');
    expect(fixture.nativeElement.querySelector('textarea').disabled).toBe(true);
    expect(fixture.nativeElement.querySelector('select').disabled).toBe(true);
    expect(fixture.nativeElement.querySelector('img')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('input[type="file"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('.remove-media-button')).toBeNull();
    expect(fixture.nativeElement.querySelector('button[type="submit"]')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('พิกัดที่บันทึก: 0.000000, 100.000000');
    expect(fixture.nativeElement.textContent).not.toContain('บันทึกพิกัด GPS');

    completion()['saveWorkCompletion']();
    completion()['deleteSavedAttachment'](7);
    expect(service.update).not.toHaveBeenCalled();
    expect(service.uploadAttachments).not.toHaveBeenCalled();
    expect(service.deleteAttachment).not.toHaveBeenCalled();
  });

  it('still opens a saved OM image in the shared lightbox', () => {
    service.getAttachments.mockReturnValue(
      of([{ id: 7, fileName: 'a.jpg', fileType: 'image/jpeg' }]),
    );
    fixture = TestBed.createComponent(OmPhoneForm);
    fixture.detectChanges();
    const preview = fixture.nativeElement.querySelector('[aria-label="ดูรูป a.jpg"]') as HTMLButtonElement;
    preview.click();
    fixture.detectChanges();
    const dialog = fixture.nativeElement.querySelector('.image-lightbox') as HTMLElement;
    expect(dialog.querySelector('img')?.getAttribute('src')).toBe('/attachment');
    (dialog.querySelector('[aria-label="ปิด"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.image-lightbox')).toBeNull();
  });

  it('saves without closing when using the normal save button', () => {
    completion()['workCompletionForm'].patchValue({ workDetails: 'ตรวจแล้ว' });
    button('บันทึกการปฏิบัติงาน').click();
    expect(service.update.mock.calls[0][1]).not.toHaveProperty('isCompleted');
    expect(service.update.mock.calls[0][1]).not.toHaveProperty('completedAt');
  });

  it('loads the saved work log for editing and replaces it without changing job details', () => {
    service.getByAssetIdAndType.mockReturnValue(
      of([{ ...job, workLog: 'สถานะเครื่องจักร: ใช้งานไม่ได้\nรายละเอียดการปฏิบัติงาน: ผลเดิม\nบรรทัดที่สอง' }]),
    );
    fixture = TestBed.createComponent(OmPhoneForm);
    fixture.detectChanges();

    const form = completion()['workCompletionForm'];
    expect(form.getRawValue()).toEqual({
      workDetails: 'ผลเดิม\nบรรทัดที่สอง',
      machineStatus: 'not-working',
    });
    expect(fixture.nativeElement.textContent).toContain('ตรวจเครื่อง');
    expect(fixture.nativeElement.querySelector('[formControlName="details"]')).toBeNull();

    form.setValue({ workDetails: 'ผลใหม่', machineStatus: 'normal' });
    button('บันทึกการปฏิบัติงาน').click();
    const draft = service.update.mock.calls[0][1];
    expect(draft).not.toHaveProperty('details');
    expect(draft.workLog).toBe('สถานะเครื่องจักร: ปกติ\nรายละเอียดการปฏิบัติงาน: ผลใหม่');
    expect(form.getRawValue()).toEqual({ workDetails: 'ผลใหม่', machineStatus: 'normal' });
    expect(fixture.componentInstance['selectedOMJob']()?.details).toBe(job.details);
  });

  it('loads an existing plain-text work log without discarding it', () => {
    service.getByAssetIdAndType.mockReturnValue(of([{ ...job, workLog: 'ผลการตรวจเดิม' }]));
    fixture = TestBed.createComponent(OmPhoneForm);
    fixture.detectChanges();
    expect(completion()['workCompletionForm'].getRawValue()).toEqual({
      workDetails: 'ผลการตรวจเดิม',
      machineStatus: 'normal',
    });
  });

  it('does not close when required work details are missing', () => {
    button('ปิดงาน').click();
    expect(service.update).not.toHaveBeenCalled();
  });

  it('waits for selected files to finish loading before closing', () => {
    completion()['workCompletionForm'].patchValue({ workDetails: 'ตรวจแล้ว' });
    completion()['pendingMediaReads'].set(1);
    fixture.detectChanges();

    expect(button('ปิดงาน').disabled).toBe(true);
    completion()['saveWorkCompletion'](true);
    expect(service.update).not.toHaveBeenCalled();
    expect(window.confirm).not.toHaveBeenCalled();
  });

  it('does not save or upload when the user cancels closing the job', () => {
    vi.mocked(window.confirm).mockReturnValue(false);
    completion()['workCompletionForm'].patchValue({ workDetails: 'ตรวจแล้ว' });
    const file = new File(['a'], 'a.jpg', { type: 'image/jpeg' });
    completion()['mediaItems'].set([{ id: 'a', file, type: 'image', preview: '' }]);

    button('ปิดงาน').click();

    expect(window.confirm).toHaveBeenCalledWith('ยืนยันการปิดงาน OM?');
    expect(service.update).not.toHaveBeenCalled();
    expect(service.uploadAttachments).not.toHaveBeenCalled();
    expect(completion()['workCompletionForm'].value.workDetails).toBe('ตรวจแล้ว');
    expect(completion()['mediaItems']()).toHaveLength(1);
  });

  it('keeps the normal save even if an attachment upload fails', () => {
    completion()['workCompletionForm'].patchValue({ workDetails: 'ตรวจแล้ว' });
    const file = new File(['a'], 'a.jpg', { type: 'image/jpeg' });
    completion()['mediaItems'].set([{ id: 'a', file, type: 'image', preview: '' }]);
    service.uploadAttachments.mockReturnValue(
      throwError(() => ({ error: { error: 'อัปโหลดไม่สำเร็จ' } })),
    );

    button('บันทึกการปฏิบัติงาน').click();
    fixture.detectChanges();
    expect(service.update).toHaveBeenCalledOnce();
    expect(service.update.mock.calls[0][1].workLog).toContain('ตรวจแล้ว');
    expect(fixture.nativeElement.textContent).toContain('บันทึกการปฏิบัติงาน OM เรียบร้อยแล้ว');
    expect(fixture.nativeElement.textContent).toContain('อัปโหลดไม่สำเร็จ');
    expect(completion()['mediaItems']()).toHaveLength(1);
  });

  it('keeps failed attachments and does not close until uploads succeed', () => {
    completion()['workCompletionForm'].patchValue({ workDetails: 'ตรวจแล้ว' });
    const uploaded = new File(['a'], 'a.jpg', { type: 'image/jpeg' });
    const failed = new File(['b'], 'b.jpg', { type: 'image/jpeg' });
    completion()['mediaItems'].set([
      { id: 'a', file: uploaded, type: 'image', preview: '' },
      { id: 'b', file: failed, type: 'image', preview: '' },
    ]);
    service.uploadAttachments.mockReturnValue(
      of({
        uploaded: [{ id: 7, fileName: 'a.jpg', fileType: 'image/jpeg' }],
        failed: ['b.jpg'],
      }),
    );

    button('ปิดงาน').click();
    fixture.detectChanges();
    expect(service.update).not.toHaveBeenCalled();
    expect(
      completion()
        ['mediaItems']()
        .map((item) => item.file.name),
    ).toEqual(['b.jpg']);
    expect(fixture.nativeElement.textContent).toContain('อัปโหลดไฟล์ไม่สำเร็จ: b.jpg');

    service.uploadAttachments.mockReturnValue(
      of({ uploaded: [{ id: 8, fileName: 'b.jpg', fileType: 'image/jpeg' }], failed: [] }),
    );
    button('ปิดงาน').click();
    expect(service.uploadAttachments.mock.calls[1][1]).toEqual([failed]);
    expect(service.update.mock.calls[0][1].isCompleted).toBe(true);
  });

  it('shows a save error without losing the form', () => {
    completion()['workCompletionForm'].patchValue({ workDetails: 'ตรวจแล้ว' });
    service.update.mockReturnValue(throwError(() => ({ error: { error: 'บันทึกไม่สำเร็จ' } })));
    button('ปิดงาน').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('บันทึกไม่สำเร็จ');
    expect(completion()['workCompletionForm'].value.workDetails).toBe('ตรวจแล้ว');
    expect(button('ปิดงาน').disabled).toBe(false);
  });

  it.each([
    [29.99, false],
    [30, false],
    [30.01, true],
  ])('shows current GPS and warns only beyond 30 metres (%s)', (distance, warn) => {
    const latitude = (distance / 6371000) * (180 / Math.PI);
    const getCurrentPosition = vi.fn((success: PositionCallback) =>
      success({ coords: { latitude, longitude: 0 } } as GeolocationPosition),
    );
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true, value: { getCurrentPosition },
    });
    history.replaceState({ equipmentCode: 'A1', equipmentGps: { latitude: 13, longitude: 100 } }, '');
    fixture = TestBed.createComponent(OmPhoneForm);
    fixture.componentInstance['asset'].update((asset) =>
      asset ? { ...asset, latitude: 0, longitude: 0 } : asset,
    );
    fixture.detectChanges();
    const gpsCard = fixture.nativeElement.querySelector('.gps-card') as HTMLElement;
    expect(gpsCard.textContent).toContain(`${latitude.toFixed(6)}, 0.000000`);
    expect(gpsCard.textContent?.includes('พิกัดการทำงานไม่อยู่ในระยะของเครื่องจักร')).toBe(warn);
    expect(gpsCard.textContent).not.toContain('พิกัดจากหน้าเครื่องจักร');
    expect(gpsCard.textContent).not.toContain('บันทึกพิกัด GPS');
    expect(getCurrentPosition).toHaveBeenCalledWith(
      expect.any(Function), expect.any(Function), expect.objectContaining({ maximumAge: 0 }),
    );
    expect(service.update).not.toHaveBeenCalled();
    if (warn) {
      completion()['workCompletionForm'].patchValue({ workDetails: 'ตรวจแล้ว' });
      button('บันทึกการปฏิบัติงาน').click();
      expect(service.update).toHaveBeenCalledOnce();
    }
  });

  it('reports missing machine coordinates and denied GPS permission without offering GPS saving', () => {
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        getCurrentPosition: (success: PositionCallback) =>
          success({ coords: { latitude: 13, longitude: 100 } } as GeolocationPosition),
      },
    });
    fixture = TestBed.createComponent(OmPhoneForm);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('ไม่พบพิกัดเครื่องจักรที่ใช้เปรียบเทียบ');
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        getCurrentPosition: (_success: PositionCallback, error: PositionErrorCallback) =>
          error({ code: 1 } as GeolocationPositionError),
      },
    });
    fixture = TestBed.createComponent(OmPhoneForm);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('ผู้ใช้ไม่อนุญาตการเข้าถึงตำแหน่ง');
    expect(fixture.nativeElement.textContent).not.toContain('บันทึกพิกัด GPS');
    expect(service.update).not.toHaveBeenCalled();
  });
});
