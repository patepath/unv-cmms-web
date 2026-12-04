import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, ViewChild, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Asset, PMChecklist, ServiceRecord } from '../../interface';
import { AssetService } from '../../services/asset.service';
import { AuthService } from '../../services/auth.service';
import { ServiceRecordClosure } from '../../services/service-record-closure.service';
import { ServiceRecordService } from '../../services/service-record.service';
import { Subscription, map } from 'rxjs';
import { WorkCompletion } from '../work-completion/work-completion';
import { PmChecklistComponent } from '../pm-phone-form/pm-checklist';

type CalendarView = 'week' | 'month';
type CalendarDay = {
  date: Date;
  key: string;
  number: number;
  isCurrentMonth: boolean;
  isToday: boolean;
};

@Component({
  selector: 'app-preventive-maintenance',
  imports: [ReactiveFormsModule, WorkCompletion, PmChecklistComponent],
  providers: [ServiceRecordClosure],
  templateUrl: './preventive-maintenance.html',
  styleUrl: './preventive-maintenance.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PreventiveMaintenance {
  private readonly formBuilder = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly assetService = inject(AssetService);
  private readonly serviceRecordService = inject(ServiceRecordService);
  protected readonly auth = inject(AuthService);
  protected readonly closer = inject(ServiceRecordClosure);
  @ViewChild(WorkCompletion) private workCompletion?: WorkCompletion;
  @ViewChild(PmChecklistComponent) private pmChecklist?: PmChecklistComponent;
  private formVersion = 0;
  private skipLeaveConfirmation = false;
  private recordRequest?: Subscription;
  protected readonly formPage = this.route.snapshot.data?.['formPage'] === true;

  protected readonly weekdays = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];
  protected readonly view = signal<CalendarView>(
    this.route.snapshot.queryParamMap.get('view') === 'week' ? 'week' : 'month',
  );
  protected readonly visibleDate = signal(new Date());
  protected readonly selectedDate = signal(this.dateKey(new Date()));
  protected readonly assets = signal<Asset[]>([]);
  protected readonly assetsLoading = signal(true);
  protected readonly assetsLoadFailed = signal(false);
  protected readonly records = signal<ServiceRecord[]>([]);
  protected readonly isFormOpen = signal(false);
  protected readonly isLoading = signal(true);
  protected readonly isSaving = signal(false);
  protected readonly isWorking = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly editingRecordId = signal<number | null>(null);
  protected readonly checklistChanges = signal<{ pmChecklist: PMChecklist } | null>(null);

  protected readonly planForm = this.formBuilder.nonNullable.group({
    assetId: [0, Validators.min(1)],
    date: [this.dateKey(new Date()), Validators.required],
    time: ['09:00', Validators.required],
    repeatInterval: ['none'],
    repeatEndDate: [''],
    details: ['', [Validators.required, Validators.maxLength(300)]],
  });

  protected readonly calendarTitle = computed(() =>
    new Intl.DateTimeFormat('th-TH', {
      month: 'long',
      year: 'numeric',
      ...(this.view() === 'week' ? { day: 'numeric' as const } : {}),
    }).format(this.visibleDate()),
  );

  protected readonly calendarDays = computed(() => {
    const current = this.visibleDate();
    const start =
      this.view() === 'month'
        ? this.startOfWeek(new Date(current.getFullYear(), current.getMonth(), 1))
        : this.startOfWeek(current);
    return Array.from({ length: this.view() === 'month' ? 42 : 7 }, (_, index) => {
      const date = new Date(start);
      date.setDate(start.getDate() + index);
      return {
        date,
        key: this.dateKey(date),
        number: date.getDate(),
        isCurrentMonth: date.getMonth() === current.getMonth(),
        isToday: this.dateKey(date) === this.dateKey(new Date()),
      };
    });
  });

  protected readonly selectedRecords = computed(() =>
    this.recordsForDate(this.selectedDate()).sort((a, b) =>
      a.serviceDate.localeCompare(b.serviceDate),
    ),
  );
  protected readonly assetMap = computed(
    () => new Map(this.assets().map((asset) => [asset.id, asset])),
  );

  protected readonly editingRecord = computed(
    () => this.records().find((record) => record.id === this.editingRecordId()) ?? null,
  );

  protected readonly isEditingCompleted = computed(() => this.editingRecord()?.isCompleted ?? false);
  protected readonly editingRecordClosing = computed(() => {
    const id = this.editingRecordId();
    return id !== null && this.closer.pendingIds().has(id);
  });

  constructor() {
    const date = this.route.snapshot.queryParamMap.get('date');
    if (date && this.validDateKey(date)) {
      this.selectedDate.set(date);
      this.visibleDate.set(this.parseDateKey(date));
    }
    if (this.formPage) {
      this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
        this.view.set(this.route.snapshot.queryParamMap.get('view') === 'week' ? 'week' : 'month');
        const id = this.route.snapshot.queryParamMap.get('id');
        if (id !== null && String(this.editingRecordId()) === id && this.isFormOpen()) return;
        this.loadForm();
      });
    } else this.loadRecords();
    this.loadAssets();
  }

  protected setView(view: CalendarView): void {
    this.view.set(view);
  }

  protected previousPeriod(): void {
    this.movePeriod(-1);
  }

  protected nextPeriod(): void {
    this.movePeriod(1);
  }

  protected goToToday(): void {
    const today = new Date();
    this.visibleDate.set(today);
    this.selectedDate.set(this.dateKey(today));
  }

  protected selectDay(day: CalendarDay): void {
    this.selectedDate.set(day.key);
    this.visibleDate.set(day.date);
  }

  protected createForDay(day: CalendarDay): void {
    this.selectedDate.set(day.key);
    this.visibleDate.set(day.date);
    this.openFormPage(day.key);
  }

  protected openFormPage(date = this.selectedDate()): void {
    void this.router.navigate(['/admin/pm-form'], {
      queryParams: { date, view: this.view() },
    });
  }

  protected editRecordPage(record: ServiceRecord, event?: Event): void {
    event?.stopPropagation();
    if (this.closer.pendingIds().has(record.id)) return;
    void this.router.navigate(['/admin/pm-form'], {
      queryParams: { id: record.id, date: this.dateKey(new Date(record.serviceDate)), view: this.view() },
    });
  }

  protected editRecord(record: ServiceRecord, event?: Event): void {
    event?.stopPropagation();
    if (this.closer.pendingIds().has(record.id)) return;
    this.formVersion++;
    this.checklistChanges.set(null);
    this.closer.error.set('');
    const date = new Date(record.serviceDate);
    this.editingRecordId.set(record.id);
    this.selectedDate.set(this.dateKey(date));
    this.planForm.patchValue({
      assetId: record.assetId,
      date: this.dateKey(date),
      time: this.timeInputValue(date),
      repeatInterval: 'none',
      repeatEndDate: '',
      details: record.details,
    });
    this.planForm.markAsPristine();
    this.applyPlanFormState(record);
    this.isFormOpen.set(true);
  }

  protected openForm(date = this.selectedDate()): void {
    this.formVersion++;
    this.checklistChanges.set(null);
    this.closer.error.set('');
    this.editingRecordId.set(null);
    this.planForm.patchValue({
      assetId: 0,
      date,
      time: '09:00',
      repeatInterval: 'none',
      repeatEndDate: '',
      details: '',
    });
    this.planForm.markAsPristine();
    this.applyPlanFormState(null);
    this.isFormOpen.set(true);
  }

  protected closeForm(): void {
    if (this.isSaving() || this.isWorking()) return;
    if (this.formPage) {
      this.navigateToCalendar();
      return;
    }
    if (!this.confirmDiscardWork()) return;
    this.dismissForm();
  }

  public canDeactivate(): boolean {
    if (this.isSaving() || this.isWorking() || this.editingRecordClosing()) return false;
    if (this.skipLeaveConfirmation) {
      this.skipLeaveConfirmation = false;
      return true;
    }
    return this.confirmDiscardWork();
  }

  private confirmDiscardWork(): boolean {
    if (this.workCompletion?.hasUnsavedChanges() || this.pmChecklist?.hasUnsavedChanges()) {
      return confirm('ข้อมูลการปฏิบัติงานหรือไฟล์ที่ยังไม่ได้บันทึกจะหายไป ต้องการดำเนินการต่อหรือไม่?');
    }
    if (this.planForm.dirty && !confirm('ข้อมูลแผนงานที่ยังไม่ได้บันทึกจะหายไป ต้องการดำเนินการต่อหรือไม่?')) return false;
    return true;
  }

  private navigateToCalendar(skipConfirmation = false): void {
    this.skipLeaveConfirmation = skipConfirmation;
    void this.router.navigate(['/admin/preventive-maintenance'], {
      queryParams: { date: this.selectedDate(), view: this.view() },
    });
  }

  private dismissForm(): void {
    this.formVersion++;
    if (this.formPage) {
      this.navigateToCalendar(true);
      return;
    }
    this.isFormOpen.set(false);
    this.editingRecordId.set(null);
  }

  protected savePlan(): void {
    if (
      this.planForm.invalid || this.isSaving() || this.isWorking() ||
      this.isEditingCompleted() || this.editingRecordClosing()
    ) {
      this.planForm.markAllAsTouched();
      return;
    }
    const value = this.planForm.getRawValue();
    const editingRecord = this.editingRecord();
    if (
      editingRecord && value.assetId !== editingRecord.assetId &&
      (editingRecord.pmChecklist || this.checklistChanges())
    ) {
      this.errorMessage.set('ไม่สามารถเปลี่ยนเครื่องจักรขณะมีผลตรวจเช็คได้ กรุณาใช้เครื่องเดิมหรือยกเลิกการแก้ไข');
      return;
    }
    if (
      this.editingRecordId() === null &&
      value.repeatInterval !== 'none' &&
      (!value.repeatEndDate || value.repeatEndDate < value.date)
    ) {
      this.errorMessage.set('กรุณาระบุวันที่สิ้นสุดที่ไม่ก่อนวันที่เริ่มงาน');
      return;
    }
    this.errorMessage.set('');
    const draft = {
      assetId: value.assetId,
      recordType: 'PM' as const,
      serviceDate: this.toISOString(value.date, value.time),
      details: value.details.trim(),
      ...(this.checklistChanges() ?? {}),
    };
    const editingId = this.editingRecordId();
    if (editingId !== null && this.workCompletion?.hasUnsavedChanges()) {
      this.workCompletion.saveWithRecordChanges(draft, () => {
        this.selectedDate.set(value.date);
        this.visibleDate.set(this.parseDateKey(value.date));
        this.dismissForm();
      });
      return;
    }
    this.isSaving.set(true);
    const request =
      editingId !== null
        ? this.serviceRecordService.update(editingId, draft).pipe(map((record) => [record]))
        : value.repeatInterval === 'none'
          ? this.serviceRecordService.create(draft).pipe(map((record) => [record]))
          : this.serviceRecordService.createRepeated({
              ...draft,
              repeatInterval: value.repeatInterval,
              repeatEndDate: this.toISOString(value.repeatEndDate, '23:59'),
            });

    request.subscribe({
      next: (createdRecords) => {
        const createdIds = new Set(createdRecords.map((record) => record.id));
        this.records.update((records) =>
          [...records.filter((record) => !createdIds.has(record.id)), ...createdRecords].sort(
            (a, b) => a.serviceDate.localeCompare(b.serviceDate),
          ),
        );
        this.selectedDate.set(value.date);
        this.visibleDate.set(this.parseDateKey(value.date));
        this.isSaving.set(false);
        if (editingId === null && value.repeatInterval === 'none' && createdRecords.length === 1) {
          this.editRecord(createdRecords[0]);
          if (this.formPage) {
            void this.router.navigate(['/admin/pm-form'], {
              queryParams: { id: createdRecords[0].id, date: value.date, view: this.view() },
              replaceUrl: true,
            });
          }
        } else {
          this.dismissForm();
        }
      },
      error: (error: HttpErrorResponse) => {
        this.errorMessage.set(error.error?.error ?? 'ไม่สามารถบันทึกงาน PM ได้');
        this.isSaving.set(false);
      },
    });
  }

  protected closeRecord(record: ServiceRecord, event?: Event, fromForm = false): void {
    event?.stopPropagation();
    if (this.isSaving() || this.isWorking()) return;
    const formVersion = this.formVersion;
    const hasUnsavedChanges =
      fromForm && (this.planForm.dirty || !!this.workCompletion?.hasUnsavedChanges() ||
        !!this.pmChecklist?.hasUnsavedChanges());
    this.closer.close(record, hasUnsavedChanges, (updated) => {
      this.records.update((records) =>
        records.map((current) => (current.id === updated.id ? updated : current)),
      );
      if (fromForm && this.formVersion === formVersion) this.dismissForm();
    });
  }

  protected onRecordUpdated(record: ServiceRecord): void {
    if (JSON.stringify(this.checklistChanges()?.pmChecklist) === JSON.stringify(record.pmChecklist)) {
      this.checklistChanges.set(null);
    }
    this.records.update((records) =>
      records.map((current) => (current.id === record.id ? record : current)),
    );
    this.planForm.markAsPristine();
  }

  protected recordsForDate(date: string): ServiceRecord[] {
    return this.records().filter((record) => this.dateKey(new Date(record.serviceDate)) === date);
  }

  protected assetLabel(record: ServiceRecord): string {
    const asset = this.assetMap().get(record.assetId);
    return asset ? `${asset.equipment_code} - ${asset.location}` : `Asset #${record.assetId}`;
  }

  protected timeLabel(record: ServiceRecord): string {
    return new Intl.DateTimeFormat('th-TH', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(record.serviceDate));
  }

  protected selectedDateLabel(): string {
    return new Intl.DateTimeFormat('th-TH', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(this.parseDateKey(this.selectedDate()));
  }

  private applyPlanFormState(record: ServiceRecord | null): void {
    this.planForm.enable();
    if (record) {
      this.planForm.controls.details.disable();
      this.planForm.controls.repeatInterval.disable();
      this.planForm.controls.repeatEndDate.disable();
    }
    if (record?.isCompleted) this.planForm.disable();
  }

  private movePeriod(direction: number): void {
    const date = new Date(this.visibleDate());
    if (this.view() === 'month') {
      date.setMonth(date.getMonth() + direction, 1);
    } else {
      date.setDate(date.getDate() + direction * 7);
    }
    this.visibleDate.set(date);
  }

  private startOfWeek(date: Date): Date {
    const result = new Date(date);
    result.setHours(0, 0, 0, 0);
    result.setDate(result.getDate() - result.getDay());
    return result;
  }

  private dateKey(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  private parseDateKey(value: string): Date {
    const [year, month, day] = value.split('-').map(Number);
    return new Date(year, month - 1, day);
  }

  private validDateKey(value: string): boolean {
    return /^\d{4}-\d{2}-\d{2}$/.test(value) && this.dateKey(this.parseDateKey(value)) === value;
  }

  private loadForm(): void {
    this.recordRequest?.unsubscribe();
    this.isFormOpen.set(false);
    this.editingRecordId.set(null);
    this.records.set([]);
    this.errorMessage.set('');
    const date = this.route.snapshot.queryParamMap.get('date');
    if (date && this.validDateKey(date)) {
      this.selectedDate.set(date);
      this.visibleDate.set(this.parseDateKey(date));
    }
    const rawId = this.route.snapshot.queryParamMap.get('id');
    if (rawId === null) {
      this.openForm();
      const equipmentCode = this.route.snapshot.queryParamMap.get('equipmentCode');
      const asset = this.assets().find((item) => item.equipment_code === equipmentCode);
      if (asset) this.planForm.patchValue({ assetId: asset.id });
      this.isLoading.set(false);
      return;
    }
    const id = Number(rawId);
    if (!/^\d+$/.test(rawId) || !Number.isSafeInteger(id) || id <= 0) {
      this.errorMessage.set('รหัสงาน PM ไม่ถูกต้อง');
      this.isLoading.set(false);
      return;
    }
    this.isLoading.set(true);
    this.recordRequest = this.serviceRecordService.getById(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (record) => {
        if (record.recordType !== 'PM') {
          this.errorMessage.set('ไม่พบงาน PM');
        } else {
          this.records.set([record]);
          this.editRecord(record);
        }
        this.isLoading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.errorMessage.set(error.status === 404 ? 'ไม่พบงาน PM' :
          (error.error?.error ?? 'ไม่สามารถโหลดงาน PM ได้'));
        this.isLoading.set(false);
      },
    });
  }

  private loadAssets(): void {
    this.assetService.retrieveAssets().subscribe({
      next: (assets) => {
        this.assets.set(assets);
        this.assetsLoading.set(false);
        const equipmentCode = this.route.snapshot.queryParamMap.get('equipmentCode');
        const asset = assets.find((item) => item.equipment_code === equipmentCode);
        if (asset) {
          if (this.formPage) {
            if (this.route.snapshot.queryParamMap.get('id') === null) {
              this.planForm.patchValue({ assetId: asset.id });
            }
          } else {
            void this.router.navigate(['/admin/pm-form'], {
              queryParams: { equipmentCode, date: this.selectedDate(), view: this.view() },
            });
          }
        }
      },
      error: (error: HttpErrorResponse) => {
        this.assetsLoading.set(false);
        this.assetsLoadFailed.set(true);
        this.errorMessage.set(error.error?.error ?? 'ไม่สามารถโหลดข้อมูลเครื่องจักรได้');
      },
    });
  }

  private loadRecords(): void {
    this.isLoading.set(true);
    this.errorMessage.set('');

    this.serviceRecordService.get('PM').subscribe({
      next: (records) => {
        this.records.set([...records].sort((a, b) => a.serviceDate.localeCompare(b.serviceDate)));
        const nearestRecord = this.nearestRecord(records);

        if (nearestRecord && !this.validDateKey(this.route.snapshot.queryParamMap.get('date') ?? '')) {
          const date = new Date(nearestRecord.serviceDate);
          this.visibleDate.set(date);
          this.selectedDate.set(this.dateKey(date));
        }
        this.isLoading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.errorMessage.set(error.error?.error ?? 'ไม่สามารถโหลดงาน PM ได้');
        this.isLoading.set(false);
      },
    });
  }

  private nearestRecord(records: ServiceRecord[]): ServiceRecord | undefined {
    const todayKey = this.dateKey(new Date());
    const sorted = [...records].sort((a, b) => a.serviceDate.localeCompare(b.serviceDate));
    return (
      sorted.find((record) => this.dateKey(new Date(record.serviceDate)) >= todayKey) ??
      sorted.at(-1)
    );
  }

  private toISOString(date: string, time: string): string {
    return new Date(`${date}T${time}:00`).toISOString();
  }

  private timeInputValue(date: Date): string {
    return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  }
}
