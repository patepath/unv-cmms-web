import {
  ChangeDetectorRef,
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  OnInit,
} from '@angular/core';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Asset, AssetDraft, Brand, Building, Category, ServiceRecord } from '../../../interface';
import { AssetService } from '../../../services/asset.service';
import { BuildingService } from '../../../services/building.service';
import { BrandService } from '../../../services/brand.service';
import { CategoryService } from '../../../services/category.service';
import { ServiceRecordService } from '../../../services/service-record.service';
import { WorkOrder, WorkOrderService } from '../../../services/work-order.service';
import { Subscription } from 'rxjs';

export type AssetFormTab = 'info' | 'wo' | 'om' | 'pm';

type AssetFormValue = ReturnType<AssetForm['assetForm']['getRawValue']>;

/** Category-specific spec field rendered by the template's generic field loop. */
export type SpecField = {
  id: string; // element id; matches the form control name
  label: string;
  width: string;
  kind: 'text' | 'select' | 'brand';
  placeholder?: string; // input placeholder, or the disabled option label for selects
  placeholderValue?: string; // select only: value attribute of the disabled option
  options?: string[];
  brandOptions?: boolean; // brand select only: list the brands loaded for the category
};

function textField(id: string, label: string, placeholder = '', width = '10rem'): SpecField {
  return { id, label, width, kind: 'text', placeholder };
}

function selectField(
  id: string,
  label: string,
  placeholder: string,
  options: string[],
  width = '20rem',
  placeholderValue?: string,
): SpecField {
  return { id, label, width, kind: 'select', placeholder, placeholderValue, options };
}

function brandField(
  id: string,
  label: string,
  placeholder: string,
  brandOptions = false,
  width = '20rem',
): SpecField {
  return { id, label, width, kind: 'brand', placeholder, brandOptions };
}

const engineFields = [
  textField('motor_model', 'รุ่นเครื่องยนต์'),
  textField('motor_power_hp', 'กำลังเครื่องยนต์ (HP)'),
];
const motorFields = [
  textField('motor_model', 'รุ่นมอเตอร์'),
  textField('motor_power_hp', 'กำลังมอเตอร์ (HP)'),
];
const dieselEngineFields = [
  textField('diesel_engine_model', 'รุ่นเครื่องยนต์ดีเซล'),
  textField('diesel_engine_power_hp', 'กำลังเครื่องยนต์ (HP)'),
];
const pumpWithBrandOptionsFields = [
  brandField('pump_brand', 'ยี่ห้อปั้ม', 'เลือกยี่ห้อปั้ม', true),
  textField('pump_model', 'รุ่นปั้ม'),
];
const flowRangeFields = [
  textField('flow_rate_min', 'อัตราการไหล (ลิตร/นาที)', 'เริ่มต้น'),
  textField('flow_rate_max', 'อัตราการไหล (ลิตร/นาที)', 'สูงสุด'),
];
const flowRateField = textField('flow_rate', 'อัตราการไหล (ลิตร/นาที)');
const rpmField = textField('rpm', 'รอบต่อนาที (RPM)');
const waterPumpModelField = textField('water_pump_model', 'รุ่นเครื่องสูบน้ำ');
const batteryField = textField('battery', 'แบตเตอรี่', '', '20rem');
const fireAlarmFields = [
  textField('fcp_model', 'รุ่น FCP', '', '20rem'),
  textField('cabinet_total', 'จำนวนตู้'),
  brandField('annuciator_brand', 'ยี่ห้อแอนนูซิเอเตอร์', 'เลือกยี่ห้อ', true, '10rem'),
  batteryField,
];

const SPEC_FIELDS_BY_CATEGORY: Record<number, SpecField[]> = {
  // หม้อแปลง
  1: [
    selectField('tr_type', 'ประเภทหม้อแปลง', 'เลือกประเภทหม้อแปลง', ['Dry Type', 'Oil Type']),
    textField('rate_capacity', 'กำลังไฟฟ้า (kVA)'),
    selectField('protection_equipment', 'ประเภทอุปกรณ์ป้องกัน', 'เลือกอุปกรณ์ป้องกัน', [
      'Drop Out Fuse',
      'RMU',
    ]),
  ],
  // ตู้เมน
  2: [
    selectField('main_type', 'ประเภทตู้เมน', 'เลือกประเภทตู้เมน', ['-', 'ACB', 'MCB', 'MCCB']),
    textField('rate_current', 'กระแสไฟฟ้า (AMP)'),
  ],
  // เครื่องกำเนิดไฟฟ้า
  3: [
    textField('engine_model', 'รุ่นเครื่องยนต์'),
    textField('engine_power_hp', 'กำลังเครื่องยนต์ (HP)'),
    textField('engine_power_kw', 'กำลังเครื่องยนต์ (KW)'),
    brandField('alternative_brand', 'ยี่ห้อทางเลือก', 'เลือกยี่ห้อทางเลือก', true),
    textField('alternative_model', 'รุ่นเครื่องยนต์ทางเลือก'),
    textField('base_rating_kva', 'กำลังไฟฟ้าพิกัด (kVA)'),
    textField('base_rating_kw', 'กำลังไฟฟ้าพิกัด (KW)'),
    textField('fuel_tank_capacity', 'ความจุถังน้ำมัน (ลิตร)'),
  ],
  // ปั้มส่งน้ำ
  4: [...engineFields, ...pumpWithBrandOptionsFields, ...flowRangeFields],
  // ปั้มเพิ่มแรงดัน
  5: [
    ...engineFields,
    ...pumpWithBrandOptionsFields,
    ...flowRangeFields,
    textField('pressure_tank_capacity', 'ความจุถังแรงดัน (ลิตร)', 'ความจุถังแรงดัน'),
  ],
  // ปั้มดับเพลิง
  6: [
    ...dieselEngineFields,
    brandField('fire_pump_brand', 'ยี่ห้อปั้มดับเพลิง', 'เลือกยี่ห้อปั้มดับเพลิง', true),
    textField('fire_pump_model', 'รุ่นปั้มดับเพลิง'),
    textField('fire_pump_flow_rate', 'อัตราการไหล (m3/hr)'),
  ],
  // ปั้มเติมอากาศ
  7: [
    ...motorFields,
    brandField('blower_brand', 'ยี่ห้อปั้มเติมอากาศ', 'เลือกยี่ห้อปั้มเติมอากาศ', true),
    textField('blower_model', 'รุ่นปั้มเติมอากาศ'),
    textField('blower_airflow_capacity', 'ความจุอากาศ'),
    selectField(
      'blower_airflow_capacity_unit',
      'หน่วยความจุอากาศ',
      'เลือกหน่วย',
      ['m3/hr', 'l/m'],
      '10rem',
      '',
    ),
  ],
  // ปั้มจุ่ม
  8: [...motorFields, flowRateField],
  // กังหันตีน้ำ
  9: [
    ...motorFields,
    flowRateField,
    rpmField,
    textField('voltage', 'แรงดันไฟฟ้า (V)'),
    textField('phase', 'เฟส'),
  ],
  // สปริงเกอร์
  10: [...motorFields, ...pumpWithBrandOptionsFields, ...flowRangeFields],
  // เครื่องสูบน้ำระบบเครื่องยนต์
  11: [...dieselEngineFields, waterPumpModelField, batteryField],
  // เครื่องสูบน้ำระบบไฟฟ้า
  12: [...motorFields, waterPumpModelField, flowRateField, rpmField],
  // แจ้งเหตุเพลิงไหม้ / ดับเพลิงชะลอ
  13: fireAlarmFields,
  14: fireAlarmFields,
};

const PUMP_CATEGORY_IDS = new Set([4, 5, 6, 7, 8, 10, 11, 12]);
const PUMP_APPLICATION_BY_CATEGORY: Partial<Record<number, string>> = {
  4: 'ส่งน้ำ',
  5: 'เพิ่มแรงดัน',
  6: 'ดับเพลิง',
  7: 'เติมอากาศ',
  11: 'สูบน้ำเครื่องยนต์',
  12: 'สูบน้ำไฟฟ้า',
};

function validateGpsCoordinates(control: AbstractControl): ValidationErrors | null {
  const latitude = control.get('latitude')?.value;
  const longitude = control.get('longitude')?.value;
  if (latitude == null && longitude == null) return null;
  if (
    typeof latitude !== 'number' ||
    typeof longitude !== 'number' ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return { invalidGps: true };
  }
  return null;
}

@Component({
  selector: 'app-asset-form',
  imports: [ReactiveFormsModule, DatePipe, RouterLink],
  templateUrl: './asset-form.html',
  styleUrl: './asset-form.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AssetForm implements OnInit, OnDestroy {
  public buildings: Building[] = [];
  public brands: Brand[] = [];
  public categories: Category[] = [];
  public selectedBuildingId = 0;
  public isSaving = false;
  public errorMessage = '';
  public activeTab: AssetFormTab = 'info';
  public workOrders: WorkOrder[] = [];
  public omHistory: ServiceRecord[] = [];
  public pmHistory: ServiceRecord[] = [];
  private assetId: number | null = null;
  private selectedCategoryId = 0;
  private specTransformerId: number | null = null;
  private returnPage: number | null = null;
  private categorySubscription?: Subscription;
  private brandSubscription?: Subscription;
  private pendingBrandSelections: Partial<
    Record<
      'alternative_brand' | 'pump_brand' | 'fire_pump_brand' | 'blower_brand' | 'annuciator_brand',
      string
    >
  > = {};
  private specGeneratorId: number | null = null;
  private specElectricalPanelId: number | null = null;
  private specFireAlarmId: number | null = null;
  private specPumpId: number | null = null;
  private specPaddleWheelId: number | null = null;

  public assetForm = new FormGroup(
    {
      id: new FormControl(0),
      category_id: new FormControl(0),
      equipment_code: new FormControl(''),
      building_ids: new FormControl<number[]>([]),
      location: new FormControl(''),
      latitude: new FormControl<number | null>(null),
      longitude: new FormControl<number | null>(null),
      floor: new FormControl(''),
      no: new FormControl(''),
      tag: new FormControl(''),
      brand_id: new FormControl(0),

      // หม้อแปลง
      tr_type: new FormControl(''),
      rate_capacity: new FormControl(''),
      protection_equipment: new FormControl(''),

      // ตู้เมน
      main_type: new FormControl(''),
      rate_current: new FormControl(''),
      unit_current: new FormControl(''),

      // เครื่องกำเนิดไฟฟ้า
      engine_model: new FormControl(''),
      engine_power_hp: new FormControl(0),
      engine_power_kw: new FormControl(0),
      alternative_brand: new FormControl(0),
      alternative_model: new FormControl(''),
      base_rating_kva: new FormControl(0),
      base_rating_kva_unit: new FormControl(''),
      base_rating_kw: new FormControl(0),
      fuel_tank_capacity: new FormControl(0),

      // ปั้มส่งน้ำ
      unit_number: new FormControl(0),
      motor_model: new FormControl(''),
      motor_power_hp: new FormControl(0),
      pump_brand: new FormControl(0),
      pump_model: new FormControl(''),
      flow_rate_min: new FormControl(),
      flow_rate_max: new FormControl(),

      // ปั้มเพิ่มแรงดัน
      pressure_tank_capacity: new FormControl(0),

      // ปั้มดับเพลิง
      diesel_engine_model: new FormControl(''),
      diesel_engine_power_hp: new FormControl(0),
      fire_pump_brand: new FormControl(0),
      fire_pump_model: new FormControl(''),
      fire_pump_flow_rate: new FormControl(0),

      // ปั้มเติมอากาศ
      blower_brand: new FormControl(0),
      blower_model: new FormControl(''),
      blower_airflow_capacity: new FormControl(0),
      blower_airflow_capacity_unit: new FormControl(''),

      // ปั้มจุ่ม
      flow_rate: new FormControl(),

      // กังหันตีน้ำ
      rpm: new FormControl(0),
      voltage: new FormControl(0),
      phase: new FormControl(0),

      // สปริงเกอร์

      // เครื่องสูบน้ำระบบเครื่องยนต์
      water_pump_model: new FormControl(''),
      battery: new FormControl(''),

      // เครื่องสูบน้ำระบบไฟฟ้า

      // แจ้งเหตุเพลิงไหม้
      fcp_model: new FormControl(''),
      cabinet_total: new FormControl(0),
      annuciator_brand: new FormControl(0),

      // ดับเพลิงชะลอ
    },
    { validators: validateGpsCoordinates },
  );

  constructor(
    private readonly router: Router,
    private readonly route: ActivatedRoute,
    private readonly assetService: AssetService,
    private readonly buildingService: BuildingService,
    private readonly brandService: BrandService,
    private readonly categoryService: CategoryService,
    private readonly serviceRecordService: ServiceRecordService,
    private readonly workOrderService: WorkOrderService,
    private readonly changeDetector: ChangeDetectorRef,
  ) {}

  public get isEditing(): boolean {
    return this.assetId !== null;
  }

  public get specFields(): SpecField[] {
    return SPEC_FIELDS_BY_CATEGORY[this.assetForm.controls.category_id.value ?? 0] ?? [];
  }

  public get specFieldsInRow(): boolean {
    return this.assetForm.controls.category_id.value === 1;
  }

  public get workOrdersForAsset(): WorkOrder[] {
    if (this.assetId === null) {
      return [];
    }
    return this.workOrders.filter((order) => order.assetId === this.assetId);
  }

  public selectTab(tab: AssetFormTab): void {
    this.activeTab = tab;
  }

  ngOnInit(): void {
    const selectedCategoryId = Number(this.route.snapshot.queryParamMap.get('selectedCategoryId'));
    this.selectedCategoryId =
      Number.isInteger(selectedCategoryId) && selectedCategoryId > 0 ? selectedCategoryId : 0;
    const rawPage = this.route.snapshot.queryParamMap.get('page');
    if (rawPage !== null) {
      const page = Number(rawPage);
      if (Number.isSafeInteger(page) && page >= 0) this.returnPage = page;
    }

    this.buildingService.get().subscribe({
      next: (buildings) => {
        this.buildings = buildings;
        this.changeDetector.markForCheck();
      },
      error: (error: HttpErrorResponse) => {
        this.errorMessage = error.error?.error ?? 'ไม่สามารถโหลดข้อมูลอาคารได้';
        this.changeDetector.markForCheck();
      },
    });

    this.categoryService.get().subscribe({
      next: (categories) => {
        this.categories = categories;
        this.changeDetector.markForCheck();
      },
      error: (error: HttpErrorResponse) => {
        this.errorMessage = error.error?.error ?? 'ไม่สามารถโหลดข้อมูลประเภทอุปกรณ์ได้';
        this.changeDetector.markForCheck();
      },
    });

    this.categorySubscription = this.assetForm.controls.category_id.valueChanges.subscribe(
      (categoryId) => this.loadBrands(Number(categoryId)),
    );
    this.assetForm.patchValue({ category_id: this.selectedCategoryId });

    this.route.queryParamMap.subscribe((params) => {
      const id = Number(params.get('id'));

      if (id > 0) {
        this.assetId = id;
        this.assetService.get(id).subscribe({
          next: (asset) => this.populateForm(asset),
          error: (error: HttpErrorResponse) => {
            this.errorMessage = error.error?.error ?? 'ไม่สามารถโหลดข้อมูล asset ได้';
          },
        });
      }
    });
  }

  public ngOnDestroy(): void {
    this.categorySubscription?.unsubscribe();
    this.brandSubscription?.unsubscribe();
  }

  public save(): void {
    if (this.assetForm.invalid || this.isSaving) {
      if (this.assetForm.invalid) this.assetForm.markAllAsTouched();
      return;
    }

    this.isSaving = true;
    this.errorMessage = '';
    const draft = this.buildAssetDraft();
    const request =
      this.assetId === null
        ? this.assetService.create(draft)
        : this.assetService.update(this.assetId, draft);

    request.subscribe({
      next: () => this.returnToAssetList(),
      error: (error: HttpErrorResponse) => {
        this.isSaving = false;
        this.errorMessage = error.error?.error ?? 'ไม่สามารถบันทึกข้อมูล asset ได้';
      },
    });
  }

  private buildAssetDraft(): AssetDraft {
    const value = this.assetForm.getRawValue();
    return {
      category_id: value.category_id || null,
      equipment_code: value.equipment_code ?? '',
      location: value.location ?? '',
      latitude: value.latitude,
      longitude: value.longitude,
      floor: value.floor ?? '',
      asset_no: value.no ?? '',
      asset_tag: value.tag ?? '',
      building_ids: value.building_ids ?? [],
      brand_id: value.brand_id || null,
      model: value.engine_model ?? '',
      unit_number: String(value.unit_number ?? ''),
      status: 'ACTIVE',
      ...this.buildTransformerSpec(value),
      ...this.buildElectricalPanelSpec(value),
      ...this.buildGeneratorSpec(value),
      ...this.buildPumpSpec(value),
      ...this.buildPaddleWheelSpec(value),
      ...this.buildFireAlarmSpec(value),
    };
  }

  private buildTransformerSpec(value: AssetFormValue): Partial<AssetDraft> {
    if (value.category_id !== 1) return {};
    return {
      spec_transformer_id: this.specTransformerId,
      spec_transformer: {
        id: this.specTransformerId ?? 0,
        transformer_type: value.tr_type ?? '',
        rated_capacity_kva: value.rate_capacity ?? '',
        unit_of_capacity: 'kVA',
        hv_protection_equipment: value.protection_equipment ?? '',
      },
    };
  }

  private buildElectricalPanelSpec(value: AssetFormValue): Partial<AssetDraft> {
    if (value.category_id !== 2) return {};
    return {
      spec_electrical_panel_id: this.specElectricalPanelId,
      spec_electrical_panel: {
        id: this.specElectricalPanelId ?? 0,
        main_type: String(value.main_type ?? ''),
        brand: '',
        rate_current: value.rate_current ? Number(value.rate_current) : null,
        unit_rate_current: 'A',
        in_iu: '',
        ue: '',
        icu: '',
        ics: '',
        icw: '',
        uimp: '',
        hz: '50Hz',
        cat_type: '',
        l_setting: '',
        time_of_l: '',
        s_setting: '',
      },
    };
  }

  private buildGeneratorSpec(value: AssetFormValue): Partial<AssetDraft> {
    if (value.category_id !== 3) return {};
    return {
      spec_generator_id: this.specGeneratorId,
      spec_generator: {
        id: this.specGeneratorId ?? 0,
        engine_brand: '',
        engine_model: value.engine_model ?? '',
        engine_power_hp: value.engine_power_hp ? Number(value.engine_power_hp) : null,
        engine_power_kw: value.engine_power_kw ? Number(value.engine_power_kw) : null,
        alternator_brand:
          this.brands.find((brand) => brand.id === value.alternative_brand)?.name ?? '',
        alternator_model: value.alternative_model ?? '',
        base_rating_kva: value.base_rating_kva ? Number(value.base_rating_kva) : null,
        base_rating_kw: value.base_rating_kw ? Number(value.base_rating_kw) : null,
        fuel_tank_capacity: value.fuel_tank_capacity ? Number(value.fuel_tank_capacity) : null,
        fuel_tank_unit: 'Litre',
      },
    };
  }

  private buildPumpSpec(value: AssetFormValue): Partial<AssetDraft> {
    const categoryId = value.category_id ?? 0;
    if (!PUMP_CATEGORY_IDS.has(categoryId)) return {};

    const usesDieselEngine = categoryId === 6 || categoryId === 11;
    const enginePower = usesDieselEngine ? value.diesel_engine_power_hp : value.motor_power_hp;
    let driveType = '';

    if (categoryId === 11) {
      driveType = 'Diesel';
    } else if (categoryId === 12) {
      driveType = 'Electric';
    }

    return {
      spec_pump_id: this.specPumpId,
      spec_pump: {
        id: this.specPumpId ?? 0,
        pump_application: PUMP_APPLICATION_BY_CATEGORY[categoryId] ?? 'สปริงเกอร์',
        drive_type: driveType,
        motor_brand: '',
        motor_model: usesDieselEngine
          ? (value.diesel_engine_model ?? '')
          : (value.motor_model ?? ''),
        power_rating: enginePower ? Number(enginePower) : null,
        power_unit: 'HP',
        motor_rpm: categoryId === 12 ? String(value.rpm ?? '') : '',
        pump_brand: this.findBrandName(this.getPumpBrandId(value, categoryId)),
        pump_model: this.getPumpModel(value, categoryId),
        flow_rate: this.getPumpFlowRate(value, categoryId),
        flow_rate_unit: this.getPumpFlowRateUnit(value, categoryId),
        pressure_tank_capacity: String(value.pressure_tank_capacity ?? ''),
        jockey_pump_specs: '',
        battery_specs: value.battery ?? '',
      },
    };
  }

  private getPumpBrandId(value: AssetFormValue, categoryId: number) {
    if (categoryId === 6) return value.fire_pump_brand;
    if (categoryId === 7) return value.blower_brand;
    return value.pump_brand;
  }

  private getPumpModel(value: AssetFormValue, categoryId: number): string {
    switch (categoryId) {
      case 6:
        return value.fire_pump_model ?? '';
      case 7:
        return value.blower_model ?? '';
      case 11:
      case 12:
        return value.water_pump_model ?? '';
      default:
        return value.pump_model ?? '';
    }
  }

  private getPumpFlowRate(value: AssetFormValue, categoryId: number): string {
    if ([4, 5, 10].includes(categoryId)) {
      return `${value.flow_rate_min ?? ''}-${value.flow_rate_max ?? ''}`;
    }
    if (categoryId === 6) return String(value.fire_pump_flow_rate ?? '');
    if (categoryId === 7) return String(value.blower_airflow_capacity ?? '');
    return String(value.flow_rate ?? '');
  }

  private getPumpFlowRateUnit(value: AssetFormValue, categoryId: number): string {
    if (categoryId === 6) return 'm3/hr';
    if (categoryId === 7) return value.blower_airflow_capacity_unit ?? '';
    return 'l/min';
  }

  private findBrandName(brandId: number | null): string {
    return this.brands.find((brand) => brand.id === brandId)?.name ?? '';
  }

  private buildPaddleWheelSpec(value: AssetFormValue): Partial<AssetDraft> {
    if (value.category_id !== 9) return {};
    return {
      spec_paddle_wheel_id: this.specPaddleWheelId,
      spec_paddle_wheel: {
        id: this.specPaddleWheelId ?? 0,
        power_type: '',
        motor_brand: '',
        model: value.motor_model ?? '',
        power_rating: String(value.motor_power_hp ?? ''),
        power_unit: 'HP',
        flow_rate: String(value.flow_rate ?? ''),
        rpm_energy_source: `${value.rpm ?? ''} RPM; ${value.voltage ?? ''} V; Phase ${value.phase ?? ''}`,
      },
    };
  }

  private buildFireAlarmSpec(value: AssetFormValue): Partial<AssetDraft> {
    if (![13, 14].includes(value.category_id ?? 0)) return {};
    return {
      spec_fire_alarm_id: this.specFireAlarmId,
      spec_fire_alarm: {
        id: this.specFireAlarmId ?? 0,
        system_type: value.category_id === 13 ? 'แจ้งเหตุเพลิงไหม้' : 'ดับเพลิงชะลอ',
        fcp_brand: '',
        fcp_model: value.fcp_model ?? '',
        cabinet_count: value.cabinet_total ? Number(value.cabinet_total) : null,
        annunciator_brand:
          this.brands.find((brand) => brand.id === value.annuciator_brand)?.name ?? '',
        battery_specs: value.battery ?? '',
      },
    };
  }

  private populateForm(asset: Asset): void {
    const categoryId = asset.category_id ?? 0;
    const pumpFlowRate = asset.spec_pump?.flow_rate ?? '';
    const flowRateRange = this.parseFlowRateRange(pumpFlowRate);
    const paddleWheelEnergy = this.parsePaddleWheelEnergySource(
      asset.spec_paddle_wheel?.rpm_energy_source ?? '',
    );
    let rpm = 0;
    if (categoryId === 9) {
      rpm = Number(paddleWheelEnergy.rpm) || 0;
    } else if (categoryId === 12) {
      rpm = Number(asset.spec_pump?.motor_rpm) || 0;
    }
    this.specTransformerId = asset.spec_transformer_id ?? asset.spec_transformer?.id ?? null;
    this.specGeneratorId = asset.spec_generator_id ?? asset.spec_generator?.id ?? null;
    this.specElectricalPanelId =
      asset.spec_electrical_panel_id ?? asset.spec_electrical_panel?.id ?? null;
    this.specFireAlarmId = asset.spec_fire_alarm_id ?? asset.spec_fire_alarm?.id ?? null;
    this.specPumpId = asset.spec_pump_id ?? asset.spec_pump?.id ?? null;
    this.specPaddleWheelId = asset.spec_paddle_wheel_id ?? asset.spec_paddle_wheel?.id ?? null;
    this.assetForm.patchValue({
      id: asset.id,
      equipment_code: asset.equipment_code,
      building_ids: asset.buildings.map((building) => building.id),
      location: asset.location,
      latitude: asset.latitude ?? null,
      longitude: asset.longitude ?? null,
      floor: asset.floor,
      no: asset.asset_no,
      tag: asset.asset_tag,
      unit_number: Number(asset.unit_number) || 0,
      diesel_engine_model: [6, 11].includes(categoryId) ? (asset.spec_pump?.motor_model ?? '') : '',
      diesel_engine_power_hp: [6, 11].includes(categoryId)
        ? (asset.spec_pump?.power_rating ?? 0)
        : 0,
      fire_pump_model: categoryId === 6 ? (asset.spec_pump?.pump_model ?? '') : '',
      fire_pump_flow_rate: categoryId === 6 ? Number(pumpFlowRate) || 0 : 0,
      blower_model: categoryId === 7 ? (asset.spec_pump?.pump_model ?? '') : '',
      blower_airflow_capacity: categoryId === 7 ? Number(pumpFlowRate) || 0 : 0,
      blower_airflow_capacity_unit: categoryId === 7 ? (asset.spec_pump?.flow_rate_unit ?? '') : '',
      tr_type: asset.spec_transformer?.transformer_type ?? '',
      rate_capacity: asset.spec_transformer?.rated_capacity_kva ?? '',
      protection_equipment: asset.spec_transformer?.hv_protection_equipment ?? '',
      main_type: asset.spec_electrical_panel?.main_type ?? '',
      rate_current: asset.spec_electrical_panel?.rate_current
        ? String(asset.spec_electrical_panel.rate_current)
        : '',
      engine_model: asset.spec_generator?.engine_model ?? '',
      engine_power_hp: asset.spec_generator?.engine_power_hp ?? 0,
      engine_power_kw: asset.spec_generator?.engine_power_kw ?? 0,
      alternative_model: asset.spec_generator?.alternator_model ?? '',
      base_rating_kva: asset.spec_generator?.base_rating_kva ?? 0,
      base_rating_kw: asset.spec_generator?.base_rating_kw ?? 0,
      fuel_tank_capacity: asset.spec_generator?.fuel_tank_capacity ?? 0,
      motor_model:
        categoryId === 9
          ? (asset.spec_paddle_wheel?.model ?? '')
          : (asset.spec_pump?.motor_model ?? ''),
      motor_power_hp:
        categoryId === 9
          ? Number(asset.spec_paddle_wheel?.power_rating) || 0
          : (asset.spec_pump?.power_rating ?? 0),
      pump_model: asset.spec_pump?.pump_model ?? '',
      flow_rate_min: flowRateRange.min,
      flow_rate_max: flowRateRange.max,
      flow_rate: categoryId === 9 ? (asset.spec_paddle_wheel?.flow_rate ?? '') : pumpFlowRate,
      pressure_tank_capacity: asset.spec_pump?.pressure_tank_capacity
        ? Number(asset.spec_pump.pressure_tank_capacity)
        : 0,
      battery: asset.spec_pump?.battery_specs ?? asset.spec_fire_alarm?.battery_specs ?? '',
      water_pump_model: asset.spec_pump?.pump_model ?? '',
      fcp_model: asset.spec_fire_alarm?.fcp_model ?? '',
      cabinet_total: asset.spec_fire_alarm?.cabinet_count ?? 0,
      rpm,
      voltage: categoryId === 9 ? Number(paddleWheelEnergy.voltage) || 0 : 0,
      phase: categoryId === 9 ? Number(paddleWheelEnergy.phase) || 0 : 0,
    });

    this.assetForm.controls.category_id.setValue(categoryId, { emitEvent: false });
    let pumpBrandSelection: Record<string, string>;
    if (asset.category_id === 6) {
      pumpBrandSelection = { fire_pump_brand: asset.spec_pump?.pump_brand ?? '' };
    } else if (asset.category_id === 7) {
      pumpBrandSelection = { blower_brand: asset.spec_pump?.pump_brand ?? '' };
    } else {
      pumpBrandSelection = { pump_brand: asset.spec_pump?.pump_brand ?? '' };
    }

    this.pendingBrandSelections = {
      alternative_brand: asset.spec_generator?.alternator_brand ?? '',
      annuciator_brand: asset.spec_fire_alarm?.annunciator_brand ?? '',
      ...pumpBrandSelection,
    };
    this.loadBrands(asset.category_id ?? 0, asset.brand_id ?? 0);
    this.loadHistory(asset.id);
  }

  private parseFlowRateRange(flowRate: string): { min: string; max: string } {
    const separatorIndex = flowRate.indexOf('-', 1);
    if (separatorIndex < 0) return { min: '', max: '' };
    return {
      min: flowRate.slice(0, separatorIndex),
      max: flowRate.slice(separatorIndex + 1),
    };
  }

  private parsePaddleWheelEnergySource(source: string): {
    rpm: string;
    voltage: string;
    phase: string;
  } {
    const match = source.match(/^\s*(.*?)\s*RPM;\s*(.*?)\s*V;\s*Phase\s*(.*?)\s*$/);
    if (!match) return { rpm: '', voltage: '', phase: '' };
    return { rpm: match[1], voltage: match[2], phase: match[3] };
  }

  private loadHistory(assetId: number): void {
    this.serviceRecordService.getByAssetIdAndType(assetId, 'OM').subscribe({
      next: (records) => {
        this.omHistory = records;
        this.changeDetector.markForCheck();
      },
      error: (error: HttpErrorResponse) => {
        this.errorMessage = error.error?.error ?? 'ไม่สามารถโหลดประวัติ OM ได้';
        this.changeDetector.markForCheck();
      },
    });

    this.serviceRecordService.getByAssetIdAndType(assetId, 'PM').subscribe({
      next: (records) => {
        this.pmHistory = records;
        this.changeDetector.markForCheck();
      },
      error: (error: HttpErrorResponse) => {
        this.errorMessage = error.error?.error ?? 'ไม่สามารถโหลดประวัติ PM ได้';
        this.changeDetector.markForCheck();
      },
    });

    this.workOrderService.get().subscribe({
      next: (orders) => {
        this.workOrders = orders;
        this.changeDetector.markForCheck();
      },
      error: (error: HttpErrorResponse) => {
        this.errorMessage = error.error?.error ?? 'ไม่สามารถโหลดประวัติ work order ได้';
        this.changeDetector.markForCheck();
      },
    });
  }

  public get selectedBuildings(): Building[] {
    const selectedIds = new Set(this.assetForm.controls.building_ids.value ?? []);

    return this.buildings
      .filter((building) => selectedIds.has(building.id))
      .sort((a, b) => a.code.localeCompare(b.code, 'th'));
  }

  public get availableBuildings(): Building[] {
    const selectedIds = new Set(this.assetForm.controls.building_ids.value ?? []);
    return this.buildings
      .filter((building) => !selectedIds.has(building.id))
      .sort((a, b) => a.code.localeCompare(b.code, 'th'));
  }

  public selectBuilding(event: Event): void {
    this.selectedBuildingId = Number((event.target as HTMLSelectElement).value);
  }

  public addBuilding(): void {
    if (!this.availableBuildings.some((building) => building.id === this.selectedBuildingId)) {
      return;
    }

    const buildingIds = this.assetForm.controls.building_ids.value ?? [];
    this.assetForm.controls.building_ids.setValue([...buildingIds, this.selectedBuildingId]);
    this.selectedBuildingId = 0;
  }

  public removeBuilding(buildingId: number): void {
    const buildingIds = this.assetForm.controls.building_ids.value ?? [];
    this.assetForm.controls.building_ids.setValue(buildingIds.filter((id) => id !== buildingId));
  }

  private loadBrands(categoryId: number, preferredBrandId = 0): void {
    this.brandSubscription?.unsubscribe();
    this.assetForm.controls.brand_id.setValue(preferredBrandId, { emitEvent: false });
    this.brands = [];

    this.selectedCategoryId = Number.isInteger(categoryId) && categoryId > 0 ? categoryId : 0;
    if (this.selectedCategoryId === 0) {
      this.changeDetector.markForCheck();
      return;
    }

    this.brandSubscription = this.brandService.getByCategory(this.selectedCategoryId).subscribe({
      next: (brands) => {
        this.brands = [...brands].sort((a, b) => a.name.localeCompare(b.name, 'th'));
        if (!this.brands.some((brand) => brand.id === preferredBrandId)) {
          this.assetForm.controls.brand_id.setValue(0, { emitEvent: false });
        }
        for (const [control, name] of Object.entries(this.pendingBrandSelections)) {
          if (!name) continue;
          const match = this.brands.find((brand) => brand.name === name);
          this.assetForm.get(control)?.setValue(match?.id ?? 0, { emitEvent: false });
        }
        this.pendingBrandSelections = {};
        this.changeDetector.markForCheck();
      },
      error: (error: HttpErrorResponse) => {
        this.errorMessage = error.error?.error ?? 'ไม่สามารถโหลดข้อมูลยี่ห้อได้';
        this.changeDetector.markForCheck();
      },
    });
  }

  public cancel(): void {
    this.returnToAssetList();
  }

  private returnToAssetList(): void {
    void this.router.navigate(['/admin/assets-list'], {
      queryParams: {
        selectedCategoryId: this.selectedCategoryId || null,
        ...(this.returnPage === null ? {} : { page: this.returnPage }),
      },
    });
  }
}
