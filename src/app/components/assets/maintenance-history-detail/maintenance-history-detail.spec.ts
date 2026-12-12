import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { BehaviorSubject, Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { routes } from '../../../app.routes';
import { ServiceRecord } from '../../../interface';
import { AssetService } from '../../../services/asset.service';
import { AuthService } from '../../../services/auth.service';
import { Attachment, ServiceRecordService } from '../../../services/service-record.service';
import { WorkOrder, WorkOrderService } from '../../../services/work-order.service';
import { MaintenanceHistoryDetail } from './maintenance-history-detail';

describe('MaintenanceHistoryDetail', () => {
  const record: ServiceRecord = {
    id: 5,
    assetId: 1,
    recordType: 'OM',
    serviceDate: '2026-03-02T09:00:00Z',
    details: 'ตรวจเครื่อง',
    workLog: 'ผลการตรวจ\nเรียบร้อย',
    isCompleted: true,
    latitude: 0,
    longitude: 100,
    completedAt: '2026-03-02T10:00:00Z',
    createdAt: '2026-03-01T10:00:00Z',
    updatedAt: '2026-03-02T10:00:00Z',
  };
  const attachment = (id: number, name: string, type: string): Attachment => ({
    id,
    serviceRecordId: 5,
    fileName: name,
    filePath: '',
    fileSize: 1,
    fileType: type,
    createdAt: '',
  });

  const order: WorkOrder = {
    id: 5, title: 'ซ่อมเครื่อง', assetId: 1, priority: 'High', assignee: 'Narin K.',
    status: 'Completed', scheduledDate: '2026-03-02', time: '09:00',
    details: 'ตรวจสายพาน', workLog: 'เปลี่ยนสายพาน',
    createdAt: '2026-03-01T10:00:00Z', updatedAt: '2026-03-02T10:00:00Z',
  };

  async function setup(historyType: 'OM' | 'PM' | 'Work Order' = 'OM') {
    const params = new BehaviorSubject(convertToParamMap({ id: '5' }));
    const service = {
      getById: vi.fn().mockReturnValue(of(record)),
      getAttachments: vi
        .fn()
        .mockReturnValue(
          of([
            attachment(7, 'photo.jpg', 'image/jpeg'),
            attachment(8, 'video.mp4', 'video/mp4'),
            attachment(9, 'report.pdf', 'application/pdf'),
          ]),
        ),
      getAttachmentDownloadUrl: (id: number) => `/attachment/download/${id}`,
    };
    const workOrderService = {
      getById: vi.fn().mockReturnValue(of(order)),
      getAttachments: vi.fn().mockReturnValue(of([
        { ...attachment(11, 'order.jpg', 'image/jpeg'), workOrderId: 5 },
      ])),
      getAttachmentDownloadUrl: (id: number) => `/workOrderAttachment/download/${id}`,
    };
    const assetService = { get: vi.fn().mockReturnValue(of({ equipment_code: 'TP-N201' })) };
    await TestBed.configureTestingModule({
      imports: [MaintenanceHistoryDetail],
      providers: [
        { provide: ActivatedRoute, useValue: { paramMap: params, snapshot: { data: { historyType } } } },
        { provide: ServiceRecordService, useValue: service },
        { provide: WorkOrderService, useValue: workOrderService },
        { provide: AssetService, useValue: assetService },
      ],
    }).compileComponents();
    return { params, service, assetService, workOrderService };
  }

  it('displays saved OM checklist results and criteria in history', async () => {
    const { service } = await setup();
    service.getById.mockReturnValueOnce(of({
      ...record,
      omChecklist: {
        formCode: 'FO-BGM-MAN-07',
        formName: 'เครื่องกำเนิดไฟฟ้า',
        items: [{
          id: '1.1', group: 'ทั่วไป', title: 'ตรวจรอบเครื่อง', criteria: '1500 RPM',
          status: 'abnormal', measuredValue: '1200 RPM', remarks: 'ตรวจซ่อม',
        }],
      },
    }));
    const fixture = TestBed.createComponent(MaintenanceHistoryDetail);
    fixture.detectChanges();
    const result = fixture.nativeElement.querySelector('[aria-label="ผลการตรวจเช็ค OM"]');
    expect(result.textContent).toContain('FO-BGM-MAN-07');
    expect(result.textContent).toContain('1500 RPM');
    expect(result.textContent).toContain('ผิดปกติ');
    expect(result.textContent).toContain('1200 RPM');
    expect(result.textContent).toContain('ตรวจซ่อม');
  });

  it('loads PM and rejects a OM record at the PM URL', async () => {
    const { service, params } = await setup('PM');
    service.getById.mockReturnValueOnce(of({ ...record, recordType: 'PM' }));
    const fixture = TestBed.createComponent(MaintenanceHistoryDetail);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('รายละเอียดประวัติ PM');
    expect(fixture.nativeElement.textContent).toContain('TP-N201');
    expect(fixture.nativeElement.querySelector('img').getAttribute('src')).toBe('/attachment/download/7');
    service.getById.mockReturnValueOnce(of(record));
    params.next(convertToParamMap({ id: '6' }));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('ไม่พบประวัติ PM');
    expect(service.getAttachments).toHaveBeenCalledTimes(1);
  });

  it('loads Work Order details and uses its attachment preview and download URLs', async () => {
    const { service, workOrderService } = await setup('Work Order');
    const fixture = TestBed.createComponent(MaintenanceHistoryDetail);
    fixture.detectChanges();
    expect(workOrderService.getById).toHaveBeenCalledWith(5);
    expect(workOrderService.getAttachments).toHaveBeenCalledWith(5);
    expect(service.getById).not.toHaveBeenCalled();
    expect(service.getAttachments).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('ซ่อมเครื่อง');
    expect(fixture.nativeElement.textContent).toContain('เปลี่ยนสายพาน');
    expect(fixture.nativeElement.textContent).toContain('Completed');
    expect(fixture.nativeElement.textContent).toContain('TP-N201');
    expect(fixture.nativeElement.textContent).not.toContain('รหัสงาน');
    expect(fixture.nativeElement.querySelector('img').getAttribute('src')).toBe('/workOrderAttachment/download/11');
    expect(fixture.nativeElement.querySelector('.attachment a').getAttribute('href')).toBe('/workOrderAttachment/download/11');
    (fixture.nativeElement.querySelector('[aria-label="ดูรูป order.jpg"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.lightbox-image').getAttribute('src')).toBe('/workOrderAttachment/download/11');
  });

  it('handles an unlinked Work Order and missing records', async () => {
    const { params, workOrderService, assetService } = await setup('Work Order');
    workOrderService.getById.mockReturnValueOnce(of({ ...order, assetId: null }));
    const fixture = TestBed.createComponent(MaintenanceHistoryDetail);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('ไม่ได้ระบุเครื่องจักร');
    expect(assetService.get).not.toHaveBeenCalled();
    workOrderService.getById.mockReturnValueOnce(throwError(() => ({ status: 404 })));
    params.next(convertToParamMap({ id: '6' }));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('ไม่พบประวัติ Work Order');
  });

  it('retries Work Order attachment failures and ignores attachments from an earlier order', async () => {
    const { params, workOrderService } = await setup('Work Order');
    const first = new Subject<ReturnType<typeof attachment>[]>();
    workOrderService.getAttachments
      .mockReturnValueOnce(first)
      .mockReturnValueOnce(throwError(() => ({ error: { error: 'โหลดไฟล์ไม่สำเร็จ' } })))
      .mockReturnValueOnce(of([{ ...attachment(12, 'new.jpg', 'image/jpeg'), workOrderId: 6 }]));
    workOrderService.getById
      .mockReturnValueOnce(of(order))
      .mockReturnValueOnce(of({ ...order, id: 6, title: 'งานใหม่' }));
    const fixture = TestBed.createComponent(MaintenanceHistoryDetail);
    fixture.detectChanges();
    params.next(convertToParamMap({ id: '6' }));
    first.next([attachment(7, 'old.jpg', 'image/jpeg')]);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('โหลดไฟล์ไม่สำเร็จ');
    expect(fixture.nativeElement.textContent).not.toContain('old.jpg');
    const retry = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .find((button) => button.textContent?.trim() === 'ลองอีกครั้ง');
    if (!retry) throw new Error('Retry button not found');
    retry.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('new.jpg');
    expect(workOrderService.getAttachments).toHaveBeenLastCalledWith(6);
  });

  it('loads the selected record and shows its details and attachments', async () => {
    const { service, assetService } = await setup();
    const fixture = TestBed.createComponent(MaintenanceHistoryDetail);
    fixture.detectChanges();
    expect(service.getById).toHaveBeenCalledWith(5);
    expect(service.getAttachments).toHaveBeenCalledWith(5);
    expect(assetService.get).toHaveBeenCalledWith(1);
    expect(fixture.nativeElement.textContent).toContain('TP-N201');
    expect(fixture.nativeElement.textContent).not.toContain('รหัสงาน');
    expect(fixture.nativeElement.textContent).toContain('ตรวจเครื่อง');
    expect(fixture.nativeElement.textContent).toContain('ผลการตรวจ');
    expect(fixture.nativeElement.textContent).toContain('ปิดงานแล้ว');
    expect(fixture.nativeElement.textContent).toContain('0.000000, 100.000000');
    expect(fixture.nativeElement.querySelector('img').getAttribute('src')).toBe(
      '/attachment/download/7',
    );
    expect(fixture.nativeElement.querySelector('video').getAttribute('src')).toBe(
      '/attachment/download/8',
    );
    const links = fixture.nativeElement.querySelectorAll(
      '.attachment a',
    ) as NodeListOf<HTMLAnchorElement>;
    expect(Array.from(links).map((link) => link.textContent?.trim())).toEqual([
      'photo.jpg',
      'video.mp4',
      'report.pdf',
    ]);
    expect(links[2].getAttribute('href')).toBe('/attachment/download/9');
    (fixture.nativeElement.querySelector('img') as HTMLImageElement).dispatchEvent(
      new Event('error'),
    );
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('ไม่สามารถแสดงตัวอย่างไฟล์ได้');
    expect(fixture.nativeElement.querySelector('.attachment a').textContent.trim()).toBe(
      'photo.jpg',
    );
  });

  it('shows an equipment loading error and allows retrying without hiding the record', async () => {
    const { assetService } = await setup();
    assetService.get.mockReturnValueOnce(throwError(() => ({ status: 404 })));
    assetService.get.mockReturnValueOnce(of({ equipment_code: 'TP-N201' }));
    const fixture = TestBed.createComponent(MaintenanceHistoryDetail);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('ไม่พบข้อมูลเครื่องจักร');
    expect(fixture.nativeElement.textContent).toContain('ตรวจเครื่อง');
    const retry = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .find((button) => button.textContent?.trim() === 'ลองโหลดรหัสเครื่องจักรอีกครั้ง');
    if (!retry) throw new Error('Equipment retry button not found');
    retry.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('TP-N201');
    expect(fixture.nativeElement.textContent).not.toContain('ไม่พบข้อมูลเครื่องจักร');
  });

  it('does not show an earlier asset code after switching records', async () => {
    const { params, service, assetService } = await setup();
    const first = new Subject<{ equipment_code: string }>();
    const second = new Subject<{ equipment_code: string }>();
    assetService.get.mockReturnValueOnce(first).mockReturnValueOnce(second);
    service.getById
      .mockReturnValueOnce(of(record))
      .mockReturnValueOnce(of({ ...record, id: 6, assetId: 2 }));
    const fixture = TestBed.createComponent(MaintenanceHistoryDetail);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('กำลังโหลดรหัสเครื่องจักร');
    params.next(convertToParamMap({ id: '6' }));
    second.next({ equipment_code: 'NEW-002' });
    first.next({ equipment_code: 'OLD-001' });
    fixture.detectChanges();
    expect(assetService.get).toHaveBeenLastCalledWith(2);
    expect(fixture.nativeElement.textContent).toContain('NEW-002');
    expect(fixture.nativeElement.textContent).not.toContain('OLD-001');
  });

  it('shows empty attachments and allows retrying attachment errors', async () => {
    const { service } = await setup();
    service.getAttachments.mockReturnValueOnce(
      throwError(() => ({ error: { error: 'โหลดไฟล์ไม่สำเร็จ' } })),
    );
    service.getAttachments.mockReturnValueOnce(of([]));
    const fixture = TestBed.createComponent(MaintenanceHistoryDetail);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('โหลดไฟล์ไม่สำเร็จ');
    const retry = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .find((button) => button.textContent?.trim() === 'ลองอีกครั้ง');
    if (!retry) throw new Error('Retry button not found');
    retry.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('ไม่มีไฟล์แนบ');
    expect(service.getAttachments).toHaveBeenCalledTimes(2);
  });

  it('opens an image full screen with zoom, reset and keyboard close', async () => {
    await setup();
    const fixture = TestBed.createComponent(MaintenanceHistoryDetail);
    fixture.detectChanges();
    const preview = fixture.nativeElement.querySelector(
      '[aria-label="ดูรูป photo.jpg"]',
    ) as HTMLButtonElement;
    preview.focus();
    preview.click();
    fixture.detectChanges();
    const dialog = fixture.nativeElement.querySelector('.image-lightbox') as HTMLDivElement;
    const image = dialog.querySelector('.lightbox-image') as HTMLImageElement;
    expect(image.getAttribute('src')).toBe('/attachment/download/7');
    expect(image.alt).toBe('photo.jpg');
    expect(document.activeElement).toBe(dialog);

    (dialog.querySelector('[aria-label="ซูมเข้า"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(image.style.transform).toBe('scale(1.25)');
    (dialog.querySelector('[aria-label="ซูมออก"]') as HTMLButtonElement).click();
    (dialog.querySelector('[aria-label="ซูมออก"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(image.style.transform).toBe('scale(0.75)');
    const reset = Array.from(dialog.querySelectorAll('button')).find(
      (button) => button.textContent?.trim() === 'รีเซ็ต',
    );
    if (!reset) throw new Error('Reset button not found');
    reset.click();
    fixture.detectChanges();
    expect(image.style.transform).toBe('scale(1)');

    dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.image-lightbox')).toBeNull();
    expect(document.activeElement).toBe(preview);
  });

  it('rejects invalid IDs, missing records and non-OM records', async () => {
    const { params, service } = await setup();
    const fixture = TestBed.createComponent(MaintenanceHistoryDetail);
    fixture.detectChanges();
    service.getById.mockClear();
    params.next(convertToParamMap({ id: '0' }));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('รหัสประวัติ OM ไม่ถูกต้อง');
    expect(service.getById).not.toHaveBeenCalled();
    service.getById.mockReturnValueOnce(throwError(() => ({ status: 404 })));
    params.next(convertToParamMap({ id: '6' }));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('ไม่พบประวัติ OM');
    service.getById.mockReturnValueOnce(of({ ...record, recordType: 'PM' }));
    params.next(convertToParamMap({ id: '7' }));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('ไม่พบประวัติ OM');
  });

  it('does not show attachments from an earlier record after switching IDs', async () => {
    const { params, service } = await setup();
    const first = new Subject<Attachment[]>();
    const second = new Subject<Attachment[]>();
    service.getAttachments.mockReturnValueOnce(first).mockReturnValueOnce(second);
    service.getById
      .mockReturnValueOnce(of(record))
      .mockReturnValueOnce(of({ ...record, id: 6, details: 'งานใหม่' }));
    const fixture = TestBed.createComponent(MaintenanceHistoryDetail);
    fixture.detectChanges();
    params.next(convertToParamMap({ id: '6' }));
    second.next([attachment(8, 'new.jpg', 'image/jpeg')]);
    first.next([attachment(7, 'old.jpg', 'image/jpeg')]);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('งานใหม่');
    expect(fixture.nativeElement.textContent).toContain('new.jpg');
    expect(fixture.nativeElement.textContent).not.toContain('old.jpg');
  });

  it('closes the tab and provides a fallback when the browser keeps it open', async () => {
    await setup();
    const close = vi.spyOn(window, 'close').mockImplementation(() => {});
    const fixture = TestBed.createComponent(MaintenanceHistoryDetail);
    fixture.detectChanges();
    const button = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .find((element) => element.textContent?.trim() === 'ปิด');
    if (!button) throw new Error('Close button not found');
    button.click();
    fixture.detectChanges();
    expect(close).toHaveBeenCalledOnce();
    expect(fixture.nativeElement.textContent).toContain('กรุณาปิดแท็บนี้ด้วยเบราว์เซอร์');
    close.mockRestore();
  });

  it('opens the existing detail URL without the admin layout', async () => {
    await TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        { provide: AuthService, useValue: {
          currentUser: signal({ id: 1, username: 'admin', fullName: 'Admin', role: 'Administrator', isActive: true }),
          isLoading: signal(false),
          refresh: vi.fn(),
        } },
        { provide: AssetService, useValue: { get: () => of({ equipment_code: 'TP-N201' }) } },
        {
          provide: WorkOrderService,
          useValue: { getById: () => of(order), getAttachments: () => of([]), getAttachmentDownloadUrl: () => '' },
        },
        {
          provide: ServiceRecordService,
          useValue: {
            getById: () => of(record),
            getAttachments: () => of([]),
            getAttachmentDownloadUrl: () => '',
          },
        },
      ],
    }).compileComponents();
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/admin/om-history/5', MaintenanceHistoryDetail);
    expect(harness.routeNativeElement?.textContent).toContain('รายละเอียดประวัติ OM');
    expect(harness.fixture.nativeElement.querySelector('app-default-layout')).toBeNull();
    await harness.navigateByUrl('/admin/work-order-history/5', MaintenanceHistoryDetail);
    expect(harness.routeNativeElement?.textContent).toContain('รายละเอียดประวัติ Work Order');
    expect(harness.fixture.nativeElement.querySelector('app-default-layout')).toBeNull();
    await harness.navigateByUrl('/admin/pm-history/5', MaintenanceHistoryDetail);
    expect(harness.routeNativeElement?.textContent).toContain('รายละเอียดประวัติ PM');
    expect(harness.routeNativeElement?.textContent).toContain('ไม่พบประวัติ PM');
    expect(harness.fixture.nativeElement.querySelector('app-default-layout')).toBeNull();
  });
});
