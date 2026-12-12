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
import {
  Asset,
  AssetDraft,
  Brand,
  Building,
  Category,
  LegacySpecPump,
  ServiceRecord,
  SpecPaddleWheel,
  SpecPump,
} from '../../../interface';
import { AssetService } from '../../../services/asset.service';
import { BuildingService } from '../../../services/building.service';
import { BrandService } from '../../../services/brand.service';
import { CategoryService } from '../../../services/category.service';
import { ServiceRecordService } from '../../../services/service-record.service';
import { WorkOrder, WorkOrderService } from '../../../services/work-order.service';
import { Subscription } from 'rxjs';

export type AssetFormTab = 'info' | 'wo' | 'pm' | 'om';

type AssetFormValue = ReturnType<AssetForm['assetForm']['getRawValue']>;

/** Category-specific spec field rendered by the template's generic field loop. */
export type SpecField = {
  id: string; // element id; matches the form control name
  label: string;
  width: string;
  kind: 'text' | 'number' | 'select' | 'brand' | 'brand-name';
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

const fireAlarmFields: SpecField[] = [
  textField('fire_alarm_fcp_brand', 'ยี่ห้อ FCP', '', '20rem'),
  textField('fcp_model', 'รุ่น FCP', '', '20rem'),
  { ...textField('fire_alarm_cabinet_count', 'จำนวนตู้'), kind: 'number' },
  {
    ...brandField('fire_alarm_annunciator_brand', 'ยี่ห้อแอนนูซิเอเตอร์', 'เลือกยี่ห้อ', true),
    kind: 'brand-name',
  },
  textField('fire_alarm_battery_specs', 'แบตเตอรี่', '', '20rem'),
];

const commonPumpMotorIdentityFields: SpecField[] = [
  { ...textField('common_pump_unit_number', 'หมายเลขหน่วย'), kind: 'number' },
  textField('common_pump_motor_brand', 'ยี่ห้อมอเตอร์', '', '20rem'),
  textField('motor_model', 'รุ่นมอเตอร์'),
];
const commonPumpMotorFields: SpecField[] = [
  ...commonPumpMotorIdentityFields,
  { ...textField('common_pump_power_hp', 'กำลังมอเตอร์ (HP)'), kind: 'number' },
];
const commonPumpFlowFields: SpecField[] = [
  { ...textField('common_pump_flow_rate_min', 'อัตราการไหลต่ำสุด'), kind: 'number' },
  { ...textField('common_pump_flow_rate_max', 'อัตราการไหลสูงสุด'), kind: 'number' },
  textField('common_pump_flow_rate_unit', 'หน่วยอัตราการไหล'),
];
const commonPumpPumpFields: SpecField[] = [
  {
    ...brandField('common_pump_brand', 'ยี่ห้อปั๊ม', 'เลือกยี่ห้อปั๊ม', true),
    kind: 'brand-name',
  },
  textField('pump_model', 'รุ่นปั๊ม'),
];
const commonPumpFields: SpecField[] = [
  ...commonPumpMotorFields,
  ...commonPumpPumpFields,
  ...commonPumpFlowFields,
];
const ratedPumpFields: SpecField[] = [
  textField('common_pump_motor_brand', 'ยี่ห้อมอเตอร์', '', '20rem'),
  textField('motor_model', 'รุ่นมอเตอร์'),
  { ...textField('rated_pump_power_rating', 'กำลังมอเตอร์พิกัด'), kind: 'number' },
  textField('rated_pump_power_rating_unit', 'หน่วยกำลังมอเตอร์'),
  ...commonPumpPumpFields,
  ...commonPumpFlowFields,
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
  // ตู้ไฟฟ้า
  2: [
    selectField('main_type', 'ประเภทตู้เมน', 'เลือกประเภทตู้เมน', ['-', 'ACB', 'MCB', 'MCCB']),
    { ...textField('rate_current', 'กระแสไฟฟ้าพิกัด'), kind: 'number' },
    textField('unit_rate_current', 'หน่วยกระแสไฟฟ้า'),
    textField('panel_brand', 'ยี่ห้อตู้ไฟฟ้า', '', '20rem'),
    textField('in_iu', 'In/Iu'),
    textField('ue', 'Ue'),
    textField('icu', 'Icu'),
    textField('ics', 'Ics'),
    textField('icw', 'Icw'),
    textField('uimp', 'Uimp'),
    textField('hz', 'ความถี่'),
    textField('cat_type', 'Cat Type'),
    textField('l_setting', 'L Setting'),
    textField('time_of_l', 'Time of L'),
    textField('s_setting', 'S Setting'),
  ],
  // เครื่องกำเนิดไฟฟ้า
  3: [
    textField('engine_brand', 'ยี่ห้อเครื่องยนต์', '', '20rem'),
    textField('engine_model', 'รุ่นเครื่องยนต์'),
    { ...textField('engine_power_hp', 'กำลังเครื่องยนต์ (HP)'), kind: 'number' },
    { ...textField('engine_power_kw', 'กำลังเครื่องยนต์ (kW)'), kind: 'number' },
    {
      ...brandField('alternative_brand', 'ยี่ห้ออัลเทอร์เนเตอร์', 'เลือกยี่ห้อ', true),
      kind: 'brand-name',
    },
    textField('alternative_model', 'รุ่นอัลเทอร์เนเตอร์'),
    { ...textField('base_rating_kva', 'กำลังไฟฟ้าพิกัด (kVA)'), kind: 'number' },
    { ...textField('base_rating_kw', 'กำลังไฟฟ้าพิกัด (kW)'), kind: 'number' },
    { ...textField('fuel_tank_capacity', 'ความจุถังน้ำมัน (ลิตร)'), kind: 'number' },
    { ...textField('battery_units', 'จำนวนแบตเตอรี่'), kind: 'number' },
    textField('battery_brand', 'ยี่ห้อแบตเตอรี่', '', '20rem'),
    textField('battery_model', 'รุ่นแบตเตอรี่'),
    { ...textField('battery_voltage', 'แรงดันแบตเตอรี่ (V)'), kind: 'number' },
    { ...textField('battery_capacity', 'ความจุแบตเตอรี่'), kind: 'number' },
  ],
  // ปั้มส่งน้ำ
  4: commonPumpFields,
  // ปั้มเพิ่มแรงดัน
  5: [
    ...commonPumpFields,
    textField('booster_pressure_tank_capacity', 'ความจุถังแรงดัน'),
    textField('booster_pressure_tank_capacity_unit', 'หน่วยความจุถังแรงดัน'),
  ],
  // ปั้มดับเพลิง
  6: [
    textField('diesel_engine_brand', 'ยี่ห้อเครื่องยนต์ดีเซล', '', '20rem'),
    textField('diesel_engine_model', 'รุ่นเครื่องยนต์ดีเซล'),
    { ...textField('diesel_engine_power', 'กำลังเครื่องยนต์ดีเซล'), kind: 'number' },
    textField('diesel_engine_power_unit', 'หน่วยกำลังเครื่องยนต์'),
    {
      ...brandField('fire_pump_brand', 'ยี่ห้อปั๊มดับเพลิง', 'เลือกยี่ห้อปั๊มดับเพลิง', true),
      kind: 'brand-name',
    },
    textField('fire_pump_model', 'รุ่นปั้มดับเพลิง'),
    textField('fire_pump_flow_rate', 'อัตราการไหล'),
    textField('fire_pump_flow_rate_unit', 'หน่วยอัตราการไหล'),
    { ...textField('fire_battery_units', 'จำนวนแบตเตอรี่'), kind: 'number' },
    textField('fire_battery_brand', 'ยี่ห้อแบตเตอรี่', '', '20rem'),
    textField('fire_battery_model', 'รุ่นแบตเตอรี่'),
    { ...textField('fire_battery_voltage', 'แรงดันแบตเตอรี่ (V)'), kind: 'number' },
    { ...textField('fire_battery_capacity', 'ความจุแบตเตอรี่'), kind: 'number' },
  ],
  // ปั้มเติมอากาศ
  7: [
    ...commonPumpMotorFields,
    {
      ...brandField('blower_brand', 'ยี่ห้อปั๊มเติมอากาศ', 'เลือกยี่ห้อปั๊มเติมอากาศ', true),
      kind: 'brand-name',
    },
    textField('blower_model', 'รุ่นปั้มเติมอากาศ'),
    { ...textField('blower_airflow_capacity', 'ความจุอากาศ'), kind: 'number' },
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
  8: [
    textField('submersible_location_point', 'จุดติดตั้ง', '', '20rem'),
    ...commonPumpMotorIdentityFields,
    { ...textField('submersible_power_rating', 'กำลังมอเตอร์พิกัด'), kind: 'number' },
    textField('submersible_power_rating_unit', 'หน่วยกำลังมอเตอร์'),
    ...commonPumpFlowFields,
  ],
  // กังหันตีน้ำ
  9: [
    textField('paddle_power_type', 'ประเภทกำลัง'),
    { ...textField('paddle_unit_number', 'หมายเลขหน่วย'), kind: 'number' },
    textField('paddle_motor_brand', 'ยี่ห้อมอเตอร์', '', '20rem'),
    textField('paddle_motor_model', 'รุ่นมอเตอร์'),
    textField('paddle_power_rating', 'กำลังมอเตอร์พิกัด'),
    textField('paddle_power_rating_unit', 'หน่วยกำลังมอเตอร์'),
    textField('paddle_energy_source_rpm', 'แหล่งพลังงาน / รอบต่อนาที (RPM)'),
    textField('paddle_voltage', 'แรงดันไฟฟ้า (V)'),
    textField('paddle_phase', 'เฟส'),
  ],
  // สปริงเกอร์
  10: [
    textField('sprinkler_type', 'ประเภทสปริงเกอร์'),
    textField('common_pump_motor_brand', 'ยี่ห้อมอเตอร์', '', '20rem'),
    textField('motor_model', 'รุ่นมอเตอร์'),
    { ...textField('sprinkler_power_rating', 'กำลังมอเตอร์พิกัด'), kind: 'number' },
    textField('sprinkler_power_rating_unit', 'หน่วยกำลังมอเตอร์'),
    ...commonPumpPumpFields,
    ...commonPumpFlowFields,
  ],
  // เครื่องสูบน้ำระบบเครื่องยนต์
  11: [
    ...ratedPumpFields,
    { ...textField('battery_units', 'จำนวนแบตเตอรี่'), kind: 'number' },
    textField('battery_brand', 'ยี่ห้อแบตเตอรี่', '', '20rem'),
    textField('battery_model', 'รุ่นแบตเตอรี่'),
    { ...textField('battery_voltage', 'แรงดันแบตเตอรี่ (V)'), kind: 'number' },
    { ...textField('battery_capacity', 'ความจุแบตเตอรี่'), kind: 'number' },
  ],
  // เครื่องสูบน้ำระบบไฟฟ้า
  12: ratedPumpFields,
  // แจ้งเหตุเพลิงไหม้
  13: fireAlarmFields,
  // ดับเพลิงชะลอ
  14: fireAlarmFields,
  // ปั๊มจ็อกกี้
  15: [
    {
      ...brandField('jockey_pump_brand', 'ยี่ห้อปั๊มจ็อกกี้', 'เลือกยี่ห้อ', true),
      kind: 'brand-name',
    },
    textField('jockey_pump_model', 'รุ่นปั๊มจ็อกกี้'),
    { ...textField('jockey_pump_power', 'กำลังปั๊มจ็อกกี้'), kind: 'number' },
    textField('jockey_pump_power_unit', 'หน่วยกำลังปั๊ม'),
  ],
};

const PUMP_CATEGORY_IDS = new Set([4, 5, 6, 7, 8, 10, 11, 12, 15]);
const PUMP_APPLICATION_BY_CATEGORY: Partial<Record<number, string>> = {
  4: 'ส่งน้ำ',
  5: 'เพิ่มแรงดัน',
  6: 'ดับเพลิง',
  7: 'เติมอากาศ',
  8: 'ปั้มจุ่ม',
  10: 'สปริงเกอร์',
  11: 'สูบน้ำเครื่องยนต์',
  12: 'สูบน้ำไฟฟ้า',
  15: 'ปั๊มจ็อกกี้',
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

function validateGeneratorBatteryUnits(control: AbstractControl): ValidationErrors | null {
  const units = control.get('battery_units')?.value;
  return [3, 11].includes(control.get('category_id')?.value) &&
    units != null &&
    !Number.isSafeInteger(units)
    ? { invalidBatteryUnits: true }
    : null;
}

function validateCommonPumpIntegers(control: AbstractControl): ValidationErrors | null {
  const categoryId = control.get('category_id')?.value;
  if (![4, 5, 7, 8, 10, 11, 12].includes(categoryId)) return null;
  const fields =
    categoryId === 10 || categoryId === 11 || categoryId === 12
      ? ['common_pump_flow_rate_min', 'common_pump_flow_rate_max']
      : categoryId === 7
        ? ['common_pump_unit_number']
        : ['common_pump_unit_number', 'common_pump_flow_rate_min', 'common_pump_flow_rate_max'];
  return fields.some((field) => !Number.isSafeInteger(control.get(field)?.value))
    ? { invalidCommonPumpIntegers: true }
    : null;
}

function validateFirePumpBatteryUnits(control: AbstractControl): ValidationErrors | null {
  const units = control.get('fire_battery_units')?.value;
  return control.get('category_id')?.value === 6 && units != null && !Number.isSafeInteger(units)
    ? { invalidFireBatteryUnits: true }
    : null;
}

function validatePaddleUnitNumber(control: AbstractControl): ValidationErrors | null {
  const units = control.get('paddle_unit_number')?.value;
  return control.get('category_id')?.value === 9 && units != null && !Number.isSafeInteger(units)
    ? { invalidPaddleUnitNumber: true }
    : null;
}

function validateFireAlarmCabinetCount(control: AbstractControl): ValidationErrors | null {
  const count = control.get('fire_alarm_cabinet_count')?.value;
  return [13, 14].includes(control.get('category_id')?.value) &&
    count != null &&
    !Number.isSafeInteger(count)
    ? { invalidFireAlarmCabinetCount: true }
    : null;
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
  public legacyPaddleEnergyWarning = '';
  public legacySprinklerFlowWarning = '';
  public legacyRatedPumpFlow = '';
  public legacyEnginePumpBattery = '';
  public legacyJockeyPumpSpecs = '';
  public activeTab: AssetFormTab = 'info';
  public workOrders: WorkOrder[] = [];
  public pmHistory: ServiceRecord[] = [];
  public omHistory: ServiceRecord[] = [];
  private assetId: number | null = null;
  private selectedCategoryId = 0;
  private specTransformerId: number | null = null;
  private returnPage: number | null = null;
  private categorySubscription?: Subscription;
  private brandSubscription?: Subscription;
  private specGeneratorId: number | null = null;
  private specElectricalPanelId: number | null = null;
  private specFireAlarmId: number | null = null;
  private fireAlarmSystemType: string | null = null;
  private originalFireAlarmCategoryId = 0;
  private specPumpId: number | null = null;
  private commonPumpSpec: SpecPump | null = null;
  private legacyPumpSpec: LegacySpecPump | null = null;
  private originalPumpCategoryId = 0;
  private assetUnitNumber = '';
  private assetModel = '';
  private specPaddleWheelId: number | null = null;
  private paddleWheelSpec: SpecPaddleWheel | null = null;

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

      // ตู้ไฟฟ้า
      main_type: new FormControl(''),
      rate_current: new FormControl<number | null>(null),
      unit_rate_current: new FormControl('A'),
      panel_brand: new FormControl(''),
      in_iu: new FormControl(''),
      ue: new FormControl(''),
      icu: new FormControl(''),
      ics: new FormControl(''),
      icw: new FormControl(''),
      uimp: new FormControl(''),
      hz: new FormControl('50Hz'),
      cat_type: new FormControl(''),
      l_setting: new FormControl(''),
      time_of_l: new FormControl(''),
      s_setting: new FormControl(''),

      // เครื่องกำเนิดไฟฟ้า
      engine_brand: new FormControl(''),
      engine_model: new FormControl(''),
      engine_power_hp: new FormControl<number | null>(null),
      engine_power_kw: new FormControl<number | null>(null),
      alternative_brand: new FormControl(''),
      alternative_model: new FormControl(''),
      base_rating_kva: new FormControl<number | null>(null),
      base_rating_kw: new FormControl<number | null>(null),
      fuel_tank_capacity: new FormControl<number | null>(null),
      battery_units: new FormControl<number | null>(null),
      battery_brand: new FormControl(''),
      battery_model: new FormControl(''),
      battery_voltage: new FormControl<number | null>(null),
      battery_capacity: new FormControl<number | null>(null),

      // ปั้มส่งน้ำ
      unit_number: new FormControl(0),
      common_pump_unit_number: new FormControl<number | null>(0),
      common_pump_motor_brand: new FormControl(''),
      common_pump_power_hp: new FormControl<number | null>(null),
      common_pump_brand: new FormControl(''),
      common_pump_flow_rate_min: new FormControl<number | null>(0),
      common_pump_flow_rate_max: new FormControl<number | null>(0),
      common_pump_flow_rate_unit: new FormControl('l/min'),
      motor_model: new FormControl(''),
      pump_model: new FormControl(''),

      // ปั้มเพิ่มแรงดัน
      booster_pressure_tank_capacity: new FormControl(''),
      booster_pressure_tank_capacity_unit: new FormControl('L'),

      // ปั้มดับเพลิง
      diesel_engine_brand: new FormControl(''),
      diesel_engine_model: new FormControl(''),
      diesel_engine_power: new FormControl<number | null>(null),
      diesel_engine_power_unit: new FormControl('HP'),
      fire_pump_brand: new FormControl(''),
      fire_pump_model: new FormControl(''),
      fire_pump_flow_rate: new FormControl(''),
      fire_pump_flow_rate_unit: new FormControl('m3/hr'),
      fire_battery_units: new FormControl<number | null>(null),
      fire_battery_brand: new FormControl(''),
      fire_battery_model: new FormControl(''),
      fire_battery_voltage: new FormControl<number | null>(null),
      fire_battery_capacity: new FormControl<number | null>(null),

      // ปั้มเติมอากาศ
      blower_brand: new FormControl(''),
      blower_model: new FormControl(''),
      blower_airflow_capacity: new FormControl<number | null>(null),
      blower_airflow_capacity_unit: new FormControl(''),

      // ปั้มจุ่ม
      submersible_location_point: new FormControl(''),
      submersible_power_rating: new FormControl<number | null>(null),
      submersible_power_rating_unit: new FormControl('HP'),

      // กังหันตีน้ำ
      paddle_power_type: new FormControl(''),
      paddle_unit_number: new FormControl<number | null>(null),
      paddle_motor_brand: new FormControl(''),
      paddle_motor_model: new FormControl(''),
      paddle_power_rating: new FormControl(''),
      paddle_power_rating_unit: new FormControl('HP'),
      paddle_energy_source_rpm: new FormControl(''),
      paddle_voltage: new FormControl(''),
      paddle_phase: new FormControl(''),

      // สปริงเกอร์
      sprinkler_type: new FormControl(''),
      sprinkler_power_rating: new FormControl<number | null>(null),
      sprinkler_power_rating_unit: new FormControl('HP'),

      // เครื่องสูบน้ำระบบเครื่องยนต์
      rated_pump_power_rating: new FormControl<number | null>(null),
      rated_pump_power_rating_unit: new FormControl('HP'),

      // เครื่องสูบน้ำระบบไฟฟ้า

      // แจ้งเหตุเพลิงไหม้
      fire_alarm_fcp_brand: new FormControl(''),
      fcp_model: new FormControl(''),
      fire_alarm_cabinet_count: new FormControl<number | null>(null),
      fire_alarm_annunciator_brand: new FormControl(''),
      fire_alarm_battery_specs: new FormControl(''),

      // ดับเพลิงชะลอ

      // ปั๊มจ็อกกี้
      jockey_pump_brand: new FormControl(''),
      jockey_pump_model: new FormControl(''),
      jockey_pump_power: new FormControl<number | null>(null),
      jockey_pump_power_unit: new FormControl(''),
    },
    {
      validators: [
        validateGpsCoordinates,
        validateGeneratorBatteryUnits,
        validateCommonPumpIntegers,
        validateFirePumpBatteryUnits,
        validatePaddleUnitNumber,
        validateFireAlarmCabinetCount,
      ],
    },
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

  public isUnlistedBrand(name: unknown): name is string {
    return (
      typeof name === 'string' && name !== '' && !this.brands.some((brand) => brand.name === name)
    );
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
      model:
        [13, 14, 15].includes(value.category_id ?? 0) && this.isEditing
          ? this.assetModel
          : (value.engine_model ?? ''),
      unit_number:
        [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15].includes(value.category_id ?? 0) &&
        this.isEditing
          ? this.assetUnitNumber
          : String(value.unit_number ?? ''),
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
        brand: value.panel_brand ?? '',
        rate_current: value.rate_current,
        unit_rate_current: value.unit_rate_current ?? '',
        in_iu: value.in_iu ?? '',
        ue: value.ue ?? '',
        icu: value.icu ?? '',
        ics: value.ics ?? '',
        icw: value.icw ?? '',
        uimp: value.uimp ?? '',
        hz: value.hz ?? '',
        cat_type: value.cat_type ?? '',
        l_setting: value.l_setting ?? '',
        time_of_l: value.time_of_l ?? '',
        s_setting: value.s_setting ?? '',
      },
    };
  }

  private buildGeneratorSpec(value: AssetFormValue): Partial<AssetDraft> {
    if (value.category_id !== 3) return {};
    return {
      spec_generator_id: this.specGeneratorId,
      spec_generator: {
        id: this.specGeneratorId ?? 0,
        engine_brand: value.engine_brand ?? '',
        engine_model: value.engine_model ?? '',
        engine_power_hp: value.engine_power_hp,
        engine_power_kw: value.engine_power_kw,
        alternator_brand: value.alternative_brand ?? '',
        alternator_model: value.alternative_model ?? '',
        base_rating_kva: value.base_rating_kva,
        base_rating_kw: value.base_rating_kw,
        fuel_tank_capacity: value.fuel_tank_capacity,
        battery_units: value.battery_units,
        battery_brand: value.battery_brand ?? '',
        battery_model: value.battery_model ?? '',
        battery_voltage: value.battery_voltage,
        battery_capacity: value.battery_capacity,
      },
    };
  }

  private buildPumpSpec(value: AssetFormValue): Partial<AssetDraft> {
    const categoryId = value.category_id ?? 0;
    if (!PUMP_CATEGORY_IDS.has(categoryId)) return {};

    const spec: SpecPump = {
      id: this.specPumpId ?? 0,
      pump_application: '',
      drive_type: '',
      type: null,
      unit_number: 0,
      motor_brand: '',
      motor_model: '',
      power_hp: null,
      pump_brand: '',
      pump_model: '',
      flow_rate_min: 0,
      flow_rate_max: 0,
      flow_rate_unit: '',
      motor_rpm: '',
      pressure_tank_capacity: '',
      pressure_tank_capacity_unit: '',
      jockey_pump_specs: '',
      jockey_pump_brand: '',
      jockey_pump_model: '',
      jockey_pump_power: null,
      jockey_pump_power_unit: '',
      battery_specs: '',
      diesel_engine_brand: '',
      diesel_engine_model: '',
      diesel_engine_power: null,
      diesel_engine_power_unit: '',
      fire_pump_brand: '',
      fire_pump_model: '',
      flow_rate: '',
      battery_units: null,
      battery_brand: '',
      battery_model: '',
      battery_voltage: null,
      battery_capacity: null,
      blower_brand: '',
      blower_model: '',
      air_flow_capacity: null,
      air_flow_capacity_unit: '',
      location_point: '',
      power_rating: null,
      power_rating_unit: '',
      power_unit: '',
      ...this.legacyPumpSpec,
      ...this.commonPumpSpec,
    };
    spec.id = this.specPumpId ?? 0;
    spec.pump_application =
      (this.originalPumpCategoryId === categoryId
        ? (this.commonPumpSpec?.pump_application ?? this.legacyPumpSpec?.pump_application)
        : undefined) ??
      PUMP_APPLICATION_BY_CATEGORY[categoryId] ??
      '';
    const defaultDriveType = categoryId === 11 ? 'Diesel' : categoryId === 12 ? 'Electric' : '';
    spec.drive_type =
      this.originalPumpCategoryId === categoryId
        ? (this.commonPumpSpec?.drive_type ?? this.legacyPumpSpec?.drive_type ?? defaultDriveType)
        : defaultDriveType;

    if (categoryId === 15) {
      Object.assign(spec, {
        jockey_pump_brand: value.jockey_pump_brand ?? '',
        jockey_pump_model: value.jockey_pump_model ?? '',
        jockey_pump_power: value.jockey_pump_power,
        jockey_pump_power_unit: value.jockey_pump_power_unit ?? '',
      } satisfies Partial<SpecPump>);
    } else if (categoryId === 6) {
      Object.assign(spec, {
        diesel_engine_brand: value.diesel_engine_brand ?? '',
        diesel_engine_model: value.diesel_engine_model ?? '',
        diesel_engine_power: value.diesel_engine_power,
        diesel_engine_power_unit: value.diesel_engine_power_unit ?? '',
        fire_pump_brand: value.fire_pump_brand ?? '',
        fire_pump_model: value.fire_pump_model ?? '',
        flow_rate: value.fire_pump_flow_rate ?? '',
        flow_rate_unit: value.fire_pump_flow_rate_unit ?? '',
        battery_units: value.fire_battery_units,
        battery_brand: value.fire_battery_brand ?? '',
        battery_model: value.fire_battery_model ?? '',
        battery_voltage: value.fire_battery_voltage,
        battery_capacity: value.fire_battery_capacity,
      } satisfies Partial<SpecPump>);
    } else {
      Object.assign(spec, {
        ...([10, 11, 12].includes(categoryId)
          ? {}
          : { unit_number: value.common_pump_unit_number ?? 0 }),
        motor_brand: value.common_pump_motor_brand ?? '',
        motor_model: value.motor_model ?? '',
        ...(categoryId === 10
          ? {
              type: value.sprinkler_type ?? '',
              power_rating: value.sprinkler_power_rating,
              power_rating_unit: value.sprinkler_power_rating_unit ?? '',
            }
          : categoryId === 11 || categoryId === 12
            ? {
                power_rating: value.rated_pump_power_rating,
                power_rating_unit: value.rated_pump_power_rating_unit ?? '',
                power_unit: value.rated_pump_power_rating_unit ?? '',
                ...(categoryId === 11
                  ? {
                      battery_units: value.battery_units,
                      battery_brand: value.battery_brand ?? '',
                      battery_model: value.battery_model ?? '',
                      battery_voltage: value.battery_voltage,
                      battery_capacity: value.battery_capacity,
                    }
                  : {}),
              }
            : categoryId === 8
              ? {
                  location_point: value.submersible_location_point ?? '',
                  power_rating: value.submersible_power_rating,
                  power_rating_unit: value.submersible_power_rating_unit ?? '',
                }
              : { power_hp: value.common_pump_power_hp }),
        ...(categoryId === 7
          ? {
              blower_brand: value.blower_brand ?? '',
              blower_model: value.blower_model ?? '',
              air_flow_capacity: value.blower_airflow_capacity,
              air_flow_capacity_unit: value.blower_airflow_capacity_unit ?? '',
            }
          : categoryId === 8
            ? {
                flow_rate_min: value.common_pump_flow_rate_min ?? 0,
                flow_rate_max: value.common_pump_flow_rate_max ?? 0,
                flow_rate_unit: value.common_pump_flow_rate_unit ?? '',
              }
            : {
                pump_brand: value.common_pump_brand ?? '',
                pump_model: value.pump_model ?? '',
                flow_rate_min: value.common_pump_flow_rate_min ?? 0,
                flow_rate_max: value.common_pump_flow_rate_max ?? 0,
                flow_rate_unit: value.common_pump_flow_rate_unit ?? '',
              }),
        ...(categoryId === 5
          ? {
              pressure_tank_capacity: value.booster_pressure_tank_capacity ?? '',
              pressure_tank_capacity_unit: value.booster_pressure_tank_capacity_unit ?? '',
            }
          : {}),
      } satisfies Partial<SpecPump>);
    }

    return {
      spec_pump_id: this.specPumpId,
      spec_pump: spec,
    };
  }

  private buildPaddleWheelSpec(value: AssetFormValue): Partial<AssetDraft> {
    if (value.category_id !== 9) return {};
    return {
      spec_paddle_wheel_id: this.specPaddleWheelId,
      spec_paddle_wheel: {
        id: this.specPaddleWheelId ?? 0,
        power_type: value.paddle_power_type ?? '',
        unit_number: value.paddle_unit_number,
        motor_brand: value.paddle_motor_brand ?? '',
        motor_model: value.paddle_motor_model ?? '',
        power_rating: value.paddle_power_rating ?? '',
        power_rating_unit: value.paddle_power_rating_unit ?? '',
        energy_source_rpm: value.paddle_energy_source_rpm ?? '',
        voltage: value.paddle_voltage ?? '',
        phase: value.paddle_phase ?? '',
        model: this.paddleWheelSpec?.model ?? '',
        power_unit: this.paddleWheelSpec?.power_unit ?? '',
        flow_rate: this.paddleWheelSpec?.flow_rate ?? '',
        rpm_energy_source: this.paddleWheelSpec?.rpm_energy_source ?? '',
      },
    };
  }

  private buildFireAlarmSpec(value: AssetFormValue): Partial<AssetDraft> {
    if (![13, 14].includes(value.category_id ?? 0)) return {};
    const defaultSystemType = value.category_id === 13 ? 'แจ้งเหตุเพลิงไหม้' : 'ดับเพลิงชะลอ';
    return {
      spec_fire_alarm_id: this.specFireAlarmId,
      spec_fire_alarm: {
        id: this.specFireAlarmId ?? 0,
        system_type:
          (value.category_id === this.originalFireAlarmCategoryId
            ? this.fireAlarmSystemType
            : null) ?? defaultSystemType,
        fcp_brand: value.fire_alarm_fcp_brand ?? '',
        fcp_model: value.fcp_model ?? '',
        cabinet_count: value.fire_alarm_cabinet_count,
        annunciator_brand: value.fire_alarm_annunciator_brand ?? '',
        battery_specs: value.fire_alarm_battery_specs ?? '',
      },
    };
  }

  private populateForm(asset: Asset): void {
    const categoryId = asset.category_id ?? 0;
    const pump = asset.spec_pump;
    const legacyPump = pump && !('unit_number' in pump) ? pump : null;
    this.originalPumpCategoryId = categoryId;
    this.commonPumpSpec =
      PUMP_CATEGORY_IDS.has(categoryId) && pump && 'unit_number' in pump ? pump : null;
    this.legacyPumpSpec = [10, 11, 12, 15].includes(categoryId) ? legacyPump : null;
    this.assetUnitNumber = asset.unit_number ?? '';
    this.assetModel = asset.model ?? '';
    this.originalFireAlarmCategoryId = categoryId;
    this.fireAlarmSystemType = [13, 14].includes(categoryId)
      ? (asset.spec_fire_alarm?.system_type ?? null)
      : null;
    this.paddleWheelSpec = categoryId === 9 ? asset.spec_paddle_wheel : null;
    const sprinklerLegacy = categoryId === 10 && pump && (!('type' in pump) || pump.type == null);
    const sprinklerFlow = categoryId === 10 ? (pump?.flow_rate ?? '') : '';
    const legacyRangeMatch = sprinklerFlow.match(/^\s*([+-]?\d+)\s*-\s*([+-]?\d+)\s*$/);
    const legacyMin = legacyRangeMatch ? Number(legacyRangeMatch[1]) : null;
    const legacyMax = legacyRangeMatch ? Number(legacyRangeMatch[2]) : null;
    const validLegacyRange =
      legacyMin !== null &&
      legacyMax !== null &&
      Number.isSafeInteger(legacyMin) &&
      Number.isSafeInteger(legacyMax);
    this.legacySprinklerFlowWarning = sprinklerFlow && !validLegacyRange ? sprinklerFlow : '';
    this.legacyRatedPumpFlow = [11, 12].includes(categoryId) ? (pump?.flow_rate ?? '') : '';
    this.legacyEnginePumpBattery = categoryId === 11 ? (pump?.battery_specs ?? '') : '';
    this.legacyJockeyPumpSpecs = categoryId === 15 ? (pump?.jockey_pump_specs ?? '') : '';
    const useLegacyRange =
      sprinklerLegacy &&
      !(this.commonPumpSpec?.flow_rate_min || this.commonPumpSpec?.flow_rate_max) &&
      validLegacyRange;
    const legacyEnergy = this.paddleWheelSpec?.rpm_energy_source ?? '';
    const paddleWheelEnergy = this.parsePaddleWheelEnergySource(legacyEnergy);
    this.legacyPaddleEnergyWarning = legacyEnergy && !paddleWheelEnergy ? legacyEnergy : '';
    const legacyUnit = /^\s*[+-]?\d+\s*$/.test(this.assetUnitNumber)
      ? Number(this.assetUnitNumber)
      : null;
    const hasNewPaddleFields =
      this.paddleWheelSpec?.motor_model != null ||
      this.paddleWheelSpec?.power_rating_unit != null ||
      this.paddleWheelSpec?.energy_source_rpm != null ||
      this.paddleWheelSpec?.voltage != null ||
      this.paddleWheelSpec?.phase != null;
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
      paddle_power_type: this.paddleWheelSpec?.power_type ?? '',
      paddle_unit_number:
        this.paddleWheelSpec?.unit_number ??
        (!hasNewPaddleFields && legacyUnit !== null && Number.isSafeInteger(legacyUnit)
          ? legacyUnit
          : null),
      paddle_motor_brand: this.paddleWheelSpec?.motor_brand ?? '',
      paddle_motor_model: this.paddleWheelSpec?.motor_model ?? this.paddleWheelSpec?.model ?? '',
      paddle_power_rating: this.paddleWheelSpec?.power_rating ?? '',
      paddle_power_rating_unit:
        this.paddleWheelSpec?.power_rating_unit ?? this.paddleWheelSpec?.power_unit ?? 'HP',
      paddle_energy_source_rpm:
        this.paddleWheelSpec?.energy_source_rpm ?? paddleWheelEnergy?.rpm ?? '',
      paddle_voltage: this.paddleWheelSpec?.voltage ?? paddleWheelEnergy?.voltage ?? '',
      paddle_phase: this.paddleWheelSpec?.phase ?? paddleWheelEnergy?.phase ?? '',
      common_pump_unit_number: this.commonPumpSpec?.unit_number ?? 0,
      jockey_pump_brand: categoryId === 15 ? (this.commonPumpSpec?.jockey_pump_brand ?? '') : '',
      jockey_pump_model: categoryId === 15 ? (this.commonPumpSpec?.jockey_pump_model ?? '') : '',
      jockey_pump_power:
        categoryId === 15 ? (this.commonPumpSpec?.jockey_pump_power ?? null) : null,
      jockey_pump_power_unit:
        categoryId === 15 ? (this.commonPumpSpec?.jockey_pump_power_unit ?? '') : '',
      common_pump_motor_brand:
        this.commonPumpSpec?.motor_brand ?? this.legacyPumpSpec?.motor_brand ?? '',
      common_pump_power_hp: this.commonPumpSpec?.power_hp ?? null,
      common_pump_brand: this.commonPumpSpec?.pump_brand ?? this.legacyPumpSpec?.pump_brand ?? '',
      common_pump_flow_rate_min: useLegacyRange
        ? legacyMin
        : (this.commonPumpSpec?.flow_rate_min ?? 0),
      common_pump_flow_rate_max: useLegacyRange
        ? legacyMax
        : (this.commonPumpSpec?.flow_rate_max ?? 0),
      common_pump_flow_rate_unit:
        this.commonPumpSpec?.flow_rate_unit ?? this.legacyPumpSpec?.flow_rate_unit ?? 'l/min',
      sprinkler_type: categoryId === 10 && pump && 'type' in pump ? (pump.type ?? '') : '',
      sprinkler_power_rating: categoryId === 10 ? (pump?.power_rating ?? null) : null,
      sprinkler_power_rating_unit:
        categoryId === 10 && pump
          ? sprinklerLegacy
            ? this.commonPumpSpec?.power_rating_unit || pump.power_unit || 'HP'
            : (this.commonPumpSpec?.power_rating_unit ?? 'HP')
          : 'HP',
      rated_pump_power_rating: [11, 12].includes(categoryId) ? (pump?.power_rating ?? null) : null,
      rated_pump_power_rating_unit:
        [11, 12].includes(categoryId) && pump
          ? this.commonPumpSpec?.power_rating_unit || pump.power_unit || ''
          : 'HP',
      submersible_location_point:
        categoryId === 8 ? (this.commonPumpSpec?.location_point ?? '') : '',
      submersible_power_rating:
        categoryId === 8 ? (this.commonPumpSpec?.power_rating ?? null) : null,
      submersible_power_rating_unit:
        categoryId === 8 ? (this.commonPumpSpec?.power_rating_unit ?? 'HP') : 'HP',
      booster_pressure_tank_capacity: this.commonPumpSpec?.pressure_tank_capacity ?? '',
      booster_pressure_tank_capacity_unit: this.commonPumpSpec?.pressure_tank_capacity_unit ?? 'L',
      diesel_engine_brand: categoryId === 6 ? (this.commonPumpSpec?.diesel_engine_brand ?? '') : '',
      diesel_engine_model: categoryId === 6 ? (this.commonPumpSpec?.diesel_engine_model ?? '') : '',
      diesel_engine_power:
        categoryId === 6 ? (this.commonPumpSpec?.diesel_engine_power ?? null) : null,
      diesel_engine_power_unit:
        categoryId === 6 ? (this.commonPumpSpec?.diesel_engine_power_unit ?? 'HP') : 'HP',
      fire_pump_brand: categoryId === 6 ? (this.commonPumpSpec?.fire_pump_brand ?? '') : '',
      fire_pump_model: categoryId === 6 ? (this.commonPumpSpec?.fire_pump_model ?? '') : '',
      fire_pump_flow_rate: categoryId === 6 ? (this.commonPumpSpec?.flow_rate ?? '') : '',
      fire_pump_flow_rate_unit:
        categoryId === 6 ? (this.commonPumpSpec?.flow_rate_unit ?? 'm3/hr') : 'm3/hr',
      fire_battery_units: categoryId === 6 ? (this.commonPumpSpec?.battery_units ?? null) : null,
      fire_battery_brand: categoryId === 6 ? (this.commonPumpSpec?.battery_brand ?? '') : '',
      fire_battery_model: categoryId === 6 ? (this.commonPumpSpec?.battery_model ?? '') : '',
      fire_battery_voltage:
        categoryId === 6 ? (this.commonPumpSpec?.battery_voltage ?? null) : null,
      fire_battery_capacity:
        categoryId === 6 ? (this.commonPumpSpec?.battery_capacity ?? null) : null,
      blower_brand: categoryId === 7 ? (this.commonPumpSpec?.blower_brand ?? '') : '',
      blower_model: categoryId === 7 ? (this.commonPumpSpec?.blower_model ?? '') : '',
      blower_airflow_capacity:
        categoryId === 7 ? (this.commonPumpSpec?.air_flow_capacity ?? null) : null,
      blower_airflow_capacity_unit:
        categoryId === 7 ? (this.commonPumpSpec?.air_flow_capacity_unit ?? '') : '',
      tr_type: asset.spec_transformer?.transformer_type ?? '',
      rate_capacity: asset.spec_transformer?.rated_capacity_kva ?? '',
      protection_equipment: asset.spec_transformer?.hv_protection_equipment ?? '',
      main_type: asset.spec_electrical_panel?.main_type ?? '',
      rate_current: asset.spec_electrical_panel?.rate_current ?? null,
      unit_rate_current: asset.spec_electrical_panel?.unit_rate_current ?? 'A',
      panel_brand: asset.spec_electrical_panel?.brand ?? '',
      in_iu: asset.spec_electrical_panel?.in_iu ?? '',
      ue: asset.spec_electrical_panel?.ue ?? '',
      icu: asset.spec_electrical_panel?.icu ?? '',
      ics: asset.spec_electrical_panel?.ics ?? '',
      icw: asset.spec_electrical_panel?.icw ?? '',
      uimp: asset.spec_electrical_panel?.uimp ?? '',
      hz: asset.spec_electrical_panel?.hz ?? '50Hz',
      cat_type: asset.spec_electrical_panel?.cat_type ?? '',
      l_setting: asset.spec_electrical_panel?.l_setting ?? '',
      time_of_l: asset.spec_electrical_panel?.time_of_l ?? '',
      s_setting: asset.spec_electrical_panel?.s_setting ?? '',
      engine_brand: asset.spec_generator?.engine_brand ?? '',
      engine_model: asset.spec_generator?.engine_model ?? '',
      engine_power_hp: asset.spec_generator?.engine_power_hp ?? null,
      engine_power_kw: asset.spec_generator?.engine_power_kw ?? null,
      alternative_brand: asset.spec_generator?.alternator_brand ?? '',
      alternative_model: asset.spec_generator?.alternator_model ?? '',
      base_rating_kva: asset.spec_generator?.base_rating_kva ?? null,
      base_rating_kw: asset.spec_generator?.base_rating_kw ?? null,
      fuel_tank_capacity: asset.spec_generator?.fuel_tank_capacity ?? null,
      battery_units:
        categoryId === 11
          ? (this.commonPumpSpec?.battery_units ?? null)
          : (asset.spec_generator?.battery_units ?? null),
      battery_brand:
        categoryId === 11
          ? (this.commonPumpSpec?.battery_brand ?? '')
          : (asset.spec_generator?.battery_brand ?? ''),
      battery_model:
        categoryId === 11
          ? (this.commonPumpSpec?.battery_model ?? '')
          : (asset.spec_generator?.battery_model ?? ''),
      battery_voltage:
        categoryId === 11
          ? (this.commonPumpSpec?.battery_voltage ?? null)
          : (asset.spec_generator?.battery_voltage ?? null),
      battery_capacity:
        categoryId === 11
          ? (this.commonPumpSpec?.battery_capacity ?? null)
          : (asset.spec_generator?.battery_capacity ?? null),
      motor_model: asset.spec_pump?.motor_model ?? '',
      pump_model: asset.spec_pump?.pump_model ?? '',
      fire_alarm_fcp_brand: asset.spec_fire_alarm?.fcp_brand ?? '',
      fcp_model: asset.spec_fire_alarm?.fcp_model ?? '',
      fire_alarm_cabinet_count: asset.spec_fire_alarm?.cabinet_count ?? null,
      fire_alarm_annunciator_brand: asset.spec_fire_alarm?.annunciator_brand ?? '',
      fire_alarm_battery_specs: asset.spec_fire_alarm?.battery_specs ?? '',
    });

    this.assetForm.controls.category_id.setValue(categoryId, { emitEvent: false });
    this.loadBrands(asset.category_id ?? 0, asset.brand_id ?? 0);
    this.loadHistory(asset.id);
  }

  private parsePaddleWheelEnergySource(source: string): {
    rpm: string;
    voltage: string;
    phase: string;
  } | null {
    const match = source.match(/^\s*(.*?)\s*RPM;\s*(.*?)\s*V;\s*Phase\s*(.*?)\s*$/);
    if (!match) return null;
    return { rpm: match[1], voltage: match[2], phase: match[3] };
  }

  private loadHistory(assetId: number): void {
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
