import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';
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
  const originalGeolocation = Object.getOwnPropertyDescriptor(navigator, 'geolocation');

  beforeEach(() => {
    update.mockClear();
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
            getByEquipmentCode: () =>
              of({
                id: 1,
                equipment_code: 'A1',
                category: {},
                brand: {},
                buildings: [],
              }),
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

  it.each([
    ['pm-button', 'PM'],
    ['om-button', 'OM'],
  ])(
    'passes the displayed equipment coordinates to %s without saving automatically',
    async (link, type) => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/equipment/A1', Equipment);
      expect(harness.routeNativeElement?.textContent).toContain('13.123456, 100.654321');
      (harness.routeNativeElement?.querySelector(`.${link}`) as HTMLAnchorElement).click();
      await harness.fixture.whenStable();
      harness.detectChanges();

      if (type === 'OM') {
        (harness.routeNativeElement?.querySelector('.om-job') as HTMLButtonElement).click();
        harness.detectChanges();
      }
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
          recordType: type,
          latitude: 13.123456,
          longitude: 100.654321,
        }),
      );
    },
  );
});
