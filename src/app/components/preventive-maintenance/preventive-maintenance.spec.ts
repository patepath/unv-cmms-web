import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { AssetService } from '../../services/asset.service';
import { AuthService } from '../../services/auth.service';
import { User } from '../../services/user.service';
import { ServiceRecordService } from '../../services/service-record.service';
import { WorkOrderService } from '../../services/work-order.service';
import { WorkCompletion } from '../work-completion/work-completion';
import { PreventiveMaintenance } from './preventive-maintenance';
import { By } from '@angular/platform-browser';

describe('PreventiveMaintenance completed jobs', () => {
  let fixture: ComponentFixture<PreventiveMaintenance>;
  const record = {
    id: 1,
    assetId: 1,
    recordType: 'PM' as const,
    serviceDate: '2026-01-01T01:00:00Z',
    endDate: '2026-01-01T02:00:00Z',
    details: 'ตรวจเครื่อง',
    workLog: 'เสร็จแล้ว',
    isCompleted: true,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  };
  const update = vi.fn();
  const create = vi.fn();
  const getAttachments = vi.fn();
  const uploadAttachments = vi.fn();
  const currentUser = signal<User | null>(null);
  const refresh = vi.fn();

  beforeEach(async () => {
    update.mockReset();
    create.mockReset();
    uploadAttachments.mockReset();
    getAttachments.mockReset().mockReturnValue(of([]));
    refresh.mockReset();
    currentUser.set({ id: 1, username: 'admin', fullName: 'Admin', role: 'Administrator', isActive: true });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    await TestBed.configureTestingModule({
      imports: [PreventiveMaintenance],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({}) } },
        },
        { provide: AssetService, useValue: { retrieveAssets: () => of([]) } },
        { provide: ServiceRecordService, useValue: {
          get: () => of([record]), update, create, getAttachments, uploadAttachments,
          getAttachmentDownloadUrl: (id: number) => `/attachment/${id}`,
          deleteAttachment: vi.fn(),
        } },
        { provide: WorkOrderService, useValue: {} },
        { provide: AuthService, useValue: { currentUser, refresh } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(PreventiveMaintenance);
    fixture.detectChanges();
  });

  afterEach(() => vi.restoreAllMocks());

  function openActiveRecord(): WorkCompletion {
    const active = { ...record, isCompleted: false };
    fixture.componentInstance['records'].set([active]);
    fixture.componentInstance['editRecord'](active);
    fixture.detectChanges();
    return fixture.debugElement.query(By.directive(WorkCompletion)).componentInstance;
  }

  it('updates and validates same-day start and end times', () => {
    fixture.componentInstance['openForm']();
    const form = fixture.componentInstance['eventForm'];
    form.patchValue({ assetId: 1, details: 'ตรวจเครื่อง' });
    form.controls.startTime.setValue('10:30');
    expect(form.controls.endTime.value).toBe('11:30');
    expect(form.hasError('invalidTimeRange')).toBe(false);

    form.controls.endTime.setValue('10:30');
    fixture.detectChanges();
    expect(form.hasError('invalidTimeRange')).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('เวลาสิ้นสุดต้องมากกว่าเวลาเริ่มต้น');
    fixture.componentInstance['saveEvent']();
    expect(create).not.toHaveBeenCalled();
    form.controls.endTime.setValue('10:31');
    expect(form.hasError('invalidTimeRange')).toBe(false);

    form.controls.startTime.setValue('22:59');
    expect(form.controls.endTime.value).toBe('23:59');
    form.controls.startTime.setValue('23:00');
    fixture.detectChanges();
    expect(form.controls.startTime.hasError('startTimePastLimit')).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('เวลาเริ่มต้นต้องไม่เกิน 22:59');
  });

  it('creates an PM job and opens its work completion section', () => {
    const active = { ...record, isCompleted: false };
    create.mockReturnValue(of(active));
    fixture.componentInstance['openForm']();
    fixture.componentInstance['eventForm'].patchValue({ assetId: 1, details: 'ตรวจเครื่อง' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('บันทึกงาน PM ก่อนเพื่อเพิ่มรายละเอียด');
    fixture.componentInstance['saveEvent']();
    fixture.detectChanges();
    expect(fixture.debugElement.query(By.directive(WorkCompletion))).not.toBeNull();
    expect(getAttachments).toHaveBeenCalledWith(active.id);
  });

  it('previews images and videos and saves work details with attachments', async () => {
    const active = { ...record, isCompleted: false };
    getAttachments.mockReturnValue(of([
      { id: 20, fileName: 'saved.jpg', fileType: 'image/jpeg' },
      { id: 21, fileName: 'saved.mp4', fileType: 'video/mp4' },
    ]));
    update.mockImplementation((_id, draft) => of({ ...active, ...draft }));
    uploadAttachments.mockReturnValue(of({
      uploaded: [
        { id: 22, fileName: 'new.jpg', fileType: 'image/jpeg' },
        { id: 23, fileName: 'new.mp4', fileType: 'video/mp4' },
      ],
      failed: [],
    }));
    const completion = openActiveRecord();
    fixture.componentInstance['eventForm'].patchValue({ details: 'แก้ไขกำหนดการ' });
    fixture.componentInstance['eventForm'].markAsDirty();
    expect(fixture.nativeElement.querySelector('img[src="/attachment/20"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('video[src="/attachment/21"]')).not.toBeNull();

    const image = new File(['image'], 'new.jpg', { type: 'image/jpeg' });
    const video = new File(['video'], 'new.mp4', { type: 'video/mp4' });
    const input = fixture.nativeElement.querySelector('.media-input') as HTMLInputElement;
    Object.defineProperty(input, 'files', { configurable: true, value: [image, video] });
    input.dispatchEvent(new Event('change'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelectorAll('.media-gallery .media-item')).toHaveLength(4);
    });
    expect(fixture.nativeElement.querySelectorAll('.media-gallery video')).toHaveLength(2);
    const preview = fixture.nativeElement.querySelector('[aria-label="ดูรูปภาพตัวอย่าง"]') as HTMLButtonElement;
    preview.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.image-lightbox')).not.toBeNull();
    (fixture.nativeElement.querySelector('.image-lightbox [aria-label="ปิด"]') as HTMLButtonElement).click();

    completion['workCompletionForm'].patchValue({ workDetails: 'ผลตรวจใหม่', machineStatus: 'normal' });
    const save = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .find((button) => button.textContent?.trim() === 'บันทึกการแก้ไข');
    expect(fixture.nativeElement.querySelector('app-work-completion button[type="submit"]')).toBeNull();
    expect(save!.closest('.dialog-actions')?.previousElementSibling?.classList.contains('work-completion-section')).toBe(true);
    save!.click();
    fixture.detectChanges();
    expect(update).toHaveBeenCalledWith(1, expect.objectContaining({
      details: 'แก้ไขกำหนดการ',
      workLog: 'สถานะเครื่องจักร: ปกติ\nรายละเอียดการปฏิบัติงาน: ผลตรวจใหม่',
    }));
    expect(update).toHaveBeenCalledTimes(1);
    expect(uploadAttachments).toHaveBeenCalledWith(1, [image, video]);
    expect(fixture.componentInstance['records']()[0].workLog).toContain('ผลตรวจใหม่');
    expect(fixture.nativeElement.querySelector('#pm-event-form')).toBeNull();
    expect(window.confirm).not.toHaveBeenCalled();
  });

  it('keeps failed attachments for retry after saving the record', () => {
    const active = { ...record, isCompleted: false };
    update.mockImplementation((_id, draft) => of({ ...active, ...draft }));
    uploadAttachments.mockReturnValue(of({ uploaded: [], failed: ['new.jpg'] }));
    const completion = openActiveRecord();
    const image = new File(['image'], 'new.jpg', { type: 'image/jpeg' });
    completion['mediaItems'].set([{ id: 'new', file: image, type: 'image', preview: '' }]);
    completion['workCompletionForm'].patchValue({ workDetails: 'ตรวจแล้ว' });
    fixture.componentInstance['saveEvent']();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('อัปโหลดไฟล์ไม่สำเร็จ: new.jpg');
    expect(completion['mediaItems']()).toHaveLength(1);
    expect(fixture.componentInstance['records']()[0].workLog).toContain('ตรวจแล้ว');
    expect(fixture.nativeElement.querySelector('#pm-event-form')).not.toBeNull();
    vi.mocked(window.confirm).mockReturnValue(false);
    fixture.componentInstance['closeForm']();
    expect(fixture.nativeElement.querySelector('#pm-event-form')).not.toBeNull();
    expect(window.confirm).toHaveBeenCalledWith(
      'ข้อมูลการปฏิบัติงานหรือไฟล์ที่ยังไม่ได้บันทึกจะหายไป ต้องการดำเนินการต่อหรือไม่?',
    );
    uploadAttachments.mockReturnValue(of({
      uploaded: [{ id: 22, fileName: 'new.jpg', fileType: 'image/jpeg' }],
      failed: [],
    }));
    fixture.componentInstance['saveEvent']();
    fixture.detectChanges();
    expect(uploadAttachments).toHaveBeenCalledTimes(2);
    expect(fixture.nativeElement.querySelector('#pm-event-form')).toBeNull();
  });

  it('prevents closing the dialog while the combined save is in progress', () => {
    const response = new Subject<typeof record>();
    update.mockReturnValue(response);
    const completion = openActiveRecord();
    completion['workCompletionForm'].patchValue({ workDetails: 'ตรวจแล้ว' });
    completion['workCompletionForm'].markAsDirty();
    fixture.componentInstance['saveEvent']();
    fixture.detectChanges();
    expect((fixture.nativeElement.querySelector('.dialog-actions .secondary-button') as HTMLButtonElement).disabled).toBe(true);
    expect((fixture.nativeElement.querySelector('.calendar-form-fields') as HTMLFieldSetElement).disabled).toBe(true);
    fixture.componentInstance['closeForm']();
    expect(fixture.componentInstance['isFormOpen']()).toBe(true);
    response.next({ ...record, isCompleted: false, workLog: 'ตรวจแล้ว' });
    response.complete();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#pm-event-form')).toBeNull();
  });

  it('does not save either form when changed work details are invalid', () => {
    const completion = openActiveRecord();
    completion['workCompletionForm'].patchValue({ workDetails: '' });
    completion['workCompletionForm'].markAsDirty();
    fixture.componentInstance['saveEvent']();
    fixture.detectChanges();
    expect(update).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('กรุณาระบุรายละเอียดการปฏิบัติงาน');
  });

  it('saves work details without attachments through the combined button', () => {
    const active = { ...record, isCompleted: false };
    update.mockImplementation((_id, draft) => of({ ...active, ...draft }));
    openActiveRecord();
    const input = fixture.nativeElement.querySelector(
      'app-work-completion textarea',
    ) as HTMLTextAreaElement;
    input.value = 'ตรวจเรียบร้อย';
    input.dispatchEvent(new Event('input'));
    (fixture.nativeElement.querySelector('.dialog-actions button[type="submit"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(update).toHaveBeenCalledOnce();
    expect(update).toHaveBeenCalledWith(active.id, expect.objectContaining({
      workLog: expect.stringContaining('ตรวจเรียบร้อย'),
      details: active.details,
    }));
    expect(uploadAttachments).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('#pm-event-form')).toBeNull();
  });

  it('keeps both forms and files when the combined record update fails', () => {
    update.mockReturnValue(throwError(() => ({ error: { error: 'บันทึกไม่สำเร็จ' } })));
    const completion = openActiveRecord();
    const image = new File(['image'], 'new.jpg', { type: 'image/jpeg' });
    completion['mediaItems'].set([{ id: 'new', file: image, type: 'image', preview: '' }]);
    completion['workCompletionForm'].patchValue({ workDetails: 'ตรวจแล้ว' });
    fixture.componentInstance['eventForm'].patchValue({ details: 'แก้ไขกำหนดการ' });
    fixture.componentInstance['saveEvent']();
    fixture.detectChanges();
    expect(uploadAttachments).not.toHaveBeenCalled();
    expect(fixture.componentInstance['eventForm'].controls.details.value).toBe('แก้ไขกำหนดการ');
    expect(completion['workCompletionForm'].controls.workDetails.value).toBe('ตรวจแล้ว');
    expect(completion['mediaItems']()).toHaveLength(1);
    expect(fixture.nativeElement.textContent).toContain('บันทึกไม่สำเร็จ');
  });

  it('allows editing a record without work details when the work form is unchanged', () => {
    const active = { ...record, isCompleted: false, workLog: '' };
    fixture.componentInstance['records'].set([active]);
    fixture.componentInstance['editRecord'](active);
    fixture.detectChanges();
    update.mockReturnValue(of({ ...active, details: 'แก้ไขแล้ว' }));
    fixture.componentInstance['eventForm'].patchValue({ details: 'แก้ไขแล้ว' });
    fixture.componentInstance['saveEvent']();
    fixture.detectChanges();
    expect(update).toHaveBeenCalledWith(active.id, expect.objectContaining({ details: 'แก้ไขแล้ว' }));
    expect(fixture.nativeElement.querySelector('#pm-event-form')).toBeNull();
  });

  it('warns once before closing an PM job with unsaved attachments', () => {
    const active = { ...record, isCompleted: false };
    update.mockReturnValue(of({ ...active, isCompleted: true }));
    const completion = openActiveRecord();
    const image = new File(['image'], 'new.jpg', { type: 'image/jpeg' });
    completion['mediaItems'].set([{ id: 'new', file: image, type: 'image', preview: '' }]);
    fixture.componentInstance['closeRecord'](active, undefined, true);
    fixture.detectChanges();
    expect(window.confirm).toHaveBeenCalledTimes(1);
    expect(window.confirm).toHaveBeenCalledWith('ยืนยันการปิดงาน PM? การแก้ไขที่ยังไม่บันทึกจะสูญหาย');
    expect(fixture.nativeElement.querySelector('#pm-event-form')).toBeNull();
  });

  it('shows completed PM records read-only but allows editing open ones', () => {
    fixture.componentInstance['editRecord'](record);
    fixture.detectChanges();
    expect(fixture.componentInstance['eventForm'].disabled).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('ปิดงานแล้ว');
    expect(fixture.nativeElement.querySelector('.dialog-actions button[type="submit"]')).toBeNull();
    fixture.componentInstance['saveEvent']();
    expect(update).not.toHaveBeenCalled();

    fixture.componentInstance['editRecord']({ ...record, isCompleted: false });
    fixture.detectChanges();
    expect(fixture.componentInstance['eventForm'].enabled).toBe(true);
    expect(
      fixture.nativeElement.querySelector('.dialog-actions button[type="submit"]'),
    ).not.toBeNull();
  });

  it('shows completed PM calendar entries in green without changing open entries', () => {
    fixture.componentInstance['records'].set([record, { ...record, id: 2, isCompleted: false }]);
    for (const view of ['month', 'week'] as const) {
      fixture.componentInstance['setView'](view);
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

  it('only lets an administrator close an open PM job and keeps it visible', () => {
    const active = { ...record, isCompleted: false };
    fixture.componentInstance['records'].set([active]);
    update.mockReturnValue(of({ ...active, isCompleted: true }));
    fixture.detectChanges();
    const listClose = () => fixture.nativeElement.querySelector('.close-job-button') as HTMLButtonElement | null;
    expect(listClose()).not.toBeNull();
    currentUser.set({ id: 2, username: 'tech', fullName: 'Tech', role: 'Technician', isActive: true });
    fixture.detectChanges();
    expect(listClose()).toBeNull();
    fixture.componentInstance['closeRecord'](active);
    expect(update).not.toHaveBeenCalled();
    currentUser.set({ id: 1, username: 'admin', fullName: 'Admin', role: 'Administrator', isActive: true });
    fixture.detectChanges();
    listClose()!.click();
    fixture.detectChanges();
    expect(update).toHaveBeenCalledWith(active.id, { isCompleted: true });
    expect(fixture.nativeElement.querySelector('#pm-event-form')).toBeNull();
    for (const view of ['month', 'week'] as const) {
      fixture.componentInstance['setView'](view);
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.calendar-event.completed')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('.selected-events article')).not.toBeNull();
    }
    expect(listClose()).toBeNull();
  });

  it('warns about unsaved edits and shows errors inside the PM dialog', () => {
    const active = { ...record, isCompleted: false };
    fixture.componentInstance['records'].set([active]);
    fixture.componentInstance['editRecord'](active);
    fixture.componentInstance['eventForm'].markAsDirty();
    update.mockReturnValue(throwError(() => ({ status: 403, error: { error: 'ไม่มีสิทธิ์ปิดงาน' } })));
    fixture.detectChanges();
    const close = Array.from(fixture.nativeElement.querySelectorAll('.dialog-actions button') as NodeListOf<HTMLButtonElement>)
      .find((button) => button.textContent?.trim() === 'ปิดงาน');
    expect(close).toBeDefined();
    close!.click();
    fixture.detectChanges();
    expect(window.confirm).toHaveBeenCalledWith('ยืนยันการปิดงาน PM? การแก้ไขที่ยังไม่บันทึกจะสูญหาย');
    expect(fixture.nativeElement.querySelector('#pm-event-form')).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain('ไม่มีสิทธิ์ปิดงาน');
    expect(refresh).toHaveBeenCalled();
  });

  it('disables edits while PM closure is pending and leaves a new dialog open', () => {
    const active = { ...record, isCompleted: false };
    const response = new Subject<typeof record>();
    fixture.componentInstance['records'].set([active]);
    fixture.componentInstance['editRecord'](active);
    update.mockReturnValue(response);
    fixture.detectChanges();
    const close = Array.from(fixture.nativeElement.querySelectorAll('.dialog-actions button') as NodeListOf<HTMLButtonElement>)
      .find((button) => button.textContent?.trim() === 'ปิดงาน');
    close!.click();
    fixture.detectChanges();
    expect((fixture.nativeElement.querySelector('fieldset') as HTMLFieldSetElement).disabled).toBe(true);
    expect((fixture.nativeElement.querySelector('.dialog-actions button[type="submit"]') as HTMLButtonElement).disabled).toBe(true);
    fixture.componentInstance['closeForm']();
    fixture.componentInstance['editRecord'](active);
    expect(fixture.componentInstance['isFormOpen']()).toBe(false);
    fixture.componentInstance['openForm']();
    response.next({ ...active, isCompleted: true });
    fixture.detectChanges();
    expect(fixture.componentInstance['isFormOpen']()).toBe(true);
  });
});
