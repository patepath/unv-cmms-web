import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { Observable, Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { By } from '@angular/platform-browser';
import { ServiceRecord } from '../../interface';
import { AssetService } from '../../services/asset.service';
import { AuthService } from '../../services/auth.service';
import { User } from '../../services/user.service';
import { ServiceRecordService } from '../../services/service-record.service';
import { WorkOrderService } from '../../services/work-order.service';
import { WorkCompletion } from '../work-completion/work-completion';
import { PreventiveMaintenance } from './preventive-maintenance';

describe('PreventiveMaintenance', () => {
  type TestAsset = { id: number; equipment_code: string; location: string; category: { name: string } };
  let fixture: ComponentFixture<PreventiveMaintenance>;
  let component: PreventiveMaintenance;
  const currentUser = signal<User | null>(null);
  const refresh = vi.fn();
  let service: {
    get: ReturnType<typeof vi.fn>;
    getAttachments: ReturnType<typeof vi.fn>;
    getAttachmentDownloadUrl: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    createRepeated: ReturnType<typeof vi.fn>;
    uploadAttachments: ReturnType<typeof vi.fn>;
    deleteAttachment: ReturnType<typeof vi.fn>;
  };
  const serviceDate = new Date(2030, 0, 15, 9, 0).toISOString();
  const record = (isCompleted: boolean) => ({
    id: 7,
    assetId: 1,
    recordType: 'PM' as const,
    serviceDate,
    details: 'ตรวจเครื่อง',
    workLog: 'สถานะเครื่องจักร: ปกติ\nรายละเอียดการปฏิบัติงาน: ตรวจแล้ว',
    isCompleted,
    createdAt: serviceDate,
    updatedAt: serviceDate,
  });

  async function setup(
    records: ServiceRecord[],
    assetResponse: Observable<TestAsset[]> = of([]),
  ): Promise<void> {
    currentUser.set({ id: 1, username: 'admin', fullName: 'Admin', role: 'Administrator', isActive: true });
    refresh.mockReset();
    service = {
      get: vi.fn().mockReturnValue(of(records)),
      getAttachments: vi.fn().mockReturnValue(
        of([{ id: 1, fileName: 'photo.jpg', fileType: 'image/jpeg' }]),
      ),
      getAttachmentDownloadUrl: vi.fn().mockReturnValue('/attachment'),
      update: vi.fn().mockImplementation((_id, draft) => of({ ...records[0], ...draft })),
      create: vi.fn(),
      createRepeated: vi.fn(),
      uploadAttachments: vi.fn(),
      deleteAttachment: vi.fn(),
    };
    await TestBed.configureTestingModule({
      imports: [PreventiveMaintenance],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({}) } } },
        { provide: AssetService, useValue: { retrieveAssets: () => assetResponse } },
        { provide: ServiceRecordService, useValue: service },
        { provide: WorkOrderService, useValue: {} },
        { provide: AuthService, useValue: { currentUser, refresh } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(PreventiveMaintenance);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  afterEach(() => vi.restoreAllMocks());

  it('locks the form and hides save for a completed record', async () => {
    await setup([record(true)]);

    component['editRecord'](component['records']()[0]);
    fixture.detectChanges();

    expect(component['planForm'].disabled).toBe(true);
    expect(service.getAttachments).toHaveBeenCalledWith(7);
    expect(fixture.nativeElement.textContent).toContain('ปิดงานแล้ว');
    const workDetails = fixture.nativeElement.querySelector('app-work-completion textarea') as HTMLTextAreaElement;
    expect(workDetails.value).toBe('ตรวจแล้ว');
    expect(workDetails.disabled).toBe(true);
    expect(fixture.nativeElement.querySelector('app-work-completion .media-input')).toBeNull();
    expect(fixture.nativeElement.querySelector('.primary-button[type="submit"]')).toBeNull();

    component['savePlan']();
    expect(service.update).not.toHaveBeenCalled();
  });

  it('keeps details read-only while editing an open record', async () => {
    await setup([record(false)]);

    component['editRecord'](component['records']()[0]);

    expect(component['planForm'].controls.details.disabled).toBe(true);
    expect(component['planForm'].controls.repeatInterval.disabled).toBe(true);
    expect(component['planForm'].enabled).toBe(true);
  });

  it('loads the matched checklist after assets arrive and saves results for reopening', async () => {
    const assets = new Subject<TestAsset[]>();
    await setup([record(false)], assets);
    component['editRecord'](component['records']()[0]);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('กำลังโหลดข้อมูลเครื่องจักรสำหรับรายการตรวจเช็ค');
    expect(fixture.nativeElement.querySelector('app-pm-checklist')).toBeNull();
    assets.next([{ id: 1, equipment_code: 'GEN-01', location: 'ห้องเครื่อง', category: { name: 'เครื่องกำเนิดไฟฟ้า' } }]);
    fixture.detectChanges();
    const checklist = fixture.nativeElement.querySelector('app-pm-checklist') as HTMLElement;
    expect(checklist.textContent).toContain('FO-BGM-MAN-07');
    expect(checklist.textContent).toContain('บันทึกการแก้ไข');
    const status = checklist.querySelector('select') as HTMLSelectElement;
    const measured = checklist.querySelector('input') as HTMLInputElement;
    const remarks = checklist.querySelector('textarea') as HTMLTextAreaElement;
    expect(status.value).toBe('');
    status.value = 'abnormal';
    status.dispatchEvent(new Event('change'));
    measured.value = '1200 RPM';
    measured.dispatchEvent(new Event('input'));
    remarks.value = 'ตรวจซ่อม';
    remarks.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    component['savePlan']();
    fixture.detectChanges();
    expect(service.update).toHaveBeenCalledWith(7, expect.objectContaining({
      pmChecklist: expect.objectContaining({
        formCode: 'FO-BGM-MAN-07',
        items: expect.arrayContaining([expect.objectContaining({
          status: 'abnormal', measuredValue: '1200 RPM', remarks: 'ตรวจซ่อม',
        })]),
      }),
    }));
    component['editRecord'](component['records']()[0]);
    fixture.detectChanges();
    expect((fixture.nativeElement.querySelector('app-pm-checklist select') as HTMLSelectElement).value).toBe('abnormal');
    expect((fixture.nativeElement.querySelector('app-pm-checklist input') as HTMLInputElement).value).toBe('1200 RPM');
  });

  it('saves checklist results together with changed work details', async () => {
    await setup([record(false)], of([
      { id: 1, equipment_code: 'GEN-01', location: '', category: { name: 'เครื่องกำเนิดไฟฟ้า' } },
    ]));
    component['editRecord'](component['records']()[0]);
    fixture.detectChanges();
    const status = fixture.nativeElement.querySelector('app-pm-checklist select') as HTMLSelectElement;
    status.value = 'normal';
    status.dispatchEvent(new Event('change'));
    const details = fixture.nativeElement.querySelector('app-work-completion textarea') as HTMLTextAreaElement;
    details.value = 'ตรวจเพิ่มเติม';
    details.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    component['savePlan']();
    expect(service.update).toHaveBeenCalledWith(7, expect.objectContaining({
      workLog: expect.stringContaining('ตรวจเพิ่มเติม'),
      pmChecklist: expect.objectContaining({ formCode: 'FO-BGM-MAN-07' }),
    }));
  });

  it('warns before discarding a checklist and before closing the job', async () => {
    await setup([record(false)], of([
      { id: 1, equipment_code: 'GEN-01', location: '', category: { name: 'เครื่องกำเนิดไฟฟ้า' } },
    ]));
    component['editRecord'](component['records']()[0]);
    fixture.detectChanges();
    const status = fixture.nativeElement.querySelector('app-pm-checklist select') as HTMLSelectElement;
    status.value = 'normal';
    status.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    expect(component.canDeactivate()).toBe(false);
    component['closeRecord'](component['records']()[0], undefined, true);
    expect(window.confirm).toHaveBeenLastCalledWith('ยืนยันการปิดงาน PM? การแก้ไขที่ยังไม่บันทึกจะสูญหาย');
    expect(service.update).not.toHaveBeenCalled();
  });

  it('prevents assigning inspection results to a different machine', async () => {
    await setup([record(false)], of([
      { id: 1, equipment_code: 'GEN-01', location: '', category: { name: 'เครื่องกำเนิดไฟฟ้า' } },
      { id: 2, equipment_code: 'PUMP-01', location: '', category: { name: 'ปั้มส่งน้ำ' } },
    ]));
    component['editRecord'](component['records']()[0]);
    fixture.detectChanges();
    const status = fixture.nativeElement.querySelector('app-pm-checklist select') as HTMLSelectElement;
    status.value = 'normal';
    status.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    component['planForm'].controls.assetId.setValue(2);
    component['savePlan']();
    fixture.detectChanges();
    expect(service.update).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('ไม่สามารถเปลี่ยนเครื่องจักรขณะมีผลตรวจเช็คได้');
    component['planForm'].controls.assetId.setValue(1);
    component['savePlan']();
    fixture.detectChanges();
    component['editRecord'](component['records']()[0]);
    fixture.detectChanges();
    component['planForm'].controls.assetId.setValue(2);
    service.update.mockClear();
    component['savePlan']();
    expect(service.update).not.toHaveBeenCalled();
  });

  it('displays saved results read-only for a closed job even if the asset cannot be loaded', async () => {
    const pmChecklist = {
      formCode: 'FO-BGM-MAN-07', formName: 'เครื่องกำเนิดไฟฟ้า',
      items: [{ id: '1.1', group: 'ทั่วไป', title: 'ตรวจรอบ', criteria: '1500 RPM',
        status: 'normal' as const, measuredValue: '1500 RPM', remarks: '' }],
    };
    await setup([{ ...record(true), pmChecklist }], throwError(() => ({ error: { error: 'โหลดเครื่องจักรไม่สำเร็จ' } })));
    component['editRecord'](component['records']()[0]);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('FO-BGM-MAN-07');
    expect((fixture.nativeElement.querySelector('app-pm-checklist select') as HTMLSelectElement).disabled).toBe(true);
    expect((fixture.nativeElement.querySelector('app-pm-checklist input') as HTMLInputElement).value).toBe('1500 RPM');
    expect(fixture.nativeElement.textContent).toContain('โหลดเครื่องจักรไม่สำเร็จ');
  });

  it('opens the work section after creating a single PM job', async () => {
    await setup([]);
    service.create.mockReturnValue(of(record(false)));
    component['openForm']();
    component['planForm'].patchValue({ assetId: 1, details: 'ตรวจเครื่อง' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('บันทึกงาน PM ก่อนเพื่อเพิ่มรายการตรวจเช็ค');
    component['savePlan']();
    fixture.detectChanges();
    expect(fixture.debugElement.query(By.directive(WorkCompletion))).not.toBeNull();
    expect(service.getAttachments).toHaveBeenCalledWith(7);
    expect(component['planForm'].controls.details.disabled).toBe(true);
  });

  it('preserves repeated PM creation and closes the creation dialog', async () => {
    await setup([]);
    const repeated = [record(false), { ...record(false), id: 8 }];
    service.createRepeated.mockReturnValue(of(repeated));
    component['openForm']('2030-01-15');
    component['planForm'].patchValue({
      assetId: 1, details: 'ตรวจเครื่อง', repeatInterval: 'daily', repeatEndDate: '2030-01-16',
    });
    component['savePlan']();
    fixture.detectChanges();
    expect(service.createRepeated).toHaveBeenCalledWith(expect.objectContaining({
      repeatInterval: 'daily',
    }));
    expect(component['records']()).toHaveLength(2);
    expect(fixture.nativeElement.querySelector('#pm-plan-form')).toBeNull();
  });

  it('previews existing and new media and saves work details with plan changes', async () => {
    await setup([record(false)]);
    service.getAttachments.mockReturnValue(of([
      { id: 1, fileName: 'photo.jpg', fileType: 'image/jpeg' },
      { id: 2, fileName: 'clip.mp4', fileType: 'video/mp4' },
      { id: 3, fileName: 'manual.pdf', fileType: 'application/pdf' },
    ]));
    service.uploadAttachments.mockReturnValue(of({
      uploaded: [
        { id: 4, fileName: 'new.jpg', fileType: 'image/jpeg' },
        { id: 5, fileName: 'new.mp4', fileType: 'video/mp4' },
      ],
      failed: [],
    }));
    component['editRecord'](component['records']()[0]);
    fixture.detectChanges();
    const section = fixture.nativeElement.querySelector('.work-completion-section') as HTMLElement;
    expect(section.parentElement?.querySelector('.field-hint')).not.toBeNull();
    expect(section.parentElement?.querySelector('textarea[formControlName="details"]')).not.toBeNull();
    expect(section.querySelector('img[src="/attachment"]')).not.toBeNull();
    expect(section.querySelector('video[src="/attachment"]')).not.toBeNull();
    expect(section.querySelector('a[href="/attachment"]')).not.toBeNull();
    expect(section.querySelector('button[type="submit"]')).toBeNull();
    (section.querySelector('[aria-label="ดูรูป photo.jpg"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.image-lightbox')).not.toBeNull();
    (fixture.nativeElement.querySelector('.image-lightbox [aria-label="ซูมเข้า"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.lightbox-zoom-label').textContent).toContain('125%');
    (fixture.nativeElement.querySelector('.image-lightbox [aria-label="ปิด"]') as HTMLButtonElement).click();

    const image = new File(['image'], 'new.jpg', { type: 'image/jpeg' });
    const video = new File(['video'], 'new.mp4', { type: 'video/mp4' });
    const input = section.querySelector('.media-input') as HTMLInputElement;
    Object.defineProperty(input, 'files', { configurable: true, value: [image, video] });
    input.dispatchEvent(new Event('change'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(section.querySelectorAll('.media-gallery .media-item')).toHaveLength(5);
    });
    expect(section.querySelectorAll('video')).toHaveLength(2);
    (section.querySelector('[aria-label="ดูรูปภาพตัวอย่าง"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.image-lightbox')).not.toBeNull();
    (fixture.nativeElement.querySelector('.image-lightbox [aria-label="ปิด"]') as HTMLButtonElement).click();
    const completion = fixture.debugElement.query(By.directive(WorkCompletion)).componentInstance as WorkCompletion;
    completion['workCompletionForm'].patchValue({ workDetails: 'ผลตรวจใหม่', machineStatus: 'adjustment' });
    component['planForm'].patchValue({ time: '10:00' });
    (fixture.nativeElement.querySelector('.dialog-actions button[type="submit"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(service.update).toHaveBeenCalledTimes(1);
    expect(service.update).toHaveBeenCalledWith(7, expect.objectContaining({
      details: 'ตรวจเครื่อง',
      serviceDate: new Date(2030, 0, 15, 10, 0).toISOString(),
      workLog: 'สถานะเครื่องจักร: มีปรับแต่ง\nรายละเอียดการปฏิบัติงาน: ผลตรวจใหม่',
    }));
    expect(service.uploadAttachments).toHaveBeenCalledWith(7, [image, video]);
    expect(component['records']()[0].workLog).toContain('ผลตรวจใหม่');
    expect(fixture.nativeElement.querySelector('#pm-plan-form')).toBeNull();
  });

  it('keeps failed uploads for retry and warns before leaving', async () => {
    await setup([record(false)]);
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    service.uploadAttachments.mockReturnValue(of({ uploaded: [], failed: ['new.jpg'] }));
    component['editRecord'](component['records']()[0]);
    fixture.detectChanges();
    const completion = fixture.debugElement.query(By.directive(WorkCompletion)).componentInstance as WorkCompletion;
    const image = new File(['image'], 'new.jpg', { type: 'image/jpeg' });
    completion['mediaItems'].set([{ id: 'new', file: image, type: 'image', preview: '' }]);
    completion['workCompletionForm'].patchValue({ workDetails: 'ตรวจใหม่' });
    component['savePlan']();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('อัปโหลดไฟล์ไม่สำเร็จ: new.jpg');
    expect(completion['mediaItems']()).toHaveLength(1);
    expect(component['records']()[0].workLog).toContain('ตรวจใหม่');
    component['closeForm']();
    expect(window.confirm).toHaveBeenCalledWith(
      'ข้อมูลการปฏิบัติงานหรือไฟล์ที่ยังไม่ได้บันทึกจะหายไป ต้องการดำเนินการต่อหรือไม่?',
    );
    expect(component['isFormOpen']()).toBe(true);
    service.uploadAttachments.mockReturnValue(of({
      uploaded: [{ id: 4, fileName: 'new.jpg', fileType: 'image/jpeg' }], failed: [],
    }));
    component['savePlan']();
    fixture.detectChanges();
    expect(service.uploadAttachments).toHaveBeenCalledTimes(2);
    expect(fixture.nativeElement.querySelector('#pm-plan-form')).toBeNull();
  });

  it('saves work details without attachments through the combined button', async () => {
    await setup([record(false)]);
    component['editRecord'](component['records']()[0]);
    fixture.detectChanges();
    const details = fixture.nativeElement.querySelector('app-work-completion textarea') as HTMLTextAreaElement;
    details.value = 'ตรวจเรียบร้อย';
    details.dispatchEvent(new Event('input'));
    (fixture.nativeElement.querySelector('.dialog-actions button[type="submit"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(service.update).toHaveBeenCalledWith(7, expect.objectContaining({
      workLog: expect.stringContaining('ตรวจเรียบร้อย'),
    }));
    expect(service.uploadAttachments).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('#pm-plan-form')).toBeNull();
  });

  it('validates changed work details before saving plan changes', async () => {
    await setup([record(false)]);
    component['editRecord'](component['records']()[0]);
    fixture.detectChanges();
    const completion = fixture.debugElement.query(By.directive(WorkCompletion)).componentInstance as WorkCompletion;
    completion['workCompletionForm'].patchValue({ workDetails: '' });
    completion['workCompletionForm'].markAsDirty();
    component['savePlan']();
    fixture.detectChanges();
    expect(service.update).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('กรุณาระบุรายละเอียดการปฏิบัติงาน');
  });

  it('allows editing a PM plan with no work details when the work form is unchanged', async () => {
    await setup([{ ...record(false), workLog: '' }]);
    component['editRecord'](component['records']()[0]);
    fixture.detectChanges();
    component['planForm'].patchValue({ time: '10:00' });
    component['savePlan']();
    fixture.detectChanges();
    expect(service.update).toHaveBeenCalledWith(7, expect.objectContaining({
      serviceDate: new Date(2030, 0, 15, 10, 0).toISOString(),
    }));
    expect(fixture.nativeElement.querySelector('#pm-plan-form')).toBeNull();
  });

  it('prevents exiting during a combined save and preserves changes on failure', async () => {
    await setup([record(false)]);
    const response = new Subject<ReturnType<typeof record>>();
    service.update.mockReturnValue(response);
    component['editRecord'](component['records']()[0]);
    fixture.detectChanges();
    const completion = fixture.debugElement.query(By.directive(WorkCompletion)).componentInstance as WorkCompletion;
    completion['workCompletionForm'].patchValue({ workDetails: 'ตรวจแล้ว' });
    completion['workCompletionForm'].markAsDirty();
    component['planForm'].patchValue({ time: '10:00' });
    component['savePlan']();
    fixture.detectChanges();
    expect((fixture.nativeElement.querySelector('.dialog-actions .secondary-button') as HTMLButtonElement).disabled).toBe(true);
    expect((fixture.nativeElement.querySelector('.calendar-form-fields') as HTMLFieldSetElement).disabled).toBe(true);
    component['closeForm']();
    expect(component['isFormOpen']()).toBe(true);
    response.error({ error: { error: 'บันทึกไม่สำเร็จ' } });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('บันทึกไม่สำเร็จ');
    expect(component['planForm'].controls.time.value).toBe('10:00');
    expect(completion['workCompletionForm'].controls.workDetails.value).toBe('ตรวจแล้ว');
  });

  it('warns once before closing a job with unsaved attachments', async () => {
    await setup([record(false)]);
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    component['editRecord'](component['records']()[0]);
    fixture.detectChanges();
    const completion = fixture.debugElement.query(By.directive(WorkCompletion)).componentInstance as WorkCompletion;
    const image = new File(['image'], 'new.jpg', { type: 'image/jpeg' });
    completion['mediaItems'].set([{ id: 'new', file: image, type: 'image', preview: '' }]);
    component['closeRecord'](record(false), undefined, true);
    fixture.detectChanges();
    expect(window.confirm).toHaveBeenCalledTimes(1);
    expect(window.confirm).toHaveBeenCalledWith('ยืนยันการปิดงาน PM? การแก้ไขที่ยังไม่บันทึกจะสูญหาย');
    expect(fixture.nativeElement.querySelector('#pm-plan-form')).toBeNull();
  });

  it('shows completed PM calendar entries in green without changing open entries', async () => {
    await setup([record(true), { ...record(false), id: 8 }]);
    for (const view of ['month', 'week'] as const) {
      component['setView'](view);
      fixture.detectChanges();
      const events = fixture.nativeElement.querySelectorAll('.calendar-event') as NodeListOf<HTMLElement>;
      expect(events).toHaveLength(2);
      expect(events[0].classList.contains('completed')).toBe(true);
      expect(events[0].title).toBe('ปิดงานแล้ว');
      expect(events[1].classList.contains('completed')).toBe(false);
      expect(getComputedStyle(events[0]).backgroundColor).toBe('rgb(228, 246, 236)');
      expect(getComputedStyle(events[1]).backgroundColor).not.toBe('rgb(228, 246, 236)');
    }
  });

  it('closes a PM job from the editor and retains it in the calendar', async () => {
    await setup([record(false)]);
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    component['editRecord'](component['records']()[0]);
    fixture.detectChanges();
    const dialogClose = () => Array.from(
      fixture.nativeElement.querySelectorAll('.dialog-actions button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.trim() === 'ปิดงาน');
    expect(dialogClose()).toBeDefined();
    currentUser.set({ id: 2, username: 'tech', fullName: 'Tech', role: 'Technician', isActive: true });
    fixture.detectChanges();
    expect(dialogClose()).toBeUndefined();
    component['closeRecord'](record(false), undefined, true);
    expect(service.update).not.toHaveBeenCalled();
    currentUser.set({ id: 1, username: 'admin', fullName: 'Admin', role: 'Administrator', isActive: true });
    fixture.detectChanges();
    dialogClose()!.click();
    fixture.detectChanges();
    expect(service.update).toHaveBeenCalledWith(7, { isCompleted: true });
    expect(fixture.nativeElement.querySelector('#pm-plan-form')).toBeNull();
    for (const view of ['month', 'week'] as const) {
      component['setView'](view);
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.calendar-event.completed')).not.toBeNull();
      expect(fixture.nativeElement.textContent).toContain('ปิดงานแล้ว');
    }
  });

  it('does not close a PM job when confirmation is cancelled or the API rejects it', async () => {
    await setup([record(false)]);
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    component['editRecord'](component['records']()[0]);
    component['planForm'].markAsDirty();
    fixture.detectChanges();
    const close = Array.from(fixture.nativeElement.querySelectorAll('.dialog-actions button') as NodeListOf<HTMLButtonElement>)
      .find((button) => button.textContent?.trim() === 'ปิดงาน');
    close!.click();
    expect(service.update).not.toHaveBeenCalled();
    expect(window.confirm).toHaveBeenCalledWith('ยืนยันการปิดงาน PM? การแก้ไขที่ยังไม่บันทึกจะสูญหาย');
    vi.mocked(window.confirm).mockReturnValue(true);
    service.update.mockReturnValue(throwError(() => ({ status: 403, error: { error: 'ไม่มีสิทธิ์ปิดงาน' } })));
    close!.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#pm-plan-form')).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain('ไม่มีสิทธิ์ปิดงาน');
    expect(refresh).toHaveBeenCalled();
  });

  it('closes a PM job from the selected-day list without opening the editor', async () => {
    await setup([record(false)]);
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const close = fixture.nativeElement.querySelector('.close-job-button') as HTMLButtonElement;
    close.click();
    fixture.detectChanges();
    expect(service.update).toHaveBeenCalledWith(7, { isCompleted: true });
    expect(fixture.nativeElement.querySelector('#pm-plan-form')).toBeNull();
    expect(fixture.nativeElement.querySelector('.calendar-event.completed')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.close-job-button')).toBeNull();
  });
});
