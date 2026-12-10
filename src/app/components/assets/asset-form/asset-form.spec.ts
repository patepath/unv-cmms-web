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

type AssetFormValues = ReturnType<AssetForm['assetForm']['getRawValue']>;

type CategoryRoundTrip = {
  categoryId: number;
  formValues: Partial<AssetFormValues>;
  savedSpecs: Record<string, unknown>;
  expectedForm: Partial<AssetFormValues>;
};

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
        { provide: BrandService, useValue: { getByCategory: () => of([]) } },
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
        { provide: BrandService, useValue: { getByCategory: () => of([]) } },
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
        { provide: BrandService, useValue: { getByCategory: () => of([]) } },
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
      assetOverrides: Record<string, unknown> = {},
      brands: {
        id: number;
        name: string;
        category_id: number;
        category: { id: number; name: string; group: string };
      }[] = [],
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
            ...assetOverrides,
          }),
        ),
        create: vi.fn((draft: unknown) => of(draft)),
        update: vi.fn((_id: number, draft: unknown) => of(draft)),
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
          { provide: BrandService, useValue: { getByCategory: () => of(brands) } },
          { provide: ServiceRecordService, useValue: { getByAssetIdAndType: () => of([]) } },
          { provide: WorkOrderService, useValue: { get: () => of([]) } },
        ],
      }).compileComponents();
      vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      const fixture = TestBed.createComponent(AssetForm);
      fixture.detectChanges();
      return { fixture, assetService };
    }

    const pumpSpec = (overrides: Record<string, unknown> = {}) => ({
      id: 0,
      pump_application: 'สปริงเกอร์',
      drive_type: '',
      motor_brand: '',
      motor_model: '',
      power_rating: null,
      power_unit: 'HP',
      motor_rpm: '',
      pump_brand: '',
      pump_model: '',
      flow_rate: '',
      flow_rate_unit: 'l/min',
      pressure_tank_capacity: '0',
      jockey_pump_specs: '',
      battery_specs: '',
      ...overrides,
    });

    const categoryRoundTrips: CategoryRoundTrip[] = [
      {
        categoryId: 1,
        formValues: { tr_type: 'Oil Type', rate_capacity: '100', protection_equipment: 'RMU' },
        savedSpecs: {
          spec_transformer_id: null,
          spec_transformer: {
            id: 0,
            transformer_type: 'Oil Type',
            rated_capacity_kva: '100',
            unit_of_capacity: 'kVA',
            hv_protection_equipment: 'RMU',
          },
        },
        expectedForm: {
          tr_type: 'Oil Type',
          rate_capacity: '100',
          protection_equipment: 'RMU',
        },
      },
      {
        categoryId: 2,
        formValues: { main_type: 'MCCB', rate_current: '400' },
        savedSpecs: {
          spec_electrical_panel_id: null,
          spec_electrical_panel: { id: 0, main_type: 'MCCB', rate_current: 400 },
        },
        expectedForm: { main_type: 'MCCB', rate_current: '400' },
      },
      {
        categoryId: 3,
        formValues: {
          engine_model: 'GX-100',
          engine_power_hp: 150,
          engine_power_kw: 110,
          alternative_brand: 103,
          alternative_model: 'ALT-100',
          base_rating_kva: 125,
          base_rating_kw: 100,
          fuel_tank_capacity: 500,
        },
        savedSpecs: {
          spec_generator_id: null,
          spec_generator: {
            id: 0,
            engine_model: 'GX-100',
            engine_power_hp: 150,
            engine_power_kw: 110,
            alternator_brand: 'Brand 3',
            alternator_model: 'ALT-100',
            base_rating_kva: 125,
            base_rating_kw: 100,
            fuel_tank_capacity: 500,
          },
        },
        expectedForm: {
          engine_model: 'GX-100',
          engine_power_hp: 150,
          engine_power_kw: 110,
          alternative_brand: 103,
          alternative_model: 'ALT-100',
          base_rating_kva: 125,
          base_rating_kw: 100,
          fuel_tank_capacity: 500,
        },
      },
      {
        categoryId: 4,
        formValues: {
          motor_model: 'M-4',
          motor_power_hp: 4,
          pump_brand: 104,
          pump_model: 'P-4',
          flow_rate_min: '40',
          flow_rate_max: '80',
        },
        savedSpecs: {
          spec_pump_id: null,
          spec_pump: pumpSpec({
            pump_application: 'ส่งน้ำ',
            motor_model: 'M-4',
            power_rating: 4,
            pump_brand: 'Brand 4',
            pump_model: 'P-4',
            flow_rate: '40-80',
          }),
        },
        expectedForm: {
          motor_model: 'M-4',
          motor_power_hp: 4,
          pump_brand: 104,
          pump_model: 'P-4',
          flow_rate_min: '40',
          flow_rate_max: '80',
        },
      },
      {
        categoryId: 5,
        formValues: {
          motor_model: 'M-5',
          motor_power_hp: 5,
          pump_brand: 105,
          pump_model: 'P-5',
          flow_rate_min: '50',
          flow_rate_max: '100',
          pressure_tank_capacity: 300,
        },
        savedSpecs: {
          spec_pump_id: null,
          spec_pump: pumpSpec({
            pump_application: 'เพิ่มแรงดัน',
            motor_model: 'M-5',
            power_rating: 5,
            pump_brand: 'Brand 5',
            pump_model: 'P-5',
            flow_rate: '50-100',
            pressure_tank_capacity: '300',
          }),
        },
        expectedForm: {
          motor_model: 'M-5',
          motor_power_hp: 5,
          pump_brand: 105,
          pump_model: 'P-5',
          flow_rate_min: '50',
          flow_rate_max: '100',
          pressure_tank_capacity: 300,
        },
      },
      {
        categoryId: 6,
        formValues: {
          diesel_engine_model: 'D-6',
          diesel_engine_power_hp: 60,
          fire_pump_brand: 106,
          fire_pump_model: 'FP-6',
          fire_pump_flow_rate: 600,
        },
        savedSpecs: {
          spec_pump_id: null,
          spec_pump: pumpSpec({
            pump_application: 'ดับเพลิง',
            motor_model: 'D-6',
            power_rating: 60,
            pump_brand: 'Brand 6',
            pump_model: 'FP-6',
            flow_rate: '600',
            flow_rate_unit: 'm3/hr',
          }),
        },
        expectedForm: {
          diesel_engine_model: 'D-6',
          diesel_engine_power_hp: 60,
          fire_pump_brand: 106,
          fire_pump_model: 'FP-6',
          fire_pump_flow_rate: 600,
        },
      },
      {
        categoryId: 7,
        formValues: {
          motor_model: 'M-7',
          motor_power_hp: 7,
          blower_brand: 107,
          blower_model: 'B-7',
          blower_airflow_capacity: 700,
          blower_airflow_capacity_unit: 'm3/hr',
        },
        savedSpecs: {
          spec_pump_id: null,
          spec_pump: pumpSpec({
            pump_application: 'เติมอากาศ',
            motor_model: 'M-7',
            power_rating: 7,
            pump_brand: 'Brand 7',
            pump_model: 'B-7',
            flow_rate: '700',
            flow_rate_unit: 'm3/hr',
          }),
        },
        expectedForm: {
          motor_model: 'M-7',
          motor_power_hp: 7,
          blower_brand: 107,
          blower_model: 'B-7',
          blower_airflow_capacity: 700,
          blower_airflow_capacity_unit: 'm3/hr',
        },
      },
      {
        categoryId: 8,
        formValues: { motor_model: 'M-8', motor_power_hp: 8, flow_rate: '800' },
        savedSpecs: {
          spec_pump_id: null,
          spec_pump: pumpSpec({
            motor_model: 'M-8',
            power_rating: 8,
            flow_rate: '800',
          }),
        },
        expectedForm: { motor_model: 'M-8', motor_power_hp: 8, flow_rate: '800' },
      },
      {
        categoryId: 9,
        formValues: {
          motor_model: 'M-9',
          motor_power_hp: 9,
          flow_rate: '900',
          rpm: 90,
          voltage: 220,
          phase: 3,
        },
        savedSpecs: {
          spec_paddle_wheel_id: null,
          spec_paddle_wheel: {
            id: 0,
            model: 'M-9',
            power_rating: '9',
            flow_rate: '900',
            rpm_energy_source: '90 RPM; 220 V; Phase 3',
          },
        },
        expectedForm: {
          motor_model: 'M-9',
          motor_power_hp: 9,
          flow_rate: '900',
          rpm: 90,
          voltage: 220,
          phase: 3,
        },
      },
      {
        categoryId: 10,
        formValues: {
          motor_model: 'M-10',
          motor_power_hp: 10,
          pump_brand: 110,
          pump_model: 'P-10',
          flow_rate_min: '100',
          flow_rate_max: '200',
        },
        savedSpecs: {
          spec_pump_id: null,
          spec_pump: pumpSpec({
            motor_model: 'M-10',
            power_rating: 10,
            pump_brand: 'Brand 10',
            pump_model: 'P-10',
            flow_rate: '100-200',
          }),
        },
        expectedForm: {
          motor_model: 'M-10',
          motor_power_hp: 10,
          pump_brand: 110,
          pump_model: 'P-10',
          flow_rate_min: '100',
          flow_rate_max: '200',
        },
      },
      {
        categoryId: 11,
        formValues: {
          diesel_engine_model: 'D-11',
          diesel_engine_power_hp: 110,
          water_pump_model: 'WP-11',
          battery: '12V',
        },
        savedSpecs: {
          spec_pump_id: null,
          spec_pump: pumpSpec({
            pump_application: 'สูบน้ำเครื่องยนต์',
            drive_type: 'Diesel',
            motor_model: 'D-11',
            power_rating: 110,
            pump_model: 'WP-11',
            battery_specs: '12V',
          }),
        },
        expectedForm: {
          diesel_engine_model: 'D-11',
          diesel_engine_power_hp: 110,
          water_pump_model: 'WP-11',
          battery: '12V',
        },
      },
      {
        categoryId: 12,
        formValues: {
          motor_model: 'M-12',
          motor_power_hp: 12,
          water_pump_model: 'WP-12',
          flow_rate: '1200',
          rpm: 120,
        },
        savedSpecs: {
          spec_pump_id: null,
          spec_pump: pumpSpec({
            pump_application: 'สูบน้ำไฟฟ้า',
            drive_type: 'Electric',
            motor_model: 'M-12',
            power_rating: 12,
            pump_model: 'WP-12',
            flow_rate: '1200',
            motor_rpm: '120',
          }),
        },
        expectedForm: {
          motor_model: 'M-12',
          motor_power_hp: 12,
          water_pump_model: 'WP-12',
          flow_rate: '1200',
          rpm: 120,
        },
      },
      {
        categoryId: 13,
        formValues: {
          fcp_model: 'FCP-13',
          cabinet_total: 13,
          annuciator_brand: 113,
          battery: '24V',
        },
        savedSpecs: {
          spec_fire_alarm_id: null,
          spec_fire_alarm: {
            id: 0,
            system_type: 'แจ้งเหตุเพลิงไหม้',
            fcp_model: 'FCP-13',
            cabinet_count: 13,
            annunciator_brand: 'Brand 13',
            battery_specs: '24V',
          },
        },
        expectedForm: {
          fcp_model: 'FCP-13',
          cabinet_total: 13,
          annuciator_brand: 113,
          battery: '24V',
        },
      },
      {
        categoryId: 14,
        formValues: {
          fcp_model: 'FCP-14',
          cabinet_total: 14,
          annuciator_brand: 114,
          battery: '48V',
        },
        savedSpecs: {
          spec_fire_alarm_id: null,
          spec_fire_alarm: {
            id: 0,
            system_type: 'ดับเพลิงชะลอ',
            fcp_model: 'FCP-14',
            cabinet_count: 14,
            annunciator_brand: 'Brand 14',
            battery_specs: '48V',
          },
        },
        expectedForm: {
          fcp_model: 'FCP-14',
          cabinet_total: 14,
          annuciator_brand: 114,
          battery: '48V',
        },
      },
    ];

    it.each(categoryRoundTrips)(
      'saves category $categoryId specifications',
      async ({ categoryId, formValues, savedSpecs }) => {
        const brand = {
          id: categoryId + 100,
          name: `Brand ${categoryId}`,
          category_id: categoryId,
          category: { id: categoryId, name: '', group: '' },
        };
        const { fixture, assetService } = await setup(false, null, null, {}, [brand]);
        fixture.componentInstance.assetForm.patchValue({
          category_id: categoryId,
          ...formValues,
        });

        fixture.componentInstance.save();

        expect(assetService.create).toHaveBeenCalledOnce();
        expect(assetService.create.mock.calls[0]?.[0]).toMatchObject({
          category_id: categoryId,
          ...savedSpecs,
        });
      },
    );

    it.each(categoryRoundTrips)(
      'loads category $categoryId specifications for editing',
      async ({ categoryId, savedSpecs, expectedForm }) => {
        const brandId = categoryId + 100;
        const brand = {
          id: brandId,
          name: `Brand ${categoryId}`,
          category_id: categoryId,
          category: { id: categoryId, name: '', group: '' },
        };
        const { fixture } = await setup(
          true,
          null,
          null,
          { category_id: categoryId, ...savedSpecs },
          [brand],
        );
        const form = fixture.componentInstance.assetForm;

        expect(form.controls.category_id.value).toBe(categoryId);
        expect(form.getRawValue()).toMatchObject(expectedForm);
      },
    );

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

    it('renders spec fields from configuration for the selected category', async () => {
      const { fixture } = await setup(false);
      fixture.componentInstance.assetForm.controls.category_id.setValue(1);
      fixture.detectChanges();
      const trType = fixture.nativeElement.querySelector('#tr_type') as HTMLSelectElement;
      expect(trType).toBeTruthy();
      expect(trType.textContent).toContain('Dry Type');
      expect(fixture.nativeElement.querySelector('#rate_capacity')).toBeTruthy();

      fixture.componentInstance.assetForm.controls.category_id.setValue(6);
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('#tr_type')).toBeNull();
      expect(fixture.nativeElement.querySelector('#diesel_engine_model')).toBeTruthy();
      expect(fixture.nativeElement.querySelector('#fire_pump_flow_rate')).toBeTruthy();
    });

    it('includes transformer specifications when category 1 is selected', async () => {
      const { fixture, assetService } = await setup(false);
      fixture.componentInstance.assetForm.patchValue({
        category_id: 1,
        tr_type: 'Oil Type',
        rate_capacity: '100',
        protection_equipment: 'RMU',
      });

      fixture.componentInstance.save();

      expect(assetService.create).toHaveBeenCalledWith(
        expect.objectContaining({
          spec_transformer: {
            id: 0,
            transformer_type: 'Oil Type',
            rated_capacity_kva: '100',
            unit_of_capacity: 'kVA',
            hv_protection_equipment: 'RMU',
          },
        }),
      );
    });

    it('lists loaded brands in the alternator brand select and saves the brand name', async () => {
      const { fixture, assetService } = await setup(false);
      const component = fixture.componentInstance;
      component.assetForm.patchValue({ category_id: 3 });
      component.brands = [
        { id: 7, name: 'Cummins', category_id: 3, category: { id: 3, name: '', group: '' } },
      ];
      fixture.detectChanges();

      const select = fixture.nativeElement.querySelector('#alternative_brand') as HTMLSelectElement;
      expect(select).toBeTruthy();
      expect(select.textContent).toContain('Cummins');

      component.assetForm.patchValue({ alternative_brand: 7 });
      component.save();

      expect(assetService.create).toHaveBeenCalledWith(
        expect.objectContaining({
          spec_generator: expect.objectContaining({ alternator_brand: 'Cummins' }),
        }),
      );
    });

    it('lists loaded brands in the water pump brand select and saves the brand name', async () => {
      const { fixture, assetService } = await setup(false);
      const component = fixture.componentInstance;
      component.assetForm.patchValue({ category_id: 4 });
      component.brands = [
        { id: 9, name: 'Grundfos', category_id: 4, category: { id: 4, name: '', group: '' } },
      ];
      fixture.detectChanges();

      const select = fixture.nativeElement.querySelector('#pump_brand') as HTMLSelectElement;
      expect(select).toBeTruthy();
      expect(select.textContent).toContain('Grundfos');

      component.assetForm.patchValue({ pump_brand: 9 });
      component.save();

      expect(assetService.create).toHaveBeenCalledWith(
        expect.objectContaining({
          spec_pump: expect.objectContaining({ pump_brand: 'Grundfos' }),
        }),
      );
    });

    it('lists loaded brands in the booster pump brand select and saves the brand name', async () => {
      const { fixture, assetService } = await setup(false);
      const component = fixture.componentInstance;
      component.assetForm.patchValue({ category_id: 5 });
      component.brands = [
        { id: 11, name: 'Ebara', category_id: 5, category: { id: 5, name: '', group: '' } },
      ];
      fixture.detectChanges();

      const select = fixture.nativeElement.querySelector('#pump_brand') as HTMLSelectElement;
      expect(select).toBeTruthy();
      expect(select.textContent).toContain('Ebara');

      component.assetForm.patchValue({ pump_brand: 11 });
      component.save();

      expect(assetService.create).toHaveBeenCalledWith(
        expect.objectContaining({
          spec_pump: expect.objectContaining({ pump_brand: 'Ebara' }),
        }),
      );
    });

    it('lists loaded brands in the sprinkler pump brand select and saves the brand name', async () => {
      const { fixture, assetService } = await setup(false);
      const component = fixture.componentInstance;
      component.assetForm.patchValue({ category_id: 10 });
      component.brands = [
        { id: 13, name: 'Rain Bird', category_id: 10, category: { id: 10, name: '', group: '' } },
      ];
      fixture.detectChanges();

      const select = fixture.nativeElement.querySelector('#pump_brand') as HTMLSelectElement;
      expect(select).toBeTruthy();
      expect(select.textContent).toContain('Rain Bird');

      component.assetForm.patchValue({ pump_brand: 13 });
      component.save();

      expect(assetService.create).toHaveBeenCalledWith(
        expect.objectContaining({
          spec_pump: expect.objectContaining({ pump_brand: 'Rain Bird' }),
        }),
      );
    });

    it('lists loaded brands in the fire pump brand select and saves the brand name', async () => {
      const { fixture, assetService } = await setup(false);
      const component = fixture.componentInstance;
      component.assetForm.patchValue({ category_id: 6 });
      component.brands = [
        { id: 15, name: 'Naffco', category_id: 6, category: { id: 6, name: '', group: '' } },
      ];
      fixture.detectChanges();

      const select = fixture.nativeElement.querySelector('#fire_pump_brand') as HTMLSelectElement;
      expect(select).toBeTruthy();
      expect(select.textContent).toContain('Naffco');

      component.assetForm.patchValue({
        fire_pump_brand: 15,
        fire_pump_model: 'FP-1',
        diesel_engine_model: 'D-1',
      });
      component.save();

      expect(assetService.create).toHaveBeenCalledWith(
        expect.objectContaining({
          spec_pump: expect.objectContaining({
            pump_brand: 'Naffco',
            pump_model: 'FP-1',
            motor_model: 'D-1',
          }),
        }),
      );
    });

    it('lists loaded brands in the blower brand select and saves the brand name', async () => {
      const { fixture, assetService } = await setup(false);
      const component = fixture.componentInstance;
      component.assetForm.patchValue({ category_id: 7 });
      component.brands = [
        { id: 17, name: 'Tsurumi', category_id: 7, category: { id: 7, name: '', group: '' } },
      ];
      fixture.detectChanges();

      const select = fixture.nativeElement.querySelector('#blower_brand') as HTMLSelectElement;
      expect(select).toBeTruthy();
      expect(select.textContent).toContain('Tsurumi');

      component.assetForm.patchValue({ blower_brand: 17, blower_model: 'BL-1' });
      component.save();

      expect(assetService.create).toHaveBeenCalledWith(
        expect.objectContaining({
          spec_pump: expect.objectContaining({ pump_brand: 'Tsurumi', pump_model: 'BL-1' }),
        }),
      );
    });

    it('lists loaded brands in the annunciator brand select and saves the brand name', async () => {
      const { fixture, assetService } = await setup(false);
      const component = fixture.componentInstance;
      component.assetForm.patchValue({ category_id: 13 });
      component.brands = [
        { id: 19, name: 'Notifier', category_id: 13, category: { id: 13, name: '', group: '' } },
      ];
      fixture.detectChanges();

      const select = fixture.nativeElement.querySelector('#annuciator_brand') as HTMLSelectElement;
      expect(select).toBeTruthy();
      expect(select.textContent).toContain('Notifier');

      component.assetForm.patchValue({ annuciator_brand: 19 });
      component.save();

      expect(assetService.create).toHaveBeenCalledWith(
        expect.objectContaining({
          spec_fire_alarm: expect.objectContaining({ annunciator_brand: 'Notifier' }),
        }),
      );
    });

    it('includes generator specifications when category 3 is selected', async () => {
      const { fixture, assetService } = await setup(false);
      fixture.componentInstance.assetForm.patchValue({
        category_id: 3,
        engine_model: 'GX-100',
        engine_power_hp: 150,
        engine_power_kw: 110,
        base_rating_kva: 125,
        base_rating_kw: 100,
        fuel_tank_capacity: 500,
      });

      fixture.componentInstance.save();

      expect(assetService.create).toHaveBeenCalledWith(
        expect.objectContaining({
          spec_generator: expect.objectContaining({
            engine_model: 'GX-100',
            engine_power_hp: 150,
            engine_power_kw: 110,
            base_rating_kva: 125,
            base_rating_kw: 100,
            fuel_tank_capacity: 500,
          }),
        }),
      );
    });

    it('includes pump specifications when a pump category is selected', async () => {
      const { fixture, assetService } = await setup(false);
      fixture.componentInstance.assetForm.patchValue({
        category_id: 5,
        motor_model: 'MOTOR-5',
        motor_power_hp: 20,
        pump_model: 'PUMP-5',
        flow_rate_min: 100,
        flow_rate_max: 200,
        pressure_tank_capacity: 300,
      });

      fixture.componentInstance.save();

      expect(assetService.create).toHaveBeenCalledWith(
        expect.objectContaining({
          spec_pump: expect.objectContaining({
            motor_model: 'MOTOR-5',
            power_rating: 20,
            pump_model: 'PUMP-5',
            flow_rate: '100-200',
            pressure_tank_capacity: '300',
          }),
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
