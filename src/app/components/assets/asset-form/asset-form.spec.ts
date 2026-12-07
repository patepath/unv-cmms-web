import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { AssetService } from '../../../services/asset.service';
import { BrandService } from '../../../services/brand.service';
import { BuildingService } from '../../../services/building.service';
import { CategoryService } from '../../../services/category.service';
import { ServiceRecordService } from '../../../services/service-record.service';
import { WorkOrderService } from '../../../services/work-order.service';
import { AssetForm } from './asset-form';

describe('AssetForm work order history', () => {
  it('shows only orders linked by asset ID, even when the equipment code changes', async () => {
    await TestBed.configureTestingModule({
      imports: [AssetForm],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParamMap: convertToParamMap({}) },
            queryParamMap: of(convertToParamMap({ id: '1' })),
          },
        },
        {
          provide: AssetService,
          useValue: {
            get: () => of({ id: 1, equipment_code: 'new-code', buildings: [], category_id: null }),
          },
        },
        { provide: BuildingService, useValue: { get: () => of([]) } },
        { provide: CategoryService, useValue: { get: () => of([]) } },
        { provide: BrandService, useValue: {} },
        { provide: ServiceRecordService, useValue: { getByAssetIdAndType: () => of([]) } },
        {
          provide: WorkOrderService,
          useValue: {
            get: () =>
              of([
                {
                  id: 1,
                  assetId: 1,
                  details: 'matched',
                  scheduledDate: '2026-01-01',
                  time: '09:00',
                },
                { id: 2, assetId: 2, details: 'other', scheduledDate: '2026-01-01', time: '09:00' },
                {
                  id: 3,
                  assetId: null,
                  details: 'unlinked',
                  scheduledDate: '2026-01-01',
                  time: '09:00',
                },
              ]),
          },
        },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(AssetForm);
    fixture.detectChanges();
    const workOrderTab = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
    ).find((button) => button.textContent?.includes('ประวัติ Work Order'));
    if (!workOrderTab) throw new Error('Work Order history tab not found');
    workOrderTab.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('matched');
    expect(fixture.nativeElement.textContent).not.toContain('other');
    expect(fixture.nativeElement.textContent).not.toContain('unlinked');
  });

  it('opens the selected PM history row in a new browser tab', async () => {
    await TestBed.configureTestingModule({
      imports: [AssetForm],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParamMap: convertToParamMap({}) },
            queryParamMap: of(convertToParamMap({ id: '1' })),
          },
        },
        {
          provide: AssetService,
          useValue: {
            get: () => of({ id: 1, equipment_code: 'A1', buildings: [], category_id: null }),
          },
        },
        { provide: BuildingService, useValue: { get: () => of([]) } },
        { provide: CategoryService, useValue: { get: () => of([]) } },
        { provide: BrandService, useValue: {} },
        {
          provide: ServiceRecordService,
          useValue: {
            getByAssetIdAndType: (_id: number, type: string) =>
              of(
                type === 'PM'
                  ? [
                      {
                        id: 5,
                        serviceDate: '2026-03-02T09:00:00Z',
                        details: 'PM แรก',
                        workLog: '',
                        isCompleted: false,
                      },
                      {
                        id: 6,
                        serviceDate: '2026-03-03T09:00:00Z',
                        details: 'PM ที่สอง',
                        workLog: '',
                        isCompleted: true,
                      },
                    ]
                  : [],
              ),
          },
        },
        { provide: WorkOrderService, useValue: { get: () => of([]) } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(AssetForm);
    fixture.detectChanges();
    const pmTab = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.includes('ประวัติ PM'));
    if (!pmTab) throw new Error('PM history tab not found');
    pmTab.click();
    fixture.detectChanges();
    const rows = fixture.nativeElement.querySelectorAll(
      '.history-row',
    ) as NodeListOf<HTMLTableRowElement>;
    const link = rows[1].querySelector('a') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('/admin/pm-history/6');
    expect(link.target).toBe('_blank');
    expect(link.rel).toBe('opener');
    const click = vi.spyOn(link, 'click').mockImplementation(() => {});
    rows[1].click();
    expect(click).toHaveBeenCalledOnce();
  });

  it('opens the selected Work Order and OM history rows in new browser tabs', async () => {
    await TestBed.configureTestingModule({
      imports: [AssetForm],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParamMap: convertToParamMap({}) },
            queryParamMap: of(convertToParamMap({ id: '1' })),
          },
        },
        {
          provide: AssetService,
          useValue: {
            get: () => of({ id: 1, equipment_code: 'A1', buildings: [], category_id: null }),
          },
        },
        { provide: BuildingService, useValue: { get: () => of([]) } },
        { provide: CategoryService, useValue: { get: () => of([]) } },
        { provide: BrandService, useValue: {} },
        {
          provide: ServiceRecordService,
          useValue: {
            getByAssetIdAndType: (_id: number, type: string) =>
              of(
                type === 'OM'
                  ? [
                      {
                        id: 8,
                        serviceDate: '2026-03-02T09:00:00Z',
                        details: 'OM',
                        workLog: '',
                        isCompleted: true,
                      },
                    ]
                  : [],
              ),
          },
        },
        {
          provide: WorkOrderService,
          useValue: {
            get: () =>
              of([
                { id: 7, assetId: 1, scheduledDate: '2026-03-02', time: '09:00', details: 'งาน' },
              ]),
          },
        },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(AssetForm);
    fixture.detectChanges();
    for (const [tabName, expectedUrl] of [
      ['ประวัติ Work Order', '/admin/work-order-history/7'],
      ['ประวัติ OM', '/admin/om-history/8'],
    ]) {
      const tab = Array.from(
        fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
      ).find((button) => button.textContent?.includes(tabName));
      if (!tab) throw new Error(`History tab not found: ${tabName}`);
      tab.click();
      fixture.detectChanges();
      const row = fixture.nativeElement.querySelector('.history-row') as HTMLTableRowElement;
      const link = row.querySelector('a') as HTMLAnchorElement;
      expect(link.getAttribute('href')).toBe(expectedUrl);
      expect(link.target).toBe('_blank');
      expect(link.rel).toBe('opener');
      const click = vi.spyOn(link, 'click').mockImplementation(() => {});
      row.click();
      expect(click).toHaveBeenCalledOnce();
    }
  });

  describe('AssetForm GPS coordinates', () => {
    async function setup(
      editing: boolean,
      latitude: number | null = null,
      longitude: number | null = null,
    ) {
      const assetService = {
        get: vi.fn().mockReturnValue(
          of({
            id: 1,
            equipment_code: 'A1',
            buildings: [],
            category_id: null,
            latitude,
            longitude,
          }),
        ),
        create: vi.fn().mockReturnValue(of({})),
        update: vi.fn().mockReturnValue(of({})),
      };
      await TestBed.configureTestingModule({
        imports: [AssetForm],
        providers: [
          provideRouter([]),
          {
            provide: ActivatedRoute,
            useValue: {
              snapshot: { queryParamMap: convertToParamMap({}) },
              queryParamMap: of(convertToParamMap(editing ? { id: '1' } : {})),
            },
          },
          { provide: AssetService, useValue: assetService },
          { provide: BuildingService, useValue: { get: () => of([]) } },
          { provide: CategoryService, useValue: { get: () => of([]) } },
          { provide: BrandService, useValue: {} },
          { provide: ServiceRecordService, useValue: { getByAssetIdAndType: () => of([]) } },
          { provide: WorkOrderService, useValue: { get: () => of([]) } },
        ],
      }).compileComponents();
      vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      const fixture = TestBed.createComponent(AssetForm);
      fixture.detectChanges();
      return { fixture, assetService };
    }

    it('creates an asset with coordinates entered after the location field', async () => {
      const { fixture, assetService } = await setup(false);
      const inputs = Array.from(
        fixture.nativeElement.querySelectorAll('input'),
      ) as HTMLInputElement[];
      expect(inputs.findIndex((input) => input.id === 'latitude')).toBe(
        inputs.findIndex((input) => input.id === 'location') + 1,
      );
      const latitude = fixture.nativeElement.querySelector('#latitude') as HTMLInputElement;
      const longitude = fixture.nativeElement.querySelector('#longitude') as HTMLInputElement;
      latitude.value = '0';
      longitude.value = '100.123456';
      latitude.dispatchEvent(new Event('input'));
      longitude.dispatchEvent(new Event('input'));
      fixture.componentInstance.save();
      expect(assetService.create).toHaveBeenCalledWith(
        expect.objectContaining({
          latitude: 0,
          longitude: 100.123456,
        }),
      );
    });

    it('loads stored coordinates for editing and permits clearing both', async () => {
      const { fixture, assetService } = await setup(true, 13.123456, 100.654321);
      const form = fixture.componentInstance.assetForm;
      expect(form.controls.latitude.value).toBe(13.123456);
      expect(form.controls.longitude.value).toBe(100.654321);
      expect((fixture.nativeElement.querySelector('#latitude') as HTMLInputElement).value).toBe(
        '13.123456',
      );
      form.patchValue({ latitude: null, longitude: null });
      fixture.componentInstance.save();
      expect(assetService.update).toHaveBeenCalledWith(
        1,
        expect.objectContaining({
          latitude: null,
          longitude: null,
        }),
      );
    });

    it('allows blank coordinates and rejects incomplete or out-of-range values', async () => {
      const { fixture, assetService } = await setup(false);
      const form = fixture.componentInstance.assetForm;
      expect(form.valid).toBe(true);
      form.patchValue({ latitude: 13, longitude: null });
      fixture.componentInstance.save();
      fixture.detectChanges();
      expect(assetService.create).not.toHaveBeenCalled();
      expect(fixture.nativeElement.textContent).toContain('กรุณาระบุพิกัดทั้งสองค่า');
      form.patchValue({ latitude: 91, longitude: 100 });
      fixture.componentInstance.save();
      expect(assetService.create).not.toHaveBeenCalled();
      form.patchValue({ latitude: 13, longitude: -181 });
      fixture.componentInstance.save();
      expect(assetService.create).not.toHaveBeenCalled();
      form.patchValue({ latitude: null, longitude: null });
      fixture.componentInstance.save();
      expect(assetService.create).toHaveBeenCalledWith(
        expect.objectContaining({
          latitude: null,
          longitude: null,
        }),
      );
    });
  });

  describe('AssetForm pagination return', () => {
    it('returns to the selected category and page when exiting edit', async () => {
      await TestBed.configureTestingModule({
        imports: [AssetForm],
        providers: [
          provideRouter([]),
          {
            provide: ActivatedRoute,
            useValue: {
              snapshot: {
                queryParamMap: convertToParamMap({
                  selectedCategoryId: '2',
                  page: '3',
                }),
              },
              queryParamMap: of(convertToParamMap({ selectedCategoryId: '2', page: '3' })),
            },
          },
          { provide: AssetService, useValue: {} },
          { provide: BuildingService, useValue: { get: () => of([]) } },
          { provide: BrandService, useValue: { getByCategory: () => of([]) } },
          { provide: CategoryService, useValue: { get: () => of([]) } },
          { provide: ServiceRecordService, useValue: {} },
          { provide: WorkOrderService, useValue: {} },
        ],
      }).compileComponents();
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      const fixture = TestBed.createComponent(AssetForm);
      fixture.detectChanges();

      fixture.componentInstance.cancel();
      expect(navigate).toHaveBeenCalledWith(['/admin/assets-list'], {
        queryParams: { selectedCategoryId: 2, page: 3 },
      });
    });
  });
});
