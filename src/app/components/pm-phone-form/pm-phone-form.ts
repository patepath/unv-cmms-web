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
import { Subscription, map } from 'rxjs';
import { Asset, equipmentGpsFromState, GpsCoordinates, PMChecklist, ServiceRecord } from '../../interface';
import { AssetService } from '../../services/asset.service';
import { AuthService } from '../../services/auth.service';
import { ServiceRecordService } from '../../services/service-record.service';
import { WorkCompletion } from '../work-completion/work-completion';
import { WorkGps } from '../work-gps/work-gps';
import { PmChecklistComponent } from './pm-checklist';

@Component({
  selector: 'app-pm-phone-form',
  imports: [ReactiveFormsModule, WorkCompletion, WorkGps, PmChecklistComponent],
  templateUrl: './pm-phone-form.html',
  styleUrl: './pm-phone-form.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PmPhoneForm {
  private readonly route = inject(ActivatedRoute);
  protected readonly router = inject(Router);
  protected readonly auth = inject(AuthService);
  private readonly formBuilder = inject(FormBuilder);
  private readonly assetService = inject(AssetService);
  private readonly serviceRecordService = inject(ServiceRecordService);
  private readonly destroyRef = inject(DestroyRef);
  private pmJobRequest?: Subscription;
  @ViewChild(WorkCompletion) private workCompletion?: WorkCompletion;
  @ViewChild(PmChecklistComponent) private pmChecklist?: PmChecklistComponent;

  protected readonly asset = signal<Asset | null>(null);
  protected readonly selectedDate = signal(this.initialDate());
  protected readonly pmJobs = signal<ServiceRecord[]>([]);
  protected readonly selectedPMJob = signal<ServiceRecord | null>(null);
  protected readonly checklistChanges = signal<{ pmChecklist: PMChecklist } | null>(null);
  protected readonly isLoading = signal(true);
  protected readonly isSaving = signal(false);
  protected readonly isWorking = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');
  protected readonly noPMJob = signal(false);
  protected readonly pmJobCheckCompleted = signal(false);
  protected readonly equipmentGps: GpsCoordinates | null;

  protected readonly form = this.formBuilder.nonNullable.group({
    date: [this.localDate(new Date()), Validators.required],
    time: ['09:00', Validators.required],
    repeatInterval: ['none'],
    repeatEndDate: [''],
    details: ['', [Validators.required, Validators.maxLength(1000)]],
  });

  constructor() {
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
    this.loadAssetAndCheckPMJob(equipmentCode);
  }

  protected save(): void {
    const asset = this.asset();
    if (!asset || this.form.invalid || this.isSaving()) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    if (
      value.repeatInterval !== 'none' &&
      (!value.repeatEndDate || value.repeatEndDate < value.date)
    ) {
      this.errorMessage.set('กรุณาระบุวันที่สิ้นสุดที่ไม่ก่อนวันที่เริ่มงาน');
      return;
    }
    const draft = {
      assetId: asset.id,
      recordType: 'PM' as const,
      serviceDate: this.toISOString(value.date, value.time),
      details: value.details.trim(),
    };
    const request =
      value.repeatInterval === 'none'
        ? this.serviceRecordService.create(draft).pipe(map((record) => [record]))
        : this.serviceRecordService.createRepeated({
            ...draft,
            repeatInterval: value.repeatInterval,
            repeatEndDate: this.toISOString(value.repeatEndDate, '23:59'),
          });
    this.isSaving.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');
    request.subscribe({
      next: (result) => {
        const count = result.length;
        this.isSaving.set(false);
        this.successMessage.set(
          count > 1
            ? `บันทึกงาน PM จำนวน ${count} ครั้งเรียบร้อยแล้ว`
            : 'บันทึกงาน PM เรียบร้อยแล้ว',
        );
        this.form.patchValue({ details: '', repeatInterval: 'none', repeatEndDate: '' });
      },
      error: (error: HttpErrorResponse) => {
        this.isSaving.set(false);
        this.errorMessage.set(error.error?.error ?? 'ไม่สามารถบันทึกงาน PM ได้');
      },
    });
  }

  protected cancel(): void {
    if (!this.confirmDiscardWork()) return;
    const equipmentCode = this.asset()?.equipment_code;
    void this.router.navigate(equipmentCode ? ['/equipment', equipmentCode] : ['/equipment']);
  }

  protected changeDate(event: Event): void {
    const input = event.target as HTMLInputElement;
    const date = input.value;
    if (date === this.selectedDate()) return;
    if (!this.confirmDiscardWork()) {
      input.value = this.selectedDate();
      return;
    }

    this.selectedDate.set(date);
    this.pmJobRequest?.unsubscribe();
    this.pmJobs.set([]);
    this.selectedPMJob.set(null);
    this.checklistChanges.set(null);
    this.noPMJob.set(false);
    this.pmJobCheckCompleted.set(false);
    this.errorMessage.set('');
    if (!date) {
      this.isLoading.set(false);
      this.errorMessage.set('กรุณาเลือกวันที่ทำ PM');
      return;
    }
    const asset = this.asset();
    if (asset) this.checkPMJob(asset.id, date);
  }

  protected showJobList(): void {
    if (this.confirmDiscardWork()) {
      this.selectedPMJob.set(null);
      this.checklistChanges.set(null);
    }
  }

  protected onRecordUpdated(record: ServiceRecord): void {
    if (JSON.stringify(this.checklistChanges()?.pmChecklist) === JSON.stringify(record.pmChecklist)) {
      this.checklistChanges.set(null);
    }
    this.pmJobs.update((jobs) => jobs.map((job) => (job.id === record.id ? record : job)));
    this.selectedPMJob.set(record);
  }

  private confirmDiscardWork(): boolean {
    return (
      (!this.workCompletion?.hasUnsavedChanges() && !this.pmChecklist?.hasUnsavedChanges()) ||
      confirm('ข้อมูลการปฏิบัติงานหรือไฟล์ที่ยังไม่ได้บันทึกจะหายไป ต้องการดำเนินการต่อหรือไม่?')
    );
  }

  protected login(): void {
    if (!this.confirmDiscardWork()) return;
    void this.router.navigate(['/login'], {
      queryParams: { returnUrl: this.loginReturnUrl() },
      state: { equipmentCode: this.asset()?.equipment_code, equipmentGps: this.equipmentGps },
    });
  }

  private loginReturnUrl(): string {
    return this.router.createUrlTree(['/pm-phone-frm'], {
      queryParams: { equipmentCode: this.asset()?.equipment_code, date: this.selectedDate() },
    }).toString();
  }

  protected buildingLabel(asset: Asset): string {
    return (
      asset.buildings.map((building) => `${building.code} - ${building.name}`).join(', ') || '-'
    );
  }

  protected formatJobDate(isoString: string): string {
    return new Date(isoString).toLocaleDateString('th-TH', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  }

  protected formatJobTime(isoString: string): string {
    const date = new Date(isoString);
    return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  }

  private loadAssetAndCheckPMJob(equipmentCode: string): void {
    this.assetService.getByEquipmentCode(equipmentCode).subscribe({
      next: (asset) => {
        this.asset.set(asset);
        this.checkPMJob(asset.id, this.selectedDate());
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

  protected retryPMJobs(): void {
    const asset = this.asset();
    const date = this.selectedDate();
    if (asset && date) this.checkPMJob(asset.id, date);
  }

  private checkPMJob(assetId: number, selectedDate: string): void {
    this.pmJobRequest?.unsubscribe();
    this.isLoading.set(true);
    this.errorMessage.set('');
    this.pmJobRequest = this.serviceRecordService
      .getByAssetIdAndType(assetId, 'PM')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (records) => {
          const jobs = records.filter(
            (record) => this.localDate(new Date(record.serviceDate)) === selectedDate,
          );
          this.pmJobs.set(jobs);
          this.noPMJob.set(jobs.length === 0);
          this.selectedPMJob.set(jobs.length === 1 ? jobs[0] : null);
          if (jobs.length === 1) {
            const date = new Date(jobs[0].serviceDate);
            this.form.patchValue({
              date: this.localDate(date),
              time: this.formatJobTime(jobs[0].serviceDate),
              details: jobs[0].details,
            });
          }
          this.pmJobCheckCompleted.set(true);
          this.isLoading.set(false);
        },
        error: (error: HttpErrorResponse) => {
          this.errorMessage.set(error.error?.error ?? 'ไม่สามารถโหลดงาน PM สำหรับวันที่เลือกได้');
          this.pmJobCheckCompleted.set(true);
          this.isLoading.set(false);
        },
      });
  }

  private localDate(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
      date.getDate(),
    ).padStart(2, '0')}`;
  }

  private initialDate(): string {
    const value = this.route.snapshot.queryParamMap.get('date');
    if (value && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
      const date = new Date(`${value}T00:00:00`);
      if (!Number.isNaN(date.getTime()) && this.localDate(date) === value) return value;
    }
    return this.localDate(new Date());
  }

  private toISOString(date: string, time: string): string {
    return new Date(`${date}T${time}:00`).toISOString();
  }
}
