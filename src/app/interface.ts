export interface DataTable {
  headerRow: string[];
  footerRow: string[];
  dataRows: string[][];
}

export type ServiceRecord = {
  id: number;
  assetId: number;
  recordType: 'PM' | 'OM';
  serviceDate: string;
  endDate?: string | null;
  details: string;
  workLog: string;
  omChecklist?: OMChecklist | null;
  latitude?: number | null;
  longitude?: number | null;
  distanceMeters?: number | null;
  isCompleted: boolean;
  createdAt: string;
  completedAt?: string | null;
  updatedAt: string;
};

export type OMChecklistItem = {
  id: string;
  group: string;
  title: string;
  criteria: string;
  status: '' | 'normal' | 'abnormal' | 'not_applicable';
  measuredValue: string;
  remarks: string;
};

export type OMChecklist = {
  formCode: string;
  formName: string;
  items: OMChecklistItem[];
};

export type GpsCoordinates = { latitude: number; longitude: number };

export function equipmentGpsFromState(
  state: unknown,
  equipmentCode: string,
): GpsCoordinates | null {
  if (
    !state ||
    typeof state !== 'object' ||
    !('equipmentCode' in state) ||
    state.equipmentCode !== equipmentCode ||
    !('equipmentGps' in state)
  )
    return null;
  const gps = state.equipmentGps;
  if (
    !gps ||
    typeof gps !== 'object' ||
    !('latitude' in gps) ||
    !('longitude' in gps) ||
    typeof gps.latitude !== 'number' ||
    typeof gps.longitude !== 'number' ||
    !Number.isFinite(gps.latitude) ||
    !Number.isFinite(gps.longitude) ||
    gps.latitude < -90 ||
    gps.latitude > 90 ||
    gps.longitude < -180 ||
    gps.longitude > 180
  ) {
    return null;
  }
  return { latitude: gps.latitude, longitude: gps.longitude };
}

export type Category = {
  id: number;
  name: string;
  group: string;
};

export type Building = {
  id: number;
  code: string;
  name: string;
  created_at: string;
};

export type Brand = {
  id: number;
  category_id: number | null;
  category: Category;
  name: string;
};

export type Location = {
  id: string;
  name: string;
};

export type Condition = {
  id: string;
  name: string;
};

export type SpecTransformer = {
  id: number;
  transformer_type: string;
  rated_capacity_kva: string;
  unit_of_capacity: string;
  hv_protection_equipment: string;
};

export type SpecGenerator = {
  id: number;
  engine_brand: string;
  engine_model: string;
  engine_power_hp: number | null;
  engine_power_kw: number | null;
  alternator_brand: string;
  alternator_model: string;
  base_rating_kva: number | null;
  base_rating_kw: number | null;
  fuel_tank_capacity: number | null;
  battery_units: number | null;
  battery_brand: string;
  battery_model: string;
  battery_voltage: number | null;
  battery_capacity: number | null;
};

export type SpecElectricalPanel = {
  id: number;
  main_type: string;
  brand: string;
  rate_current: number | null;
  unit_rate_current: string;
  in_iu: string;
  ue: string;
  icu: string;
  ics: string;
  icw: string;
  uimp: string;
  hz: string;
  cat_type: string;
  l_setting: string;
  time_of_l: string;
  s_setting: string;
};

export type SpecFireAlarm = {
  id: number;
  system_type: string;
  fcp_brand: string;
  fcp_model: string;
  cabinet_count: number | null;
  annunciator_brand: string;
  battery_specs: string;
};

export type SpecPump = {
  id: number;
  pump_application: string;
  drive_type: string;
  type?: string | null;
  unit_number: number;
  motor_brand: string;
  motor_model: string;
  power_hp: number | null;
  motor_rpm: string;
  pump_brand: string;
  pump_model: string;
  flow_rate_min: number;
  flow_rate_max: number;
  flow_rate_unit: string;
  pressure_tank_capacity: string;
  pressure_tank_capacity_unit: string;
  jockey_pump_specs: string;
  jockey_pump_brand: string;
  jockey_pump_model: string;
  jockey_pump_power: number | null;
  jockey_pump_power_unit: string;
  battery_specs: string;
  diesel_engine_brand: string;
  diesel_engine_model: string;
  diesel_engine_power: number | null;
  diesel_engine_power_unit: string;
  fire_pump_brand: string;
  fire_pump_model: string;
  flow_rate: string;
  battery_units: number | null;
  battery_brand: string;
  battery_model: string;
  battery_voltage: number | null;
  battery_capacity: number | null;
  blower_brand: string;
  blower_model: string;
  air_flow_capacity: number | null;
  air_flow_capacity_unit: string;
  location_point: string;
  power_rating: number | null;
  power_rating_unit: string;
  power_unit?: string;
};

export type LegacySpecPump = {
  id: number;
  pump_application: string;
  drive_type: string;
  motor_brand: string;
  motor_model: string;
  power_rating: number | null;
  power_unit: string;
  motor_rpm: string;
  pump_brand: string;
  pump_model: string;
  flow_rate: string;
  flow_rate_unit: string;
  pressure_tank_capacity: string;
  jockey_pump_specs: string;
  battery_specs: string;
};

export type SpecPaddleWheel = {
  id: number;
  power_type: string;
  motor_brand: string;
  model: string;
  power_rating: string;
  power_unit: string;
  flow_rate: string;
  rpm_energy_source: string;
  unit_number?: number | null;
  motor_model?: string | null;
  power_rating_unit?: string | null;
  energy_source_rpm?: string | null;
  voltage?: string | null;
  phase?: string | null;
};

export type Asset = {
  id: number;
  equipment_code: string;
  category_id: number | null;
  category: Category;
  location: string;
  latitude?: number | null;
  longitude?: number | null;
  floor: string;
  asset_no: string;
  asset_tag: string;
  buildings: Building[];
  brand_id: number | null;
  brand: Brand;
  model: string;
  unit_number: string;
  spec_transformer_id: number | null;
  spec_transformer: SpecTransformer | null;
  spec_generator_id: number | null;
  spec_generator: SpecGenerator | null;
  spec_electrical_panel_id: number | null;
  spec_electrical_panel: SpecElectricalPanel | null;
  spec_fire_alarm_id: number | null;
  spec_fire_alarm: SpecFireAlarm | null;
  spec_pump_id: number | null;
  spec_pump: SpecPump | LegacySpecPump | null;
  spec_paddle_wheel_id: number | null;
  spec_paddle_wheel: SpecPaddleWheel | null;
  status: string;
  created_at: string;
  updated_at: string;
};

export type AssetDraft = Partial<Omit<Asset, 'id'>> & {
  id?: number;
  building_ids?: number[];
};
