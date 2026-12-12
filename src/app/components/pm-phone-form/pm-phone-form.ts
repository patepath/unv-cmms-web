import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ViewChild,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Asset, equipmentGpsFromState, GpsCoordinates, ServiceRecord } from '../../interface';
import { AssetService } from '../../services/asset.service';
import { AuthService } from '../../services/auth.service';
import { ServiceRecordService } from '../../services/service-record.service';
import { WorkCompletion } from '../work-completion/work-completion';
import {
  latestSameDayStartTime,
  oneHourLater,
  sameDayStartTimeValidator,
  sameDayTimeRangeValidator,
} from '../preventive-maintenance/pm-time-range';

@Component({
  selector: 'app-pm-phone-form',
  imports: [ReactiveFormsModule, WorkCompletion],
  templateUrl: './pm-phone-form.html',
  styleUrl: './pm-phone-form.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PmPhoneForm {
  private readonly route = inject(ActivatedRoute);
  protected readonly router = inject(Router);
  protected readonly auth = inject(AuthService);
  private readonly formBuilder = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly assetService = inject(AssetService);
  private readonly serviceRecordService = inject(ServiceRecordService);
  @ViewChild(WorkCompletion) private workCompletion?: WorkCompletion;

  protected readonly asset = signal<Asset | null>(null);
  protected readonly selectedDate = signal(this.localDate(new Date()));
  protected readonly records = signal<ServiceRecord[]>([]);
  protected readonly selectedRecord = signal<ServiceRecord | null>(null);
  protected readonly view = signal<'list' | 'create' | 'record'>('list');
  protected recordsForSelectedDate(): ServiceRecord[] {
    return this.records().filter(
      (record) => this.localDate(new Date(record.serviceDate)) === this.selectedDate(),
    );
  }
  protected readonly isLoading = signal(true);
  protected readonly isSaving = signal(false);
  protected readonly isWorking = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');
  protected readonly equipmentGps: GpsCoordinates | null;

  protected readonly form = this.formBuilder.nonNullable.group(
    {
      date: [this.localDate(new Date()), Validators.required],
      startTime: ['08:00', [Validators.required, sameDayStartTimeValidator]],
      endTime: ['09:00', Validators.required],
      details: ['', [Validators.required, Validators.maxLength(1000)]],
    },
    { validators: [sameDayTimeRangeValidator] },
  );
  protected readonly latestStartTime = latestSameDayStartTime;

  constructor() {
    this.form.controls.startTime.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((startTime) => {
        const endTime = oneHourLater(startTime);
        if (endTime) this.form.controls.endTime.setValue(endTime);
      });
    const equipmentCode =
      this.route.snapshot.queryParamMap.get('equipmentCode')?.trim() ??
      this.route.snapshot.paramMap.get('equipmentCode')?.trim() ??
      '';
    this.equipmentGps = equipmentGpsFromState(
      this.router.getCurrentNavigation()?.extras.state ?? history.state,
      equipmentCode,
    );
    if (!equipmentCode) {
      this.isLoading.set(false);
      this.errorMessage.set('ไม่พบรหัสเครื่องจักร');
      return;
    }
    this.loadAsset(equipmentCode);
  }

  protected save(): void {
    const asset = this.asset();
    if (!asset || this.form.invalid || this.isSaving()) {
      this.form.markAllAsTouched();
      return;
    }

    const value = this.form.getRawValue();
    if (value.endTime <= value.startTime) {
      this.errorMessage.set('เวลาสิ้นสุดต้องมากกว่าเวลาเริ่มต้น');
      return;
    }

    this.isSaving.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');
    this.serviceRecordService
      .create({
        assetId: asset.id,
        recordType: 'PM',
        serviceDate: this.toISOString(value.date, value.startTime),
        endDate: this.toISOString(value.date, value.endTime),
        details: value.details.trim(),
      })
      .subscribe({
        next: (record) => {
          this.isSaving.set(false);
          this.records.update((records) => [...records, record]);
          this.selectedRecord.set(record);
          this.view.set('record');
          this.form.patchValue({ details: '' });
        },
        error: (error: HttpErrorResponse) => {
          this.isSaving.set(false);
          this.errorMessage.set(error.error?.error ?? 'ไม่สามารถบันทึกงาน PM ได้');
        },
      });
  }

  protected cancel(): void {
    const equipmentCode = this.asset()?.equipment_code;
    void this.router.navigate(equipmentCode ? ['/equipment', equipmentCode] : ['/equipment']);
  }

  protected changeDate(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (this.isSaving() || this.isWorking() || input.value === this.selectedDate()) {
      input.value = this.selectedDate();
      return;
    }
    if (
      (this.workCompletion?.hasUnsavedChanges() ||
        (this.view() === 'create' && this.form.dirty)) &&
      !confirm('ข้อมูลการปฏิบัติงานหรือไฟล์ที่ยังไม่ได้บันทึกจะหายไป ต้องการดำเนินการต่อหรือไม่?')
    ) {
      input.value = this.selectedDate();
      return;
    }
    this.selectedDate.set(input.value);
    if (this.view() === 'create') {
      this.form.reset({
        date: input.value,
        startTime: '08:00',
        endTime: '09:00',
        details: '',
      });
    }
    this.showList();
    if (!input.value) this.errorMessage.set('กรุณาเลือกวันที่ทำงาน');
  }

  protected showList(): void {
    this.errorMessage.set('');
    this.successMessage.set('');
    this.selectedRecord.set(null);
    this.view.set('list');
  }

  protected login(): void {
    if (this.workCompletion?.hasUnsavedChanges() &&
        !confirm('ข้อมูลการปฏิบัติงานหรือไฟล์ที่ยังไม่ได้บันทึกจะหายไป ต้องการเข้าสู่ระบบหรือไม่?')) {
      return;
    }
    void this.router.navigate(['/login'], {
      queryParams: { returnUrl: this.router.url },
      state: { equipmentCode: this.asset()?.equipment_code, equipmentGps: this.equipmentGps },
    });
  }

  protected createNew(): void {
    this.errorMessage.set('');
    this.successMessage.set('');
    this.form.patchValue({ date: this.selectedDate() });
    this.view.set('create');
  }

  protected selectRecord(record: ServiceRecord): void {
    this.selectedRecord.set(record);
    this.view.set('record');
  }

  protected onRecordUpdated(record: ServiceRecord): void {
    this.records.update((records) =>
      records.map((current) => (current.id === record.id ? record : current)),
    );
    this.selectedRecord.set(record);
  }

  protected timeLabel(record: ServiceRecord): string {
    const format = (value: string) =>
      new Date(value).toLocaleTimeString('th-TH', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });
    return record.endDate
      ? `${format(record.serviceDate)} - ${format(record.endDate)}`
      : format(record.serviceDate);
  }

  protected dateLabel(record: ServiceRecord): string {
    return new Date(record.serviceDate).toLocaleDateString('th-TH', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  }

  protected buildingLabel(asset: Asset): string {
    return (
      asset.buildings.map((building) => `${building.code} - ${building.name}`).join(', ') || '-'
    );
  }

  private loadAsset(equipmentCode: string): void {
    this.assetService.getByEquipmentCode(equipmentCode).subscribe({
      next: (asset) => {
        this.asset.set(asset);
        this.serviceRecordService.getByAssetIdAndType(asset.id, 'PM').subscribe({
          next: (records) => {
            this.records.set(records);
            this.isLoading.set(false);
          },
          error: (error: HttpErrorResponse) => {
            this.errorMessage.set(error.error?.error ?? 'ไม่สามารถโหลดงาน PM ได้');
            this.asset.set(null);
            this.isLoading.set(false);
          },
        });
      },
      error: (error: HttpErrorResponse) => {
        this.errorMessage.set(
          error.status === 404
            ? `ไม่พบเครื่องจักร ${equipmentCode}`
            : (error.error?.error ?? 'ไม่สามารถโหลดข้อมูลเครื่องจักรได้'),
        );
        this.isLoading.set(false);
      },
    });
  }

  private localDate(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
      date.getDate(),
    ).padStart(2, '0')}`;
  }

  private toISOString(date: string, time: string): string {
    return new Date(`${date}T${time}:00`).toISOString();
  }
}
