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
        formValues: {
          main_type: 'MCCB',
          rate_current: 400,
          unit_rate_current: 'kA',
          panel_brand: 'Panel brand',
          in_iu: '400 A',
          ue: '415 V',
          icu: '50 kA',
          ics: '25 kA',
          icw: '10 kA',
          uimp: '8 kV',
          hz: '60Hz',
          cat_type: 'B',
          l_setting: '0.8',
          time_of_l: '10 s',
          s_setting: '2',
        },
        savedSpecs: {
          spec_electrical_panel_id: null,
          spec_electrical_panel: {
            id: 0,
            main_type: 'MCCB',
            rate_current: 400,
            unit_rate_current: 'kA',
            brand: 'Panel brand',
            in_iu: '400 A',
            ue: '415 V',
            icu: '50 kA',
            ics: '25 kA',
            icw: '10 kA',
            uimp: '8 kV',
            hz: '60Hz',
            cat_type: 'B',
            l_setting: '0.8',
            time_of_l: '10 s',
            s_setting: '2',
          },
        },
        expectedForm: {
          main_type: 'MCCB',
          rate_current: 400,
          unit_rate_current: 'kA',
          panel_brand: 'Panel brand',
          in_iu: '400 A',
          ue: '415 V',
          icu: '50 kA',
          ics: '25 kA',
          icw: '10 kA',
          uimp: '8 kV',
          hz: '60Hz',
          cat_type: 'B',
          l_setting: '0.8',
          time_of_l: '10 s',
          s_setting: '2',
        },
      },
      {
        categoryId: 3,
        formValues: {
          engine_brand: 'Engine brand',
          engine_model: 'GX-100',
          engine_power_hp: 150,
          engine_power_kw: 110,
          alternative_brand: 'Brand 3',
          alternative_model: 'ALT-100',
          base_rating_kva: 125,
          base_rating_kw: 100,
          fuel_tank_capacity: 500,
          battery_units: 2,
          battery_brand: 'Battery brand',
          battery_model: 'BAT-1',
          battery_voltage: 12,
          battery_capacity: 100,
        },
        savedSpecs: {
          spec_generator_id: null,
          spec_generator: {
            id: 0,
            engine_brand: 'Engine brand',
            engine_model: 'GX-100',
            engine_power_hp: 150,
            engine_power_kw: 110,
            alternator_brand: 'Brand 3',
            alternator_model: 'ALT-100',
            base_rating_kva: 125,
            base_rating_kw: 100,
            fuel_tank_capacity: 500,
            battery_units: 2,
            battery_brand: 'Battery brand',
            battery_model: 'BAT-1',
            battery_voltage: 12,
            battery_capacity: 100,
          },
        },
        expectedForm: {
          engine_brand: 'Engine brand',
          engine_model: 'GX-100',
          engine_power_hp: 150,
          engine_power_kw: 110,
          alternative_brand: 'Brand 3',
          alternative_model: 'ALT-100',
          base_rating_kva: 125,
          base_rating_kw: 100,
          fuel_tank_capacity: 500,
          battery_units: 2,
          battery_brand: 'Battery brand',
          battery_model: 'BAT-1',
          battery_voltage: 12,
          battery_capacity: 100,
        },
      },
      {
        categoryId: 4,
        formValues: {
          common_pump_unit_number: 2,
          common_pump_motor_brand: 'Motor 4',
          motor_model: 'M-4',
          common_pump_power_hp: 4,
          common_pump_brand: 'Brand 4',
          pump_model: 'P-4',
          common_pump_flow_rate_min: 40,
          common_pump_flow_rate_max: 80,
          common_pump_flow_rate_unit: 'm3/hr',
        },
        savedSpecs: {
          spec_pump_id: null,
          spec_pump: {
            id: 0,
            pump_application: 'ส่งน้ำ',
            drive_type: '',
            unit_number: 2,
            motor_brand: 'Motor 4',
            motor_model: 'M-4',
            power_hp: 4,
            pump_brand: 'Brand 4',
            pump_model: 'P-4',
            flow_rate_min: 40,
            flow_rate_max: 80,
            flow_rate_unit: 'm3/hr',
            motor_rpm: '',
            pressure_tank_capacity: '',
            pressure_tank_capacity_unit: '',
            jockey_pump_specs: '',
            battery_specs: '',
          },
        },
        expectedForm: {
          common_pump_unit_number: 2,
          common_pump_motor_brand: 'Motor 4',
          motor_model: 'M-4',
          common_pump_power_hp: 4,
          common_pump_brand: 'Brand 4',
          pump_model: 'P-4',
          common_pump_flow_rate_min: 40,
          common_pump_flow_rate_max: 80,
          common_pump_flow_rate_unit: 'm3/hr',
        },
      },
      {
        categoryId: 5,
        formValues: {
          common_pump_unit_number: 3,
          common_pump_motor_brand: 'Motor 5',
          motor_model: 'M-5',
          common_pump_power_hp: 5,
          common_pump_brand: 'Brand 5',
          pump_model: 'P-5',
          common_pump_flow_rate_min: 50,
          common_pump_flow_rate_max: 100,
          common_pump_flow_rate_unit: 'm3/hr',
          booster_pressure_tank_capacity: '300.5',
          booster_pressure_tank_capacity_unit: 'L',
        },
        savedSpecs: {
          spec_pump_id: null,
          spec_pump: {
            id: 0,
            pump_application: 'เพิ่มแรงดัน',
            drive_type: '',
            unit_number: 3,
            motor_brand: 'Motor 5',
            motor_model: 'M-5',
            power_hp: 5,
            pump_brand: 'Brand 5',
            pump_model: 'P-5',
            flow_rate_min: 50,
            flow_rate_max: 100,
            flow_rate_unit: 'm3/hr',
            pressure_tank_capacity: '300.5',
            pressure_tank_capacity_unit: 'L',
            motor_rpm: '',
            jockey_pump_specs: '',
            battery_specs: '',
          },
        },
        expectedForm: {
          common_pump_unit_number: 3,
          common_pump_motor_brand: 'Motor 5',
          motor_model: 'M-5',
          common_pump_power_hp: 5,
          common_pump_brand: 'Brand 5',
          pump_model: 'P-5',
          common_pump_flow_rate_min: 50,
          common_pump_flow_rate_max: 100,
          common_pump_flow_rate_unit: 'm3/hr',
          booster_pressure_tank_capacity: '300.5',
          booster_pressure_tank_capacity_unit: 'L',
        },
      },
      {
        categoryId: 6,
        formValues: {
          diesel_engine_brand: 'Engine 6',
          diesel_engine_model: 'D-6',
          diesel_engine_power: 60,
          diesel_engine_power_unit: 'kW',
          fire_pump_brand: 'Brand 6',
          fire_pump_model: 'FP-6',
          fire_pump_flow_rate: '600.5',
          fire_pump_flow_rate_unit: 'm3/hr',
          fire_battery_units: 2,
          fire_battery_brand: 'Battery 6',
          fire_battery_model: 'B-6',
          fire_battery_voltage: 12,
          fire_battery_capacity: 100,
        },
        savedSpecs: {
          spec_pump_id: null,
          spec_pump: {
            id: 0,
            pump_application: 'ดับเพลิง',
            unit_number: 0,
            diesel_engine_brand: 'Engine 6',
            diesel_engine_model: 'D-6',
            diesel_engine_power: 60,
            diesel_engine_power_unit: 'kW',
            fire_pump_brand: 'Brand 6',
            fire_pump_model: 'FP-6',
            flow_rate: '600.5',
            flow_rate_unit: 'm3/hr',
            battery_units: 2,
            battery_brand: 'Battery 6',
            battery_model: 'B-6',
            battery_voltage: 12,
            battery_capacity: 100,
          },
        },
        expectedForm: {
          diesel_engine_brand: 'Engine 6',
          diesel_engine_model: 'D-6',
          diesel_engine_power: 60,
          diesel_engine_power_unit: 'kW',
          fire_pump_brand: 'Brand 6',
          fire_pump_model: 'FP-6',
          fire_pump_flow_rate: '600.5',
          fire_pump_flow_rate_unit: 'm3/hr',
          fire_battery_units: 2,
          fire_battery_brand: 'Battery 6',
          fire_battery_model: 'B-6',
          fire_battery_voltage: 12,
          fire_battery_capacity: 100,
        },
      },
      {
        categoryId: 7,
        formValues: {
          common_pump_unit_number: 2,
          common_pump_motor_brand: 'Motor 7',
          motor_model: 'M-7',
          common_pump_power_hp: 7,
          blower_brand: 'Brand 7',
          blower_model: 'B-7',
          blower_airflow_capacity: 700.5,
          blower_airflow_capacity_unit: 'm3/hr',
        },
        savedSpecs: {
          spec_pump_id: null,
          spec_pump: {
            id: 0,
            pump_application: 'เติมอากาศ',
            unit_number: 2,
            motor_brand: 'Motor 7',
            motor_model: 'M-7',
            power_hp: 7,
            blower_brand: 'Brand 7',
            blower_model: 'B-7',
            air_flow_capacity: 700.5,
            air_flow_capacity_unit: 'm3/hr',
          },
        },
        expectedForm: {
          common_pump_unit_number: 2,
          common_pump_motor_brand: 'Motor 7',
          motor_model: 'M-7',
          common_pump_power_hp: 7,
          blower_brand: 'Brand 7',
          blower_model: 'B-7',
          blower_airflow_capacity: 700.5,
          blower_airflow_capacity_unit: 'm3/hr',
        },
      },
      {
        categoryId: 8,
        formValues: {
          submersible_location_point: 'บ่อ A',
          common_pump_unit_number: 3,
          common_pump_motor_brand: 'Motor 8',
          motor_model: 'M-8',
          submersible_power_rating: 8.5,
          submersible_power_rating_unit: 'kW',
          common_pump_flow_rate_min: 100,
          common_pump_flow_rate_max: 800,
          common_pump_flow_rate_unit: 'm3/hr',
        },
        savedSpecs: {
          spec_pump_id: null,
          spec_pump: {
            id: 0,
            pump_application: 'ปั้มจุ่ม',
            unit_number: 3,
            location_point: 'บ่อ A',
            motor_brand: 'Motor 8',
            motor_model: 'M-8',
            power_rating: 8.5,
            power_rating_unit: 'kW',
            flow_rate_min: 100,
            flow_rate_max: 800,
            flow_rate_unit: 'm3/hr',
          },
        },
        expectedForm: {
          submersible_location_point: 'บ่อ A',
          common_pump_unit_number: 3,
          common_pump_motor_brand: 'Motor 8',
          motor_model: 'M-8',
          submersible_power_rating: 8.5,
          submersible_power_rating_unit: 'kW',
          common_pump_flow_rate_min: 100,
          common_pump_flow_rate_max: 800,
          common_pump_flow_rate_unit: 'm3/hr',
        },
      },
      {
        categoryId: 9,
        formValues: {
          paddle_power_type: 'Electric',
          paddle_unit_number: 2,
          paddle_motor_brand: 'Motor 9',
          paddle_motor_model: 'M-9',
          paddle_power_rating: '9.5',
          paddle_power_rating_unit: 'kW',
          paddle_energy_source_rpm: '90',
          paddle_voltage: '220',
          paddle_phase: '3',
        },
        savedSpecs: {
          spec_paddle_wheel_id: null,
          spec_paddle_wheel: {
            id: 0,
            power_type: 'Electric',
            unit_number: 2,
            motor_brand: 'Motor 9',
            motor_model: 'M-9',
            power_rating: '9.5',
            power_rating_unit: 'kW',
            energy_source_rpm: '90',
            voltage: '220',
            phase: '3',
            model: '',
            power_unit: '',
            flow_rate: '',
            rpm_energy_source: '',
          },
        },
        expectedForm: {
          paddle_power_type: 'Electric',
          paddle_unit_number: 2,
          paddle_motor_brand: 'Motor 9',
          paddle_motor_model: 'M-9',
          paddle_power_rating: '9.5',
          paddle_power_rating_unit: 'kW',
          paddle_energy_source_rpm: '90',
          paddle_voltage: '220',
          paddle_phase: '3',
        },
      },
      {
        categoryId: 10,
        formValues: {
          sprinkler_type: 'Spray',
          common_pump_motor_brand: 'Motor 10',
          motor_model: 'M-10',
          sprinkler_power_rating: 10.5,
          sprinkler_power_rating_unit: 'kW',
          common_pump_brand: 'Brand 10',
          pump_model: 'P-10',
          common_pump_flow_rate_min: 100,
          common_pump_flow_rate_max: 200,
          common_pump_flow_rate_unit: 'm3/hr',
        },
        savedSpecs: {
          spec_pump_id: null,
          spec_pump: {
            type: 'Spray',
            pump_application: 'สปริงเกอร์',
            drive_type: '',
            unit_number: 0,
            motor_brand: 'Motor 10',
            motor_model: 'M-10',
            power_rating: 10.5,
            power_rating_unit: 'kW',
            pump_brand: 'Brand 10',
            pump_model: 'P-10',
            flow_rate_min: 100,
            flow_rate_max: 200,
            flow_rate_unit: 'm3/hr',
          },
        },
        expectedForm: {
          sprinkler_type: 'Spray',
          common_pump_motor_brand: 'Motor 10',
          motor_model: 'M-10',
          sprinkler_power_rating: 10.5,
          sprinkler_power_rating_unit: 'kW',
          common_pump_brand: 'Brand 10',
          pump_model: 'P-10',
          common_pump_flow_rate_min: 100,
          common_pump_flow_rate_max: 200,
          common_pump_flow_rate_unit: 'm3/hr',
        },
      },
      {
        categoryId: 11,
        formValues: {
          common_pump_motor_brand: 'Motor 11',
          motor_model: 'D-11',
          rated_pump_power_rating: 110.5,
          rated_pump_power_rating_unit: 'kW',
          common_pump_brand: 'Brand 11',
          pump_model: 'WP-11',
          common_pump_flow_rate_min: 0,
          common_pump_flow_rate_max: 200,
          common_pump_flow_rate_unit: 'm3/hr',
          battery_units: 2,
          battery_brand: 'Battery 11',
          battery_model: 'B-11',
          battery_voltage: 12.5,
          battery_capacity: 100,
        },
        savedSpecs: {
          spec_pump_id: null,
          spec_pump: {
            unit_number: 0,
            pump_application: 'สูบน้ำเครื่องยนต์',
            drive_type: 'Diesel',
            motor_brand: 'Motor 11',
            motor_model: 'D-11',
            power_rating: 110.5,
            power_rating_unit: 'kW',
            power_unit: 'kW',
            pump_brand: 'Brand 11',
            pump_model: 'WP-11',
            flow_rate_min: 0,
            flow_rate_max: 200,
            flow_rate_unit: 'm3/hr',
            battery_units: 2,
            battery_brand: 'Battery 11',
            battery_model: 'B-11',
            battery_voltage: 12.5,
            battery_capacity: 100,
          },
        },
        expectedForm: {
          common_pump_motor_brand: 'Motor 11',
          motor_model: 'D-11',
          rated_pump_power_rating: 110.5,
          rated_pump_power_rating_unit: 'kW',
          common_pump_brand: 'Brand 11',
          pump_model: 'WP-11',
          common_pump_flow_rate_min: 0,
          common_pump_flow_rate_max: 200,
          common_pump_flow_rate_unit: 'm3/hr',
          battery_units: 2,
          battery_brand: 'Battery 11',
          battery_model: 'B-11',
          battery_voltage: 12.5,
          battery_capacity: 100,
        },
      },
      {
        categoryId: 12,
        formValues: {
          common_pump_motor_brand: 'Motor 12',
          motor_model: 'M-12',
          rated_pump_power_rating: 12.5,
          rated_pump_power_rating_unit: 'kW',
          common_pump_brand: 'Brand 12',
          pump_model: 'WP-12',
          common_pump_flow_rate_min: 0,
          common_pump_flow_rate_max: 1200,
          common_pump_flow_rate_unit: 'm3/hr',
        },
        savedSpecs: {
          spec_pump_id: null,
          spec_pump: {
            unit_number: 0,
            pump_application: 'สูบน้ำไฟฟ้า',
            drive_type: 'Electric',
            motor_brand: 'Motor 12',
            motor_model: 'M-12',
            power_rating: 12.5,
            power_rating_unit: 'kW',
            power_unit: 'kW',
            pump_brand: 'Brand 12',
            pump_model: 'WP-12',
            flow_rate_min: 0,
            flow_rate_max: 1200,
            flow_rate_unit: 'm3/hr',
          },
        },
        expectedForm: {
          common_pump_motor_brand: 'Motor 12',
          motor_model: 'M-12',
          rated_pump_power_rating: 12.5,
          rated_pump_power_rating_unit: 'kW',
          common_pump_brand: 'Brand 12',
          pump_model: 'WP-12',
          common_pump_flow_rate_min: 0,
          common_pump_flow_rate_max: 1200,
          common_pump_flow_rate_unit: 'm3/hr',
        },
      },
      {
        categoryId: 13,
        formValues: {
          fire_alarm_fcp_brand: 'FCP brand',
          fcp_model: 'FCP-13',
          fire_alarm_cabinet_count: 13,
          fire_alarm_annunciator_brand: 'Brand 13',
          fire_alarm_battery_specs: '24V',
        },
        savedSpecs: {
          spec_fire_alarm_id: null,
          spec_fire_alarm: {
            id: 0,
            system_type: 'แจ้งเหตุเพลิงไหม้',
            fcp_brand: 'FCP brand',
            fcp_model: 'FCP-13',
            cabinet_count: 13,
            annunciator_brand: 'Brand 13',
            battery_specs: '24V',
          },
        },
        expectedForm: {
          fire_alarm_fcp_brand: 'FCP brand',
          fcp_model: 'FCP-13',
          fire_alarm_cabinet_count: 13,
          fire_alarm_annunciator_brand: 'Brand 13',
          fire_alarm_battery_specs: '24V',
        },
      },
      {
        categoryId: 14,
        formValues: {
          fire_alarm_fcp_brand: 'FCP brand 14',
          fcp_model: 'FCP-14',
          fire_alarm_cabinet_count: 14,
          fire_alarm_annunciator_brand: 'Brand 14',
          fire_alarm_battery_specs: '48V',
        },
        savedSpecs: {
          spec_fire_alarm_id: null,
          spec_fire_alarm: {
            id: 0,
            system_type: 'ดับเพลิงชะลอ',
            fcp_brand: 'FCP brand 14',
            fcp_model: 'FCP-14',
            cabinet_count: 14,
            annunciator_brand: 'Brand 14',
            battery_specs: '48V',
          },
        },
        expectedForm: {
          fire_alarm_fcp_brand: 'FCP brand 14',
          fcp_model: 'FCP-14',
          fire_alarm_cabinet_count: 14,
          fire_alarm_annunciator_brand: 'Brand 14',
          fire_alarm_battery_specs: '48V',
        },
      },
      {
        categoryId: 15,
        formValues: {
          jockey_pump_brand: 'Brand 15',
          jockey_pump_model: 'J-15',
          jockey_pump_power: 5.5,
          jockey_pump_power_unit: 'kW',
        },
        savedSpecs: {
          spec_pump_id: null,
          spec_pump: {
            unit_number: 0,
            pump_application: 'ปั๊มจ็อกกี้',
            drive_type: '',
            jockey_pump_brand: 'Brand 15',
            jockey_pump_model: 'J-15',
            jockey_pump_power: 5.5,
            jockey_pump_power_unit: 'kW',
          },
        },
        expectedForm: {
          jockey_pump_brand: 'Brand 15',
          jockey_pump_model: 'J-15',
          jockey_pump_power: 5.5,
          jockey_pump_power_unit: 'kW',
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

    it('renders all electrical panel fields and uses the API defaults for new assets', async () => {
      const { fixture, assetService } = await setup(false);
      fixture.componentInstance.assetForm.controls.category_id.setValue(2);
      fixture.detectChanges();

      for (const id of [
        'main_type',
        'rate_current',
        'unit_rate_current',
        'panel_brand',
        'in_iu',
        'ue',
        'icu',
        'ics',
        'icw',
        'uimp',
        'hz',
        'cat_type',
        'l_setting',
        'time_of_l',
        's_setting',
      ]) {
        expect(fixture.nativeElement.querySelector(`#${id}`)).toBeTruthy();
      }
      const current = fixture.nativeElement.querySelector('#rate_current') as HTMLInputElement;
      current.value = '0';
      current.dispatchEvent(new Event('input'));
      fixture.componentInstance.save();
      expect(assetService.create).toHaveBeenCalledWith(
        expect.objectContaining({
          spec_electrical_panel: expect.objectContaining({
            rate_current: 0,
            unit_rate_current: 'A',
            hz: '50Hz',
          }),
        }),
      );
    });

    it('preserves electrical panel values and ID when saving an existing asset', async () => {
      const spec = {
        id: 17,
        main_type: 'ACB',
        rate_current: 0,
        unit_rate_current: 'mA',
        brand: 'Breaker brand',
        in_iu: '0 A',
        ue: '400 V',
        icu: '100 kA',
        ics: '50 kA',
        icw: '20 kA',
        uimp: '6 kV',
        hz: '60Hz',
        cat_type: 'A',
        l_setting: '1',
        time_of_l: '5 s',
        s_setting: '3',
      };
      const { fixture, assetService } = await setup(true, null, null, {
        category_id: 2,
        spec_electrical_panel_id: 17,
        spec_electrical_panel: spec,
      });
      fixture.componentInstance.save();
      expect(assetService.update).toHaveBeenCalledWith(
        1,
        expect.objectContaining({ spec_electrical_panel_id: 17, spec_electrical_panel: spec }),
      );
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

      select.value = 'Cummins';
      select.dispatchEvent(new Event('change'));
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

      const select = fixture.nativeElement.querySelector('#common_pump_brand') as HTMLSelectElement;
      expect(select).toBeTruthy();
      expect(select.textContent).toContain('Grundfos');

      select.value = 'Grundfos';
      select.dispatchEvent(new Event('change'));
      component.save();

      expect(assetService.create).toHaveBeenCalledWith(
        expect.objectContaining({
          spec_pump: expect.objectContaining({ pump_brand: 'Grundfos' }),
        }),
      );
    });

    it('loads and saves delivery pump values without losing classification or unrelated spec fields', async () => {
      const spec = {
        id: 33,
        pump_application: 'ส่งน้ำ',
        drive_type: 'Electric',
        unit_number: 0,
        motor_brand: 'Motor brand',
        motor_model: 'M1',
        power_hp: 0,
        pump_brand: 'Unlisted pump',
        pump_model: 'P1',
        flow_rate_min: 0,
        flow_rate_max: 150,
        flow_rate_unit: 'm3/hr',
        motor_rpm: '1450',
        pressure_tank_capacity: '50',
        pressure_tank_capacity_unit: 'L',
        diesel_engine_brand: 'Existing fire engine',
        battery_units: 2,
        jockey_pump_specs: 'existing',
        battery_specs: 'existing battery',
      };
      const { fixture, assetService } = await setup(true, null, null, {
        category_id: 4,
        unit_number: 'Unit-A',
        spec_pump_id: 33,
        spec_pump: spec,
      });
      for (const id of [
        'common_pump_unit_number',
        'common_pump_motor_brand',
        'motor_model',
        'common_pump_power_hp',
        'common_pump_brand',
        'pump_model',
        'common_pump_flow_rate_min',
        'common_pump_flow_rate_max',
        'common_pump_flow_rate_unit',
      ]) {
        expect(fixture.nativeElement.querySelector(`#${id}`)).toBeTruthy();
      }
      const select = fixture.nativeElement.querySelector('#common_pump_brand') as HTMLSelectElement;
      expect(select.value).toBe('Unlisted pump');
      fixture.componentInstance.save();
      expect(assetService.update).toHaveBeenCalledWith(
        1,
        expect.objectContaining({
          unit_number: 'Unit-A',
          spec_pump_id: 33,
          spec_pump: expect.objectContaining(spec),
        }),
      );
    });

    it('validates delivery pump integer fields before saving', async () => {
      const { fixture, assetService } = await setup(false);
      fixture.componentInstance.assetForm.patchValue({
        category_id: 4,
        common_pump_unit_number: 1,
        common_pump_flow_rate_min: 1.5,
      });
      fixture.componentInstance.save();
      fixture.detectChanges();
      expect(assetService.create).not.toHaveBeenCalled();
      expect(fixture.nativeElement.textContent).toContain(
        'กรุณาระบุหมายเลขหน่วยและอัตราการไหลเป็นจำนวนเต็ม',
      );
      fixture.componentInstance.assetForm.controls.common_pump_flow_rate_min.setValue(2);
      fixture.componentInstance.save();
      expect(assetService.create).toHaveBeenCalledWith(
        expect.objectContaining({
          spec_pump: expect.objectContaining({
            unit_number: 1,
            power_hp: null,
            flow_rate_min: 2,
            flow_rate_max: 0,
          }),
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

      const select = fixture.nativeElement.querySelector('#common_pump_brand') as HTMLSelectElement;
      expect(select).toBeTruthy();
      expect(select.textContent).toContain('Ebara');

      select.value = 'Ebara';
      select.dispatchEvent(new Event('change'));
      component.save();

      expect(assetService.create).toHaveBeenCalledWith(
        expect.objectContaining({
          spec_pump: expect.objectContaining({ pump_brand: 'Ebara' }),
        }),
      );
    });

    it('preserves booster pump values, classification and hidden fields when editing', async () => {
      const spec = {
        id: 45,
        pump_application: 'เพิ่มแรงดัน',
        drive_type: 'Electric',
        unit_number: 0,
        motor_brand: 'Motor brand',
        motor_model: 'M-1',
        power_hp: 0,
        pump_brand: 'Unlisted brand',
        pump_model: 'P-1',
        flow_rate_min: 0,
        flow_rate_max: 100,
        flow_rate_unit: 'm3/hr',
        pressure_tank_capacity: '150.50',
        pressure_tank_capacity_unit: 'gal',
        motor_rpm: '1450',
        jockey_pump_specs: 'existing',
        battery_specs: 'battery',
      };
      const { fixture, assetService } = await setup(true, null, null, {
        category_id: 5,
        unit_number: 'Unit-A',
        spec_pump_id: 45,
        spec_pump: spec,
      });
      for (const id of [
        'common_pump_unit_number',
        'common_pump_motor_brand',
        'motor_model',
        'common_pump_power_hp',
        'common_pump_brand',
        'pump_model',
        'common_pump_flow_rate_min',
        'common_pump_flow_rate_max',
        'common_pump_flow_rate_unit',
        'booster_pressure_tank_capacity',
        'booster_pressure_tank_capacity_unit',
      ]) {
        expect(fixture.nativeElement.querySelector(`#${id}`)).toBeTruthy();
      }
      const select = fixture.nativeElement.querySelector('#common_pump_brand') as HTMLSelectElement;
      expect(select.value).toBe('Unlisted brand');
      expect(
        fixture.componentInstance.assetForm.controls.booster_pressure_tank_capacity.value,
      ).toBe('150.50');
      fixture.componentInstance.save();
      expect(assetService.update).toHaveBeenCalledWith(
        1,
        expect.objectContaining({
          unit_number: 'Unit-A',
          spec_pump_id: 45,
          spec_pump: expect.objectContaining(spec),
        }),
      );
    });

    it('rejects fractional booster pump flow rates and sets classification when category changes', async () => {
      const { fixture, assetService } = await setup(true, null, null, {
        category_id: 4,
        spec_pump: {
          id: 7,
          pump_application: 'ส่งน้ำ',
          drive_type: 'Electric',
          unit_number: 1,
          motor_brand: '',
          motor_model: '',
          power_hp: null,
          pump_brand: '',
          pump_model: '',
          flow_rate_min: 0,
          flow_rate_max: 0,
          flow_rate_unit: 'l/min',
          motor_rpm: '',
          pressure_tank_capacity: '',
          pressure_tank_capacity_unit: '',
          jockey_pump_specs: '',
          battery_specs: '',
        },
      });
      fixture.componentInstance.assetForm.patchValue({
        category_id: 5,
        common_pump_flow_rate_max: 2.5,
      });
      fixture.componentInstance.save();
      fixture.detectChanges();
      expect(assetService.update).not.toHaveBeenCalled();
      expect(fixture.nativeElement.textContent).toContain(
        'กรุณาระบุหมายเลขหน่วยและอัตราการไหลเป็นจำนวนเต็ม',
      );
      fixture.componentInstance.assetForm.controls.common_pump_flow_rate_max.setValue(2);
      fixture.componentInstance.save();
      expect(assetService.update).toHaveBeenCalledWith(
        1,
        expect.objectContaining({
          spec_pump: expect.objectContaining({
            pump_application: 'เพิ่มแรงดัน',
            drive_type: '',
            flow_rate_max: 2,
          }),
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

      const select = fixture.nativeElement.querySelector('#common_pump_brand') as HTMLSelectElement;
      expect(select).toBeTruthy();
      expect(select.textContent).toContain('Rain Bird');

      select.value = 'Rain Bird';
      select.dispatchEvent(new Event('change'));
      component.save();

      expect(assetService.create).toHaveBeenCalledWith(
        expect.objectContaining({
          spec_pump: expect.objectContaining({ pump_brand: 'Rain Bird' }),
        }),
      );
    });

    it('loads legacy sprinkler data and preserves classification and unshown fields', async () => {
      const { fixture, assetService } = await setup(true, null, null, {
        category_id: 10,
        unit_number: 'Unit-A',
        spec_pump_id: 55,
        spec_pump: {
          id: 55,
          unit_number: 8,
          pump_application: 'custom application',
          drive_type: 'Electric',
          motor_brand: 'Motor',
          motor_model: 'M1',
          power_rating: 0,
          power_rating_unit: '',
          power_unit: 'kW',
          pump_brand: 'Unlisted',
          pump_model: 'P1',
          flow_rate: '10-200',
          flow_rate_min: 0,
          flow_rate_max: 0,
          flow_rate_unit: 'gpm',
          battery_specs: 'keep battery',
        },
      });
      for (const id of [
        'sprinkler_type',
        'common_pump_motor_brand',
        'motor_model',
        'sprinkler_power_rating',
        'sprinkler_power_rating_unit',
        'common_pump_brand',
        'pump_model',
        'common_pump_flow_rate_min',
        'common_pump_flow_rate_max',
        'common_pump_flow_rate_unit',
      ]) {
        expect(fixture.nativeElement.querySelector(`#${id}`)).toBeTruthy();
      }
      expect(fixture.nativeElement.querySelector('#common_pump_unit_number')).toBeNull();
      expect(fixture.componentInstance.assetForm.getRawValue()).toMatchObject({
        sprinkler_type: '',
        common_pump_motor_brand: 'Motor',
        sprinkler_power_rating: 0,
        sprinkler_power_rating_unit: 'kW',
        common_pump_brand: 'Unlisted',
        common_pump_flow_rate_min: 10,
        common_pump_flow_rate_max: 200,
        common_pump_flow_rate_unit: 'gpm',
      });
      fixture.componentInstance.save();
      expect(assetService.update).toHaveBeenCalledWith(
        1,
        expect.objectContaining({
          unit_number: 'Unit-A',
          spec_pump_id: 55,
          spec_pump: expect.objectContaining({
            id: 55,
            type: '',
            unit_number: 8,
            pump_application: 'custom application',
            drive_type: 'Electric',
            power_rating: 0,
            power_rating_unit: 'kW',
            power_unit: 'kW',
            flow_rate: '10-200',
            flow_rate_min: 10,
            flow_rate_max: 200,
            flow_rate_unit: 'gpm',
            battery_specs: 'keep battery',
          }),
        }),
      );
    });

    it('warns and preserves unrecognized legacy sprinkler flow data', async () => {
      const { fixture, assetService } = await setup(true, null, null, {
        category_id: 10,
        spec_pump: { ...pumpSpec({ id: 17, flow_rate: '12.5-20.5', power_unit: 'HP' }) },
      });
      expect(fixture.nativeElement.textContent).toContain('12.5-20.5');
      fixture.componentInstance.save();
      expect(assetService.update).toHaveBeenCalledWith(
        1,
        expect.objectContaining({
          spec_pump: expect.objectContaining({ flow_rate: '12.5-20.5' }),
        }),
      );
    });

    it('does not restore legacy sprinkler values when new fields are cleared', async () => {
      const { fixture } = await setup(true, null, null, {
        category_id: 10,
        spec_pump: {
          id: 18,
          type: '',
          unit_number: 0,
          flow_rate: '10-200',
          flow_rate_min: 0,
          flow_rate_max: 0,
          power_unit: 'HP',
          power_rating_unit: '',
        },
      });
      expect(fixture.componentInstance.assetForm.getRawValue()).toMatchObject({
        sprinkler_type: '',
        sprinkler_power_rating_unit: '',
        common_pump_flow_rate_min: 0,
        common_pump_flow_rate_max: 0,
      });
    });

    it('rejects fractional sprinkler flow rates', async () => {
      const { fixture, assetService } = await setup(false);
      fixture.componentInstance.assetForm.patchValue({
        category_id: 10,
        common_pump_flow_rate_min: 1.5,
      });
      fixture.componentInstance.save();
      fixture.detectChanges();
      expect(assetService.create).not.toHaveBeenCalled();
      expect(fixture.nativeElement.textContent).toContain('กรุณาระบุอัตราการไหลเป็นจำนวนเต็ม');
    });

    it('preserves legacy engine pump values and shows them for review', async () => {
      const { fixture, assetService } = await setup(true, null, null, {
        category_id: 11,
        unit_number: 'Unit-A',
        spec_pump_id: 71,
        spec_pump: {
          id: 71,
          unit_number: 8,
          pump_application: 'custom',
          drive_type: 'Custom drive',
          motor_brand: 'Motor',
          motor_model: 'D1',
          power_rating: 0,
          power_rating_unit: '',
          power_unit: 'HP',
          pump_brand: 'Unlisted',
          pump_model: 'P1',
          flow_rate: '120',
          flow_rate_min: 0,
          flow_rate_max: 0,
          flow_rate_unit: 'gpm',
          battery_units: 0,
          battery_brand: 'Brand',
          battery_model: 'B1',
          battery_voltage: 0,
          battery_capacity: 0,
          battery_specs: '12V legacy',
          motor_rpm: '1400',
          type: 'existing type',
        },
      });
      for (const id of [
        'common_pump_motor_brand',
        'motor_model',
        'rated_pump_power_rating',
        'rated_pump_power_rating_unit',
        'common_pump_brand',
        'pump_model',
        'common_pump_flow_rate_min',
        'common_pump_flow_rate_max',
        'common_pump_flow_rate_unit',
        'battery_units',
        'battery_brand',
        'battery_model',
        'battery_voltage',
        'battery_capacity',
      ]) {
        expect(fixture.nativeElement.querySelector(`#${id}`)).toBeTruthy();
      }
      expect(fixture.nativeElement.querySelector('#common_pump_unit_number')).toBeNull();
      expect(fixture.nativeElement.textContent).toContain('120');
      expect(fixture.nativeElement.textContent).toContain('12V legacy');
      expect(fixture.componentInstance.assetForm.getRawValue()).toMatchObject({
        common_pump_motor_brand: 'Motor',
        motor_model: 'D1',
        rated_pump_power_rating: 0,
        rated_pump_power_rating_unit: 'HP',
        common_pump_brand: 'Unlisted',
        battery_units: 0,
        battery_voltage: 0,
        battery_capacity: 0,
      });
      fixture.componentInstance.save();
      expect(assetService.update).toHaveBeenCalledWith(
        1,
        expect.objectContaining({
          unit_number: 'Unit-A',
          spec_pump_id: 71,
          spec_pump: expect.objectContaining({
            id: 71,
            unit_number: 8,
            pump_application: 'custom',
            drive_type: 'Custom drive',
            type: 'existing type',
            motor_rpm: '1400',
            power_rating: 0,
            power_rating_unit: 'HP',
            flow_rate: '120',
            battery_specs: '12V legacy',
            battery_units: 0,
            battery_brand: 'Brand',
            battery_model: 'B1',
            battery_voltage: 0,
            battery_capacity: 0,
          }),
        }),
      );
    });

    it('validates engine pump integers and saves zero and cleared values', async () => {
      const { fixture, assetService } = await setup(false);
      fixture.componentInstance.assetForm.patchValue({
        category_id: 11,
        common_pump_flow_rate_min: 1.5,
        battery_units: 1.5,
      });
      fixture.componentInstance.save();
      fixture.detectChanges();
      expect(assetService.create).not.toHaveBeenCalled();
      expect(fixture.nativeElement.textContent).toContain('กรุณาระบุอัตราการไหลเป็นจำนวนเต็ม');
      expect(fixture.nativeElement.textContent).toContain('กรุณาระบุจำนวนแบตเตอรี่เป็นจำนวนเต็ม');
      fixture.componentInstance.assetForm.patchValue({
        common_pump_flow_rate_min: 0,
        battery_units: null,
        rated_pump_power_rating: 0,
        rated_pump_power_rating_unit: '',
      });
      fixture.componentInstance.save();
      expect(assetService.create).toHaveBeenCalledWith(
        expect.objectContaining({
          spec_pump: expect.objectContaining({
            power_rating: 0,
            power_rating_unit: '',
            power_unit: '',
            battery_units: null,
          }),
        }),
      );
    });

    it('does not restore a cleared engine pump power unit', async () => {
      const { fixture } = await setup(true, null, null, {
        category_id: 11,
        spec_pump: { ...pumpSpec({ power_unit: '' }), unit_number: 0, power_rating_unit: '' },
      });
      expect(fixture.componentInstance.assetForm.controls.rated_pump_power_rating_unit.value).toBe(
        '',
      );
    });

    it('loads legacy electric pump data and retains fields omitted from the form', async () => {
      const { fixture, assetService } = await setup(true, null, null, {
        category_id: 12,
        unit_number: 'Unit-A',
        spec_pump_id: 72,
        spec_pump: pumpSpec({
          id: 72,
          pump_application: 'custom electric',
          drive_type: 'Custom drive',
          motor_brand: 'Motor',
          motor_model: 'M1',
          power_rating: 0,
          power_unit: 'kW',
          pump_brand: 'Unlisted',
          pump_model: 'P1',
          flow_rate: '1200',
          flow_rate_unit: 'gpm',
          motor_rpm: '1450',
          battery_specs: 'keep battery',
        }),
      });
      for (const id of [
        'common_pump_motor_brand',
        'motor_model',
        'rated_pump_power_rating',
        'rated_pump_power_rating_unit',
        'common_pump_brand',
        'pump_model',
        'common_pump_flow_rate_min',
        'common_pump_flow_rate_max',
        'common_pump_flow_rate_unit',
      ]) {
        expect(fixture.nativeElement.querySelector(`#${id}`)).toBeTruthy();
      }
      expect(fixture.nativeElement.querySelector('#rpm')).toBeNull();
      expect(fixture.nativeElement.querySelector('#common_pump_unit_number')).toBeNull();
      expect(fixture.nativeElement.textContent).toContain('1200');
      expect(fixture.componentInstance.assetForm.getRawValue()).toMatchObject({
        common_pump_motor_brand: 'Motor',
        motor_model: 'M1',
        rated_pump_power_rating: 0,
        rated_pump_power_rating_unit: 'kW',
        common_pump_brand: 'Unlisted',
        pump_model: 'P1',
        common_pump_flow_rate_unit: 'gpm',
      });
      fixture.componentInstance.save();
      expect(assetService.update).toHaveBeenCalledWith(
        1,
        expect.objectContaining({
          unit_number: 'Unit-A',
          spec_pump_id: 72,
          spec_pump: expect.objectContaining({
            id: 72,
            pump_application: 'custom electric',
            drive_type: 'Custom drive',
            power_rating: 0,
            power_rating_unit: 'kW',
            power_unit: 'kW',
            flow_rate: '1200',
            motor_rpm: '1450',
            battery_specs: 'keep battery',
          }),
        }),
      );
    });

    it('validates electric pump flow as integers while saving zero and cleared power', async () => {
      const { fixture, assetService } = await setup(false);
      fixture.componentInstance.assetForm.patchValue({
        category_id: 12,
        common_pump_flow_rate_max: 1.5,
      });
      fixture.componentInstance.save();
      fixture.detectChanges();
      expect(assetService.create).not.toHaveBeenCalled();
      expect(fixture.nativeElement.textContent).toContain('กรุณาระบุอัตราการไหลเป็นจำนวนเต็ม');
      fixture.componentInstance.assetForm.patchValue({
        common_pump_flow_rate_max: 0,
        rated_pump_power_rating: 0,
        rated_pump_power_rating_unit: '',
      });
      fixture.componentInstance.save();
      expect(assetService.create).toHaveBeenCalledWith(
        expect.objectContaining({
          spec_pump: expect.objectContaining({
            power_rating: 0,
            power_rating_unit: '',
            power_unit: '',
            flow_rate_max: 0,
          }),
        }),
      );
    });

    it('does not restore a cleared electric pump power unit', async () => {
      const { fixture } = await setup(true, null, null, {
        category_id: 12,
        spec_pump: { ...pumpSpec({ power_unit: '' }), unit_number: 0, power_rating_unit: '' },
      });
      expect(fixture.componentInstance.assetForm.controls.rated_pump_power_rating_unit.value).toBe(
        '',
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

      select.value = 'Naffco';
      select.dispatchEvent(new Event('change'));
      component.assetForm.patchValue({
        fire_pump_model: 'FP-1',
        diesel_engine_model: 'D-1',
      });
      component.save();

      expect(assetService.create).toHaveBeenCalledWith(
        expect.objectContaining({
          spec_pump: expect.objectContaining({
            fire_pump_brand: 'Naffco',
            fire_pump_model: 'FP-1',
            diesel_engine_model: 'D-1',
          }),
        }),
      );
    });

    it('preserves fire pump details and other pump fields when editing', async () => {
      const spec = {
        id: 51,
        pump_application: 'ดับเพลิง',
        drive_type: 'Diesel',
        unit_number: 3,
        motor_brand: 'Other motor',
        motor_model: 'M1',
        power_hp: 5,
        pump_brand: 'Other pump',
        pump_model: 'P1',
        flow_rate_min: 1,
        flow_rate_max: 20,
        flow_rate_unit: 'gpm',
        motor_rpm: '1400',
        pressure_tank_capacity: '50',
        pressure_tank_capacity_unit: 'L',
        jockey_pump_specs: 'jockey',
        battery_specs: 'legacy',
        diesel_engine_brand: 'Diesel brand',
        diesel_engine_model: 'D1',
        diesel_engine_power: 0,
        diesel_engine_power_unit: 'kW',
        fire_pump_brand: 'Unlisted brand',
        fire_pump_model: 'F1',
        flow_rate: '12.5',
        battery_units: 0,
        battery_brand: 'Battery',
        battery_model: 'B1',
        battery_voltage: 0,
        battery_capacity: null,
        blower_brand: 'Existing blower',
        air_flow_capacity: 32.5,
        air_flow_capacity_unit: 'cfm',
      };
      const { fixture, assetService } = await setup(true, null, null, {
        category_id: 6,
        unit_number: 'Unit-A',
        spec_pump_id: 51,
        spec_pump: spec,
      });
      for (const id of [
        'diesel_engine_brand',
        'diesel_engine_model',
        'diesel_engine_power',
        'diesel_engine_power_unit',
        'fire_pump_brand',
        'fire_pump_model',
        'fire_pump_flow_rate',
        'fire_pump_flow_rate_unit',
        'fire_battery_units',
        'fire_battery_brand',
        'fire_battery_model',
        'fire_battery_voltage',
        'fire_battery_capacity',
      ]) {
        expect(fixture.nativeElement.querySelector(`#${id}`)).toBeTruthy();
      }
      const select = fixture.nativeElement.querySelector('#fire_pump_brand') as HTMLSelectElement;
      expect(select.value).toBe('Unlisted brand');
      fixture.componentInstance.save();
      expect(assetService.update).toHaveBeenCalledWith(
        1,
        expect.objectContaining({
          unit_number: 'Unit-A',
          spec_pump_id: 51,
          spec_pump: expect.objectContaining(spec),
        }),
      );
    });

    it('rejects fractional fire pump battery counts but allows switching categories', async () => {
      const { fixture, assetService } = await setup(false);
      fixture.componentInstance.assetForm.patchValue({ category_id: 6, fire_battery_units: 1.5 });
      fixture.componentInstance.save();
      fixture.detectChanges();
      expect(assetService.create).not.toHaveBeenCalled();
      expect(fixture.nativeElement.textContent).toContain('กรุณาระบุจำนวนแบตเตอรี่เป็นจำนวนเต็ม');
      fixture.componentInstance.assetForm.controls.category_id.setValue(1);
      fixture.componentInstance.save();
      expect(assetService.create).toHaveBeenCalledOnce();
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

      select.value = 'Tsurumi';
      select.dispatchEvent(new Event('change'));
      component.assetForm.patchValue({ blower_model: 'BL-1' });
      component.save();

      expect(assetService.create).toHaveBeenCalledWith(
        expect.objectContaining({
          spec_pump: expect.objectContaining({ blower_brand: 'Tsurumi', blower_model: 'BL-1' }),
        }),
      );
    });

    it('preserves aeration pump values and unrelated specs during editing', async () => {
      const spec = {
        id: 71,
        pump_application: 'เติมอากาศ',
        drive_type: 'Electric',
        unit_number: 0,
        motor_brand: 'Motor brand',
        motor_model: 'M1',
        power_hp: 0,
        blower_brand: 'Unlisted brand',
        blower_model: 'B1',
        air_flow_capacity: 0,
        air_flow_capacity_unit: 'cfm',
        pump_brand: 'Other pump',
        pump_model: 'P1',
        flow_rate_min: 5,
        flow_rate_max: 10,
        flow_rate_unit: 'l/min',
        motor_rpm: '1400',
        pressure_tank_capacity: '50',
        pressure_tank_capacity_unit: 'L',
        jockey_pump_specs: 'jockey',
        battery_specs: 'old battery',
        diesel_engine_brand: 'Diesel',
        diesel_engine_model: 'D1',
        diesel_engine_power: null,
        diesel_engine_power_unit: 'HP',
        fire_pump_brand: 'Fire',
        fire_pump_model: 'F1',
        flow_rate: '12',
        battery_units: null,
        battery_brand: 'Battery',
        battery_model: 'B1',
        battery_voltage: null,
        battery_capacity: null,
        location_point: 'Other pump',
        power_rating: 12.5,
        power_rating_unit: 'kW',
      };
      const { fixture, assetService } = await setup(true, null, null, {
        category_id: 7,
        unit_number: 'Unit-A',
        spec_pump_id: 71,
        spec_pump: spec,
      });
      for (const id of [
        'common_pump_unit_number',
        'common_pump_motor_brand',
        'motor_model',
        'common_pump_power_hp',
        'blower_brand',
        'blower_model',
        'blower_airflow_capacity',
        'blower_airflow_capacity_unit',
      ]) {
        expect(fixture.nativeElement.querySelector(`#${id}`)).toBeTruthy();
      }
      const brand = fixture.nativeElement.querySelector('#blower_brand') as HTMLSelectElement;
      const unit = fixture.nativeElement.querySelector(
        '#blower_airflow_capacity_unit',
      ) as HTMLSelectElement;
      expect(brand.value).toBe('Unlisted brand');
      expect(unit.value).toBe('cfm');
      fixture.componentInstance.save();
      expect(assetService.update).toHaveBeenCalledWith(
        1,
        expect.objectContaining({
          unit_number: 'Unit-A',
          spec_pump_id: 71,
          spec_pump: expect.objectContaining(spec),
        }),
      );
    });

    it('validates aeration pump unit number and preserves a cleared capacity', async () => {
      const { fixture, assetService } = await setup(false);
      fixture.componentInstance.assetForm.patchValue({
        category_id: 7,
        common_pump_unit_number: 1.5,
        blower_airflow_capacity: 0,
      });
      fixture.componentInstance.save();
      fixture.detectChanges();
      expect(assetService.create).not.toHaveBeenCalled();
      expect(fixture.nativeElement.textContent).toContain('กรุณาระบุหมายเลขหน่วยเป็นจำนวนเต็ม');
      fixture.componentInstance.assetForm.patchValue({
        common_pump_unit_number: 1,
        blower_airflow_capacity: null,
      });
      fixture.componentInstance.save();
      expect(assetService.create).toHaveBeenCalledWith(
        expect.objectContaining({
          spec_pump: expect.objectContaining({
            pump_application: 'เติมอากาศ',
            unit_number: 1,
            air_flow_capacity: null,
          }),
        }),
      );
    });

    it('saves entered aeration capacity as a number and the chosen unit', async () => {
      const { fixture, assetService } = await setup(false);
      fixture.componentInstance.assetForm.controls.category_id.setValue(7);
      fixture.detectChanges();
      const capacity = fixture.nativeElement.querySelector(
        '#blower_airflow_capacity',
      ) as HTMLInputElement;
      capacity.value = '700.25';
      capacity.dispatchEvent(new Event('input'));
      const unit = fixture.nativeElement.querySelector(
        '#blower_airflow_capacity_unit',
      ) as HTMLSelectElement;
      unit.value = 'm3/hr';
      unit.dispatchEvent(new Event('change'));
      fixture.componentInstance.save();
      expect(assetService.create).toHaveBeenCalledWith(
        expect.objectContaining({
          spec_pump: expect.objectContaining({
            air_flow_capacity: 700.25,
            air_flow_capacity_unit: 'm3/hr',
          }),
        }),
      );
    });

    it('preserves submersible pump details and other pump fields on edit', async () => {
      const spec = {
        id: 81,
        pump_application: 'ปั้มจุ่ม',
        drive_type: 'Electric',
        location_point: 'บ่อ B',
        unit_number: 0,
        motor_brand: 'Motor',
        motor_model: 'M1',
        power_rating: 0,
        power_rating_unit: 'kW',
        flow_rate_min: 0,
        flow_rate_max: 200,
        flow_rate_unit: 'm3/hr',
        power_hp: 5,
        blower_brand: 'Blower',
        air_flow_capacity: 32.5,
        fire_pump_brand: 'Fire',
        diesel_engine_power: 10,
      };
      const { fixture, assetService } = await setup(true, null, null, {
        category_id: 8,
        unit_number: 'Unit-A',
        spec_pump_id: 81,
        spec_pump: spec,
      });
      for (const id of [
        'submersible_location_point',
        'common_pump_unit_number',
        'common_pump_motor_brand',
        'motor_model',
        'submersible_power_rating',
        'submersible_power_rating_unit',
        'common_pump_flow_rate_min',
        'common_pump_flow_rate_max',
        'common_pump_flow_rate_unit',
      ]) {
        expect(fixture.nativeElement.querySelector(`#${id}`)).toBeTruthy();
      }
      fixture.componentInstance.save();
      expect(assetService.update).toHaveBeenCalledWith(
        1,
        expect.objectContaining({
          unit_number: 'Unit-A',
          spec_pump_id: 81,
          spec_pump: expect.objectContaining(spec),
        }),
      );
    });

    it('validates submersible flow integers and accepts a cleared power rating', async () => {
      const { fixture, assetService } = await setup(false);
      fixture.componentInstance.assetForm.patchValue({
        category_id: 8,
        common_pump_unit_number: 1,
        common_pump_flow_rate_min: 1.5,
        submersible_power_rating: 0,
      });
      fixture.componentInstance.save();
      fixture.detectChanges();
      expect(assetService.create).not.toHaveBeenCalled();
      expect(fixture.nativeElement.textContent).toContain(
        'กรุณาระบุหมายเลขหน่วยและอัตราการไหลเป็นจำนวนเต็ม',
      );
      fixture.componentInstance.assetForm.patchValue({
        common_pump_flow_rate_min: 1,
        submersible_power_rating: null,
      });
      fixture.componentInstance.save();
      expect(assetService.create).toHaveBeenCalledWith(
        expect.objectContaining({
          spec_pump: expect.objectContaining({
            pump_application: 'ปั้มจุ่ม',
            unit_number: 1,
            power_rating: null,
            flow_rate_min: 1,
          }),
        }),
      );
    });

    it('saves submersible power and flow values entered on screen', async () => {
      const { fixture, assetService } = await setup(false);
      fixture.componentInstance.assetForm.controls.category_id.setValue(8);
      fixture.detectChanges();
      for (const [id, value] of [
        ['submersible_power_rating', '2.5'],
        ['common_pump_flow_rate_min', '10'],
        ['common_pump_flow_rate_max', '100'],
      ]) {
        const input = fixture.nativeElement.querySelector(`#${id}`) as HTMLInputElement;
        input.value = value;
        input.dispatchEvent(new Event('input'));
      }
      fixture.componentInstance.save();
      expect(assetService.create).toHaveBeenCalledWith(
        expect.objectContaining({
          spec_pump: expect.objectContaining({
            power_rating: 2.5,
            flow_rate_min: 10,
            flow_rate_max: 100,
          }),
        }),
      );
    });

    it('loads legacy paddle-wheel values and retains original fields when saving', async () => {
      const { fixture, assetService } = await setup(true, null, null, {
        category_id: 9,
        unit_number: '02',
        spec_paddle_wheel_id: 91,
        spec_paddle_wheel: {
          id: 91,
          power_type: 'Electric',
          motor_brand: 'Motor',
          model: 'Old model',
          power_rating: '9.50',
          power_unit: 'kW',
          flow_rate: '1200',
          rpm_energy_source: '90 RPM; 220 V; Phase 3',
        },
      });
      for (const id of [
        'paddle_power_type',
        'paddle_unit_number',
        'paddle_motor_brand',
        'paddle_motor_model',
        'paddle_power_rating',
        'paddle_power_rating_unit',
        'paddle_energy_source_rpm',
        'paddle_voltage',
        'paddle_phase',
      ]) {
        expect(fixture.nativeElement.querySelector(`#${id}`)).toBeTruthy();
      }
      expect(fixture.nativeElement.querySelector('#flow_rate')).toBeNull();
      fixture.componentInstance.save();
      expect(assetService.update).toHaveBeenCalledWith(
        1,
        expect.objectContaining({
          unit_number: '02',
          spec_paddle_wheel_id: 91,
          spec_paddle_wheel: {
            id: 91,
            power_type: 'Electric',
            unit_number: 2,
            motor_brand: 'Motor',
            motor_model: 'Old model',
            power_rating: '9.50',
            power_rating_unit: 'kW',
            energy_source_rpm: '90',
            voltage: '220',
            phase: '3',
            model: 'Old model',
            power_unit: 'kW',
            flow_rate: '1200',
            rpm_energy_source: '90 RPM; 220 V; Phase 3',
          },
        }),
      );
    });

    it('keeps explicitly cleared paddle-wheel values instead of restoring legacy values', async () => {
      const { fixture, assetService } = await setup(true, null, null, {
        category_id: 9,
        unit_number: '0',
        spec_paddle_wheel: {
          id: 12,
          power_type: '',
          motor_brand: '',
          model: 'Legacy',
          power_rating: '',
          power_unit: 'HP',
          flow_rate: '',
          rpm_energy_source: '90 RPM; 220 V; Phase 3',
          motor_model: '',
          power_rating_unit: '',
          energy_source_rpm: '',
          voltage: '',
          phase: '',
        },
      });
      expect(fixture.componentInstance.assetForm.getRawValue()).toMatchObject({
        paddle_unit_number: null,
        paddle_motor_model: '',
        paddle_power_rating_unit: '',
        paddle_energy_source_rpm: '',
        paddle_voltage: '',
        paddle_phase: '',
      });
      fixture.componentInstance.save();
      expect(assetService.update).toHaveBeenCalledWith(
        1,
        expect.objectContaining({
          spec_paddle_wheel: expect.objectContaining({
            unit_number: null,
            motor_model: '',
            power_rating_unit: '',
            energy_source_rpm: '',
            voltage: '',
            phase: '',
          }),
        }),
      );
    });

    it('warns about unrecognized legacy energy data and preserves it', async () => {
      const { fixture, assetService } = await setup(true, null, null, {
        category_id: 9,
        spec_paddle_wheel: {
          id: 13,
          power_type: '',
          motor_brand: '',
          model: '',
          power_rating: '',
          power_unit: '',
          flow_rate: '',
          rpm_energy_source: 'Custom legacy data',
        },
      });
      expect(fixture.nativeElement.textContent).toContain('Custom legacy data');
      fixture.componentInstance.save();
      expect(assetService.update).toHaveBeenCalledWith(
        1,
        expect.objectContaining({
          spec_paddle_wheel: expect.objectContaining({ rpm_energy_source: 'Custom legacy data' }),
        }),
      );
    });

    it('retains a zero paddle-wheel unit number', async () => {
      const { fixture, assetService } = await setup(true, null, null, {
        category_id: 9,
        spec_paddle_wheel: {
          id: 14,
          power_type: '',
          unit_number: 0,
          motor_brand: '',
          model: '',
          power_rating: '',
          power_unit: '',
          flow_rate: '',
          rpm_energy_source: '',
        },
      });
      expect(fixture.componentInstance.assetForm.controls.paddle_unit_number.value).toBe(0);
      fixture.componentInstance.save();
      expect(assetService.update).toHaveBeenCalledWith(
        1,
        expect.objectContaining({
          spec_paddle_wheel: expect.objectContaining({ unit_number: 0 }),
        }),
      );
    });

    it('rejects fractional paddle-wheel unit numbers', async () => {
      const { fixture, assetService } = await setup(false);
      fixture.componentInstance.assetForm.patchValue({ category_id: 9, paddle_unit_number: 1.5 });
      fixture.componentInstance.save();
      fixture.detectChanges();
      expect(assetService.create).not.toHaveBeenCalled();
      expect(fixture.nativeElement.textContent).toContain('กรุณาระบุหมายเลขหน่วยเป็นจำนวนเต็ม');
    });

    it('retains existing fire alarm fields and unlisted annunciator brands', async () => {
      const { fixture, assetService } = await setup(true, null, null, {
        category_id: 13,
        unit_number: 'Unit-A',
        model: 'Existing asset model',
        spec_fire_alarm_id: 42,
        spec_pump: pumpSpec({ battery_specs: 'Other battery' }),
        spec_fire_alarm: {
          id: 42,
          system_type: 'Custom system',
          fcp_brand: 'FCP brand',
          fcp_model: 'FCP-1',
          cabinet_count: 0,
          annunciator_brand: 'Unlisted brand',
          battery_specs: 'Battery A',
        },
      });
      for (const id of [
        'fire_alarm_fcp_brand',
        'fcp_model',
        'fire_alarm_cabinet_count',
        'fire_alarm_annunciator_brand',
        'fire_alarm_battery_specs',
      ]) {
        expect(fixture.nativeElement.querySelector(`#${id}`)).toBeTruthy();
      }
      const select = fixture.nativeElement.querySelector(
        '#fire_alarm_annunciator_brand',
      ) as HTMLSelectElement;
      expect(select.value).toBe('Unlisted brand');
      expect(fixture.componentInstance.assetForm.getRawValue()).toMatchObject({
        fire_alarm_fcp_brand: 'FCP brand',
        fire_alarm_cabinet_count: 0,
        fire_alarm_annunciator_brand: 'Unlisted brand',
        fire_alarm_battery_specs: 'Battery A',
      });
      fixture.componentInstance.save();
      expect(assetService.update).toHaveBeenCalledWith(
        1,
        expect.objectContaining({
          unit_number: 'Unit-A',
          model: 'Existing asset model',
          spec_fire_alarm_id: 42,
          spec_fire_alarm: {
            id: 42,
            system_type: 'Custom system',
            fcp_brand: 'FCP brand',
            fcp_model: 'FCP-1',
            cabinet_count: 0,
            annunciator_brand: 'Unlisted brand',
            battery_specs: 'Battery A',
          },
        }),
      );
    });

    it('retains existing jockey pump classification, legacy details and unrelated fields', async () => {
      const { fixture, assetService } = await setup(true, null, null, {
        category_id: 15,
        unit_number: 'Unit-J',
        model: 'Existing model',
        spec_pump_id: 45,
        spec_pump: {
          id: 45,
          unit_number: 7,
          pump_application: 'custom application',
          drive_type: 'Electric',
          jockey_pump_brand: 'Unlisted',
          jockey_pump_model: 'J1',
          jockey_pump_power: 0,
          jockey_pump_power_unit: 'HP',
          jockey_pump_specs: 'Old jockey details',
          motor_brand: 'Old motor',
          flow_rate: '120',
          battery_specs: 'Old battery',
        },
      });
      for (const id of [
        'jockey_pump_brand',
        'jockey_pump_model',
        'jockey_pump_power',
        'jockey_pump_power_unit',
      ]) {
        expect(fixture.nativeElement.querySelector(`#${id}`)).toBeTruthy();
      }
      expect(fixture.nativeElement.querySelector('#common_pump_unit_number')).toBeNull();
      const select = fixture.nativeElement.querySelector('#jockey_pump_brand') as HTMLSelectElement;
      expect(select.value).toBe('Unlisted');
      expect(fixture.nativeElement.textContent).toContain('Old jockey details');
      expect(fixture.componentInstance.assetForm.getRawValue()).toMatchObject({
        jockey_pump_brand: 'Unlisted',
        jockey_pump_model: 'J1',
        jockey_pump_power: 0,
        jockey_pump_power_unit: 'HP',
      });
      fixture.componentInstance.save();
      expect(assetService.update).toHaveBeenCalledWith(
        1,
        expect.objectContaining({
          unit_number: 'Unit-J',
          model: 'Existing model',
          spec_pump_id: 45,
          spec_pump: expect.objectContaining({
            id: 45,
            unit_number: 7,
            pump_application: 'custom application',
            drive_type: 'Electric',
            jockey_pump_brand: 'Unlisted',
            jockey_pump_model: 'J1',
            jockey_pump_power: 0,
            jockey_pump_power_unit: 'HP',
            jockey_pump_specs: 'Old jockey details',
            motor_brand: 'Old motor',
            flow_rate: '120',
            battery_specs: 'Old battery',
          }),
        }),
      );
    });

    it('sets the jockey classification when changing pump category', async () => {
      const { fixture, assetService } = await setup(true, null, null, {
        category_id: 4,
        spec_pump_id: 46,
        spec_pump: {
          id: 46,
          unit_number: 4,
          pump_application: 'ส่งน้ำ',
          drive_type: 'Electric',
          motor_brand: 'Existing motor',
          power_hp: 3,
        },
      });
      fixture.componentInstance.assetForm.patchValue({
        category_id: 15,
        jockey_pump_model: 'J2',
      });
      fixture.componentInstance.save();
      expect(assetService.update).toHaveBeenCalledWith(
        1,
        expect.objectContaining({
          spec_pump_id: 46,
          spec_pump: expect.objectContaining({
            id: 46,
            unit_number: 4,
            pump_application: 'ปั๊มจ็อกกี้',
            drive_type: '',
            motor_brand: 'Existing motor',
            power_hp: 3,
            jockey_pump_model: 'J2',
          }),
        }),
      );
    });

    it('clears previously saved jockey pump power', async () => {
      const { fixture, assetService } = await setup(true, null, null, {
        category_id: 15,
        spec_pump_id: 45,
        spec_pump: {
          id: 45,
          unit_number: 0,
          pump_application: 'ปั๊มจ็อกกี้',
          drive_type: '',
          jockey_pump_power: 5.5,
        },
      });
      fixture.componentInstance.assetForm.controls.jockey_pump_power.setValue(null);
      fixture.componentInstance.save();
      expect(assetService.update).toHaveBeenCalledWith(
        1,
        expect.objectContaining({
          spec_pump: expect.objectContaining({ id: 45, jockey_pump_power: null }),
        }),
      );
    });

    it('saves a selected jockey brand and nullable pump power', async () => {
      const { fixture, assetService } = await setup(false);
      fixture.componentInstance.assetForm.controls.category_id.setValue(15);
      fixture.componentInstance.brands = [
        { id: 20, name: 'Grundfos', category_id: 15, category: { id: 15, name: '', group: '' } },
      ];
      fixture.detectChanges();
      const select = fixture.nativeElement.querySelector('#jockey_pump_brand') as HTMLSelectElement;
      expect(select.textContent).toContain('Grundfos');
      select.value = 'Grundfos';
      select.dispatchEvent(new Event('change'));
      fixture.componentInstance.save();
      expect(assetService.create).toHaveBeenCalledWith(
        expect.objectContaining({
          spec_pump: expect.objectContaining({
            jockey_pump_brand: 'Grundfos',
            jockey_pump_power: null,
          }),
        }),
      );
    });

    it('retains existing suppression system values and unlisted brands', async () => {
      const { fixture, assetService } = await setup(true, null, null, {
        category_id: 14,
        unit_number: 'Unit-B',
        model: 'Existing asset model',
        spec_fire_alarm_id: 43,
        spec_pump: pumpSpec({ battery_specs: 'Other battery' }),
        spec_fire_alarm: {
          id: 43,
          system_type: 'Custom suppression',
          fcp_brand: 'Existing FCP',
          fcp_model: 'M1',
          cabinet_count: 0,
          annunciator_brand: 'Unlisted',
          battery_specs: '48V',
        },
      });
      for (const id of [
        'fire_alarm_fcp_brand',
        'fcp_model',
        'fire_alarm_cabinet_count',
        'fire_alarm_annunciator_brand',
        'fire_alarm_battery_specs',
      ]) {
        expect(fixture.nativeElement.querySelector(`#${id}`)).toBeTruthy();
      }
      const select = fixture.nativeElement.querySelector(
        '#fire_alarm_annunciator_brand',
      ) as HTMLSelectElement;
      expect(select.value).toBe('Unlisted');
      expect(fixture.componentInstance.assetForm.getRawValue()).toMatchObject({
        fire_alarm_fcp_brand: 'Existing FCP',
        fire_alarm_cabinet_count: 0,
        fire_alarm_battery_specs: '48V',
      });
      fixture.componentInstance.save();
      expect(assetService.update).toHaveBeenCalledWith(
        1,
        expect.objectContaining({
          unit_number: 'Unit-B',
          model: 'Existing asset model',
          spec_fire_alarm_id: 43,
          spec_fire_alarm: {
            id: 43,
            system_type: 'Custom suppression',
            fcp_brand: 'Existing FCP',
            fcp_model: 'M1',
            cabinet_count: 0,
            annunciator_brand: 'Unlisted',
            battery_specs: '48V',
          },
        }),
      );
    });

    it('saves the selected suppression annunciator brand', async () => {
      const { fixture, assetService } = await setup(false);
      const component = fixture.componentInstance;
      component.assetForm.patchValue({ category_id: 14 });
      component.brands = [
        { id: 20, name: 'Notifier', category_id: 14, category: { id: 14, name: '', group: '' } },
      ];
      fixture.detectChanges();
      const select = fixture.nativeElement.querySelector(
        '#fire_alarm_annunciator_brand',
      ) as HTMLSelectElement;
      expect(select.textContent).toContain('Notifier');
      select.value = 'Notifier';
      select.dispatchEvent(new Event('change'));
      component.save();
      expect(assetService.create).toHaveBeenCalledWith(
        expect.objectContaining({
          spec_fire_alarm: expect.objectContaining({ annunciator_brand: 'Notifier' }),
        }),
      );
    });

    it('uses the new system type when changing fire alarm category', async () => {
      const { fixture, assetService } = await setup(true, null, null, {
        category_id: 13,
        spec_fire_alarm: {
          id: 44,
          system_type: 'แจ้งเหตุเพลิงไหม้',
          fcp_brand: '',
          fcp_model: '',
          cabinet_count: null,
          annunciator_brand: '',
          battery_specs: '',
        },
      });
      fixture.componentInstance.assetForm.controls.category_id.setValue(14);
      fixture.componentInstance.save();
      expect(assetService.update).toHaveBeenCalledWith(
        1,
        expect.objectContaining({
          spec_fire_alarm: expect.objectContaining({ system_type: 'ดับเพลิงชะลอ' }),
        }),
      );
    });

    it('rejects fractional suppression cabinet counts and accepts a cleared count', async () => {
      const { fixture, assetService } = await setup(false);
      fixture.componentInstance.assetForm.patchValue({
        category_id: 14,
        fire_alarm_cabinet_count: 1.5,
      });
      fixture.componentInstance.save();
      fixture.detectChanges();
      expect(assetService.create).not.toHaveBeenCalled();
      expect(fixture.nativeElement.textContent).toContain('กรุณาระบุจำนวนตู้เป็นจำนวนเต็ม');
      fixture.componentInstance.assetForm.controls.fire_alarm_cabinet_count.setValue(null);
      fixture.componentInstance.save();
      expect(assetService.create).toHaveBeenCalledWith(
        expect.objectContaining({
          spec_fire_alarm: expect.objectContaining({ cabinet_count: null }),
        }),
      );
    });

    it('rejects fractional fire alarm cabinet counts and accepts a cleared count', async () => {
      const { fixture, assetService } = await setup(false);
      fixture.componentInstance.assetForm.patchValue({
        category_id: 13,
        fire_alarm_cabinet_count: 1.5,
      });
      fixture.componentInstance.save();
      fixture.detectChanges();
      expect(assetService.create).not.toHaveBeenCalled();
      expect(fixture.nativeElement.textContent).toContain('กรุณาระบุจำนวนตู้เป็นจำนวนเต็ม');
      fixture.componentInstance.assetForm.controls.fire_alarm_cabinet_count.setValue(null);
      fixture.componentInstance.save();
      expect(assetService.create).toHaveBeenCalledWith(
        expect.objectContaining({
          spec_fire_alarm: expect.objectContaining({ cabinet_count: null }),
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

      const select = fixture.nativeElement.querySelector(
        '#fire_alarm_annunciator_brand',
      ) as HTMLSelectElement;
      expect(select).toBeTruthy();
      expect(select.textContent).toContain('Notifier');

      select.value = 'Notifier';
      select.dispatchEvent(new Event('change'));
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

    it('renders all generator fields and preserves zero and empty values on update', async () => {
      const spec = {
        id: 21,
        engine_brand: 'Diesel brand',
        engine_model: 'Model E',
        engine_power_hp: 0,
        engine_power_kw: null,
        alternator_brand: 'Unlisted brand',
        alternator_model: 'Model A',
        base_rating_kva: 0,
        base_rating_kw: null,
        fuel_tank_capacity: 0,
        battery_units: 0,
        battery_brand: 'Battery brand',
        battery_model: 'Model B',
        battery_voltage: 0,
        battery_capacity: null,
      };
      const { fixture, assetService } = await setup(true, null, null, {
        category_id: 3,
        spec_generator_id: 21,
        spec_generator: spec,
      });
      for (const id of [
        'engine_brand',
        'engine_model',
        'engine_power_hp',
        'engine_power_kw',
        'alternative_brand',
        'alternative_model',
        'base_rating_kva',
        'base_rating_kw',
        'fuel_tank_capacity',
        'battery_units',
        'battery_brand',
        'battery_model',
        'battery_voltage',
        'battery_capacity',
      ]) {
        expect(fixture.nativeElement.querySelector(`#${id}`)).toBeTruthy();
      }
      const select = fixture.nativeElement.querySelector('#alternative_brand') as HTMLSelectElement;
      expect(select.value).toBe('Unlisted brand');
      fixture.componentInstance.save();
      expect(assetService.update).toHaveBeenCalledWith(
        1,
        expect.objectContaining({ spec_generator_id: 21, spec_generator: spec }),
      );
    });

    it('rejects fractional battery counts only for generator assets', async () => {
      const { fixture, assetService } = await setup(false);
      fixture.componentInstance.assetForm.patchValue({ category_id: 3, battery_units: 1.5 });
      fixture.componentInstance.save();
      fixture.detectChanges();
      expect(assetService.create).not.toHaveBeenCalled();
      expect(fixture.nativeElement.textContent).toContain('กรุณาระบุจำนวนแบตเตอรี่เป็นจำนวนเต็ม');

      fixture.componentInstance.assetForm.controls.category_id.setValue(1);
      fixture.componentInstance.save();
      expect(assetService.create).toHaveBeenCalledOnce();
    });

    it('saves entered generator numbers as numbers and cleared values as null', async () => {
      const { fixture, assetService } = await setup(false);
      fixture.componentInstance.assetForm.controls.category_id.setValue(3);
      fixture.detectChanges();

      for (const [id, value] of [
        ['engine_power_hp', '0'],
        ['battery_units', '2'],
        ['battery_voltage', '12.5'],
      ]) {
        const input = fixture.nativeElement.querySelector(`#${id}`) as HTMLInputElement;
        input.value = value;
        input.dispatchEvent(new Event('input'));
      }
      const voltage = fixture.nativeElement.querySelector('#battery_voltage') as HTMLInputElement;
      voltage.value = '';
      voltage.dispatchEvent(new Event('input'));
      fixture.componentInstance.save();

      expect(assetService.create).toHaveBeenCalledWith(
        expect.objectContaining({
          spec_generator: expect.objectContaining({
            engine_power_hp: 0,
            battery_units: 2,
            battery_voltage: null,
          }),
        }),
      );
    });

    it('includes pump specifications when a pump category is selected', async () => {
      const { fixture, assetService } = await setup(false);
      fixture.componentInstance.assetForm.patchValue({
        category_id: 5,
        motor_model: 'MOTOR-5',
        common_pump_power_hp: 20,
        pump_model: 'PUMP-5',
        common_pump_flow_rate_min: 100,
        common_pump_flow_rate_max: 200,
        booster_pressure_tank_capacity: '300',
        booster_pressure_tank_capacity_unit: 'L',
      });

      fixture.componentInstance.save();

      expect(assetService.create).toHaveBeenCalledWith(
        expect.objectContaining({
          spec_pump: expect.objectContaining({
            motor_model: 'MOTOR-5',
            power_hp: 20,
            pump_model: 'PUMP-5',
            flow_rate_min: 100,
            flow_rate_max: 200,
            pressure_tank_capacity: '300',
            pressure_tank_capacity_unit: 'L',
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
