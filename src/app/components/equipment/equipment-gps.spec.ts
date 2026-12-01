import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, Subject, throwError } from 'rxjs';
import { vi } from 'vitest';
import { AssetService } from '../../services/asset.service';
import { ServiceRecordService } from '../../services/service-record.service';
import { WorkOrderService } from '../../services/work-order.service';
import { OmPhoneForm } from '../om-phone-form/om-phone-form';
import { PmPhoneForm } from '../pm-phone-form/pm-phone-form';
import { Equipment } from './equipment';

describe('equipment GPS navigation', () => {
  const record = {
    id: 5,
    assetId: 1,
    recordType: 'PM' as const,
    serviceDate: new Date().toISOString(),
    details: 'ตรวจเครื่อง',
    workLog: '',
    isCompleted: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  const update = vi.fn((_id, draft) => of({ ...record, ...draft }));
  const updateGps = vi.fn();
  const getByEquipmentCode = vi.fn();
  const originalGeolocation = Object.getOwnPropertyDescriptor(navigator, 'geolocation');

  beforeEach(() => {
    update.mockClear();
    updateGps.mockReset();
    getByEquipmentCode.mockReset().mockReturnValue(
      of({ id: 1, equipment_code: 'A1', category: {}, brand: {}, buildings: [] }),
    );
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        getCurrentPosition: (success: PositionCallback) =>
          success({
            coords: { latitude: 13.1234564, longitude: 100.6543214 },
          } as GeolocationPosition),
      },
    });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'equipment/:equipmentCode', component: Equipment },
          { path: 'pm-phone-frm', component: PmPhoneForm },
          { path: 'om-phone-frm', component: OmPhoneForm },
        ]),
        {
          provide: AssetService,
          useValue: {
            getByEquipmentCode,
            updateGps,
          },
        },
        {
          provide: ServiceRecordService,
          useValue: {
            getByAssetIdAndType: (_id: number, type: 'OM' | 'PM') =>
              of([{ ...record, recordType: type }]),
            getAttachments: () => of([]),
            update,
          },
        },
        { provide: WorkOrderService, useValue: {} },
      ],
    });
  });

  afterEach(() => {
    if (originalGeolocation) Object.defineProperty(navigator, 'geolocation', originalGeolocation);
    else Reflect.deleteProperty(navigator, 'geolocation');
  });

  it('displays stored coordinates including zero without requesting mobile GPS', async () => {
    getByEquipmentCode.mockReturnValue(of({
      id: 1, equipment_code: 'A1', category: {}, brand: {}, buildings: [],
      latitude: 0, longitude: 100.123456,
    }));
    const getCurrentPosition = vi.fn();
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition } });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/equipment/A1', Equipment);
    expect(harness.routeNativeElement?.querySelector('.gps-value')?.textContent)
      .toContain('0.000000, 100.123456');
    expect(getCurrentPosition).not.toHaveBeenCalled();
    expect(updateGps).not.toHaveBeenCalled();
  });

  it.each([
    [null, null],
    [13, null],
    [null, 100],
  ])('uses mobile GPS if the stored coordinate pair is incomplete (%s, %s)', async (latitude, longitude) => {
    getByEquipmentCode.mockReturnValue(of({
      id: 1, equipment_code: 'A1', category: {}, brand: {}, buildings: [], latitude, longitude,
    }));
    const getCurrentPosition = vi.fn((success: PositionCallback) =>
      success({ coords: { latitude: 13.1234564, longitude: 100.6543214 } } as GeolocationPosition),
    );
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition } });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/equipment/A1', Equipment);
    expect(getCurrentPosition).toHaveBeenCalledOnce();
    expect(harness.routeNativeElement?.querySelector('.gps-value')?.textContent)
      .toContain('13.123456, 100.654321');
  });

  it('keeps stored coordinates on save failure and replaces them only after a successful save', async () => {
    getByEquipmentCode.mockReturnValue(of({
      id: 1, equipment_code: 'A1', category: {}, brand: {}, buildings: [],
      latitude: 13, longitude: 100,
    }));
    const response = new Subject<{ latitude: number; longitude: number }>();
    updateGps.mockReturnValueOnce(throwError(() => ({ error: { error: 'บันทึกไม่สำเร็จ' } })))
      .mockReturnValueOnce(response);
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/equipment/A1', Equipment);
    const button = harness.routeNativeElement?.querySelector('.gps-save-button') as HTMLButtonElement;
    button.click();
    harness.detectChanges();
    expect(harness.routeNativeElement?.textContent).toContain('13.000000, 100.000000');
    expect(harness.routeNativeElement?.textContent).toContain('บันทึกไม่สำเร็จ');
    expect(updateGps).toHaveBeenCalledWith(1, { latitude: 13.123456, longitude: 100.654321 });
    button.click();
    harness.detectChanges();
    expect(harness.routeNativeElement?.textContent).toContain('13.000000, 100.000000');
    response.next({ latitude: 13.123456, longitude: 100.654321 });
    response.complete();
    harness.detectChanges();
    expect(harness.routeNativeElement?.textContent).toContain('13.123456, 100.654321');
  });

  it('saves fresh coordinates to the asset and allows repeated updates', async () => {
    let latitude = 13.1234564;
    const getCurrentPosition = vi.fn((success: PositionCallback) =>
      success({ coords: { latitude, longitude: 100.6543214 } } as GeolocationPosition),
    );
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition } });
    const response = new Subject<{ latitude: number; longitude: number }>();
    updateGps.mockReturnValueOnce(response).mockReturnValueOnce(of({ latitude: 0, longitude: 100.654321 }));
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/equipment/A1', Equipment);
    const button = harness.routeNativeElement?.querySelector('.gps-save-button') as HTMLButtonElement;
    expect(button.closest('.gps-value')?.textContent).toContain('13.123456, 100.654321');
    expect(updateGps).not.toHaveBeenCalled();
    button.click();
    harness.detectChanges();
    expect(updateGps).toHaveBeenCalledWith(1, { latitude: 13.123456, longitude: 100.654321 });
    expect(button.disabled).toBe(true);
    response.next({ latitude: 13.123456, longitude: 100.654321 });
    response.complete();
    harness.detectChanges();
    expect(harness.routeNativeElement?.textContent).toContain('บันทึกพิกัดปัจจุบันแล้ว');
    latitude = 0;
    button.click();
    harness.detectChanges();
    expect(updateGps).toHaveBeenLastCalledWith(1, { latitude: 0, longitude: 100.654321 });
    expect(getCurrentPosition).toHaveBeenCalledTimes(3);
    expect(getCurrentPosition).toHaveBeenCalledWith(
      expect.any(Function), expect.any(Function), expect.objectContaining({ maximumAge: 0 }),
    );
    expect(harness.routeNativeElement?.textContent).toContain('0.000000, 100.654321');
  });

  it('reports location and save failures and permits retrying', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/equipment/A1', Equipment);
    const button = harness.routeNativeElement?.querySelector('.gps-save-button') as HTMLButtonElement;
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition: (_success: PositionCallback, error: PositionErrorCallback) => error({ code: 1 } as GeolocationPositionError) },
    });
    button.click();
    harness.detectChanges();
    expect(harness.routeNativeElement?.textContent).toContain('ผู้ใช้ไม่อนุญาตการเข้าถึงตำแหน่ง');
    expect(updateGps).not.toHaveBeenCalled();
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition: (success: PositionCallback) => success({ coords: { latitude: 13, longitude: 100 } } as GeolocationPosition) },
    });
    updateGps.mockReturnValueOnce(throwError(() => ({ error: { error: 'บันทึกไม่สำเร็จ' } })));
    button.click();
    harness.detectChanges();
    expect(harness.routeNativeElement?.textContent).toContain('บันทึกไม่สำเร็จ');
    expect(button.disabled).toBe(false);
  });

  it('ignores a pending location request after switching equipment', async () => {
    let pending: PositionCallback | undefined;
    let calls = 0;
    const position = { coords: { latitude: 13, longitude: 100 } } as GeolocationPosition;
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        getCurrentPosition: (success: PositionCallback) => {
          if (++calls === 2) pending = success;
          else success(position);
        },
      },
    });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/equipment/A1', Equipment);
    (harness.routeNativeElement?.querySelector('.gps-save-button') as HTMLButtonElement).click();
    expect(pending).toBeDefined();
    await harness.navigateByUrl('/equipment/A2', Equipment);
    pending?.(position);
    harness.detectChanges();
    expect(updateGps).not.toHaveBeenCalled();
    expect(harness.routeNativeElement?.textContent).not.toContain('บันทึกพิกัดปัจจุบันแล้ว');
  });

  it(
    'passes the displayed equipment coordinates to OM without saving automatically',
    async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/equipment/A1', Equipment);
      expect(harness.routeNativeElement?.textContent).toContain('13.123456, 100.654321');
      (harness.routeNativeElement?.querySelector('.om-button') as HTMLAnchorElement).click();
      await harness.fixture.whenStable();
      harness.detectChanges();

      (harness.routeNativeElement?.querySelector('.om-job') as HTMLButtonElement).click();
      harness.detectChanges();
      expect(harness.routeNativeElement?.textContent).toContain(
        'พิกัดจากหน้าเครื่องจักร: 13.123456, 100.654321',
      );
      expect(update).not.toHaveBeenCalled();
      const buttons = Array.from(harness.routeNativeElement?.querySelectorAll('button') ?? []);
      const save = buttons.find((button) => button.textContent?.trim() === 'บันทึกพิกัด GPS');
      expect(save).toBeDefined();
      save!.click();
      expect(update).toHaveBeenCalledWith(
        5,
        expect.objectContaining({
          recordType: 'OM',
          latitude: 13.123456,
          longitude: 100.654321,
        }),
      );
    },
  );

  it('passes the displayed stored coordinates to OM', async () => {
    getByEquipmentCode.mockReturnValue(of({
      id: 1, equipment_code: 'A1', category: {}, brand: {}, buildings: [],
      latitude: 0, longitude: 100.123456,
    }));
    const getCurrentPosition = vi.fn();
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition } });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/equipment/A1', Equipment);
    (harness.routeNativeElement?.querySelector('.om-button') as HTMLAnchorElement).click();
    await harness.fixture.whenStable();
    harness.detectChanges();
    (harness.routeNativeElement?.querySelector('.om-job') as HTMLButtonElement).click();
    harness.detectChanges();
    expect(harness.routeNativeElement?.textContent)
      .toContain('พิกัดจากหน้าเครื่องจักร: 0.000000, 100.123456');
    expect(getCurrentPosition).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it('loads current GPS in PM instead of using the equipment page coordinates', async () => {
    getByEquipmentCode.mockReturnValue(of({
      id: 1, equipment_code: 'A1', category: {}, brand: {}, buildings: [],
      latitude: 0, longitude: 100.123456,
    }));
    const getCurrentPosition = vi.fn((success: PositionCallback) =>
      success({ coords: { latitude: 13, longitude: 100 } } as GeolocationPosition),
    );
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition } });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/equipment/A1', Equipment);
    expect(getCurrentPosition).not.toHaveBeenCalled();
    (harness.routeNativeElement?.querySelector('.pm-button') as HTMLAnchorElement).click();
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(getCurrentPosition).toHaveBeenCalledOnce();
    expect(harness.routeNativeElement?.textContent).toContain('13.000000, 100.000000');
    expect(harness.routeNativeElement?.textContent).toContain('พิกัดการทำงานไม่อยู่ในระยะของเครื่องจักร');
    expect(harness.routeNativeElement?.textContent).not.toContain('บันทึกพิกัด GPS');
    expect(update).not.toHaveBeenCalled();
  });
});
