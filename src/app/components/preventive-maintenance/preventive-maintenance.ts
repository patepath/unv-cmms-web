import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { Asset, ServiceRecord } from '../../interface';
import { AssetService } from '../../services/asset.service';
import { AuthService } from '../../services/auth.service';
import { ServiceRecordClosure } from '../../services/service-record-closure.service';
import { ServiceRecordService } from '../../services/service-record.service';
import { WorkCompletion } from '../work-completion/work-completion';
import {
  latestSameDayStartTime,
  oneHourLater,
  sameDayStartTimeValidator,
  sameDayTimeRangeValidator,
} from './pm-time-range';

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
  imports: [ReactiveFormsModule, WorkCompletion],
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
  protected readonly records = signal<ServiceRecord[]>([]);
  protected readonly isFormOpen = signal(false);
  protected readonly isLoading = signal(true);
  protected readonly isSaving = signal(false);
  protected readonly isWorking = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly editingRecordId = signal<number | null>(null);
  protected readonly editingRecordCompleted = signal(false);

  protected readonly eventForm = this.formBuilder.nonNullable.group(
    {
      assetId: [0, Validators.min(1)],
      date: [this.dateKey(new Date()), Validators.required],
      startTime: ['08:00', [Validators.required, sameDayStartTimeValidator]],
      endTime: ['09:00', Validators.required],
      details: ['', [Validators.required, Validators.maxLength(300)]],
    },
    { validators: [sameDayTimeRangeValidator] },
  );
  protected readonly latestStartTime = latestSameDayStartTime;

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
    const dayCount = this.view() === 'month' ? 42 : 7;

    return Array.from({ length: dayCount }, (_, index) => {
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
  protected readonly editingRecord = computed(() =>
    this.records().find((record) => record.id === this.editingRecordId()),
  );
  protected readonly editingRecordClosing = computed(() => {
    const id = this.editingRecordId();
    return id !== null && this.closer.pendingIds().has(id);
  });

  constructor() {
    this.eventForm.controls.startTime.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((startTime) => {
        const endTime = oneHourLater(startTime);
        if (endTime) this.eventForm.controls.endTime.setValue(endTime);
      });
    const date = this.route.snapshot.queryParamMap.get('date');
    if (date && this.validDateKey(date)) {
      this.selectedDate.set(date);
      this.visibleDate.set(this.parseDateKey(date));
    }
    if (this.formPage) {
      this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
        this.view.set(params.get('view') === 'week' ? 'week' : 'month');
        const id = params.get('id');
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
    this.closer.error.set('');
    const start = new Date(record.serviceDate);
    const end = record.endDate ? new Date(record.endDate) : new Date(start.getTime() + 3600000);
    this.editingRecordId.set(record.id);
    this.editingRecordCompleted.set(record.isCompleted);
    this.selectedDate.set(this.dateKey(start));
    this.eventForm.patchValue({
      assetId: record.assetId,
      date: this.dateKey(start),
      startTime: this.timeInputValue(start),
      endTime: this.timeInputValue(end),
      details: record.details,
    });
    this.eventForm.markAsPristine();
    if (record.isCompleted) this.eventForm.disable();
    else this.eventForm.enable();
    this.isFormOpen.set(true);
  }

  protected openForm(date = this.selectedDate()): void {
    this.formVersion++;
    this.closer.error.set('');
    this.editingRecordId.set(null);
    this.editingRecordCompleted.set(false);
    this.eventForm.enable();
    this.eventForm.patchValue({
      assetId: 0,
      date,
      startTime: '08:00',
      endTime: '09:00',
      details: '',
    });
    this.eventForm.markAsPristine();
    this.isFormOpen.set(true);
  }

  protected closeForm(): void {
    if (this.isSaving() || this.isWorking()) return;
    if (this.formPage) {
      this.navigateToCalendar();
      return;
    }
    if (
      this.workCompletion?.hasUnsavedChanges() &&
      !confirm('ข้อมูลการปฏิบัติงานหรือไฟล์ที่ยังไม่ได้บันทึกจะหายไป ต้องการดำเนินการต่อหรือไม่?')
    ) {
      return;
    }
    this.dismissForm();
  }

  private dismissForm(): void {
    this.formVersion++;
    if (this.formPage) {
      this.navigateToCalendar(true);
      return;
    }
    this.isFormOpen.set(false);
    this.editingRecordId.set(null);
    this.editingRecordCompleted.set(false);
  }

  public canDeactivate(): boolean {
    if (this.isSaving() || this.isWorking() || this.editingRecordClosing()) return false;
    if (this.skipLeaveConfirmation) {
      this.skipLeaveConfirmation = false;
      return true;
    }
    if (this.workCompletion?.hasUnsavedChanges()) {
      return confirm('ข้อมูลการปฏิบัติงานหรือไฟล์ที่ยังไม่ได้บันทึกจะหายไป ต้องการดำเนินการต่อหรือไม่?');
    }
    return !this.eventForm.dirty || confirm('ข้อมูลงาน PM ที่ยังไม่ได้บันทึกจะหายไป ต้องการดำเนินการต่อหรือไม่?');
  }

  private navigateToCalendar(skipConfirmation = false): void {
    this.skipLeaveConfirmation = skipConfirmation;
    void this.router.navigate(['/admin/preventive-maintenance'], {
      queryParams: { date: this.selectedDate(), view: this.view() },
    });
  }

  protected saveEvent(): void {
    if (
      this.editingRecordCompleted() ||
      this.eventForm.invalid ||
      this.isSaving() ||
      this.isWorking() ||
      this.editingRecordClosing()
    ) {
      this.eventForm.markAllAsTouched();
      return;
    }

    const value = this.eventForm.getRawValue();
    if (value.endTime <= value.startTime) {
      this.errorMessage.set('เวลาสิ้นสุดต้องมากกว่าเวลาเริ่มต้น');
      return;
    }
    this.errorMessage.set('');
    const draft = {
      assetId: value.assetId,
      recordType: 'PM' as const,
      serviceDate: this.toISOString(value.date, value.startTime),
      endDate: this.toISOString(value.date, value.endTime),
      details: value.details.trim(),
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
      editingId === null
        ? this.serviceRecordService.create(draft)
        : this.serviceRecordService.update(editingId, draft);

    request.subscribe({
      next: (record) => {
        this.records.update((records) => [
          ...records.filter((current) => current.id !== record.id),
          record,
        ]);
        this.selectedDate.set(value.date);
        this.visibleDate.set(this.parseDateKey(value.date));
        this.isSaving.set(false);
        if (editingId === null) {
          this.editRecord(record);
          if (this.formPage) {
            void this.router.navigate(['/admin/pm-form'], {
              queryParams: { id: record.id, date: value.date, view: this.view() },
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
      fromForm && (this.eventForm.dirty || !!this.workCompletion?.hasUnsavedChanges());
    this.closer.close(record, hasUnsavedChanges, (updated) => {
      this.records.update((records) =>
        records.map((current) => (current.id === updated.id ? updated : current)),
      );
      if (fromForm && this.formVersion === formVersion) this.dismissForm();
    });
  }

  protected onRecordUpdated(record: ServiceRecord): void {
    this.records.update((records) =>
      records.map((current) => (current.id === record.id ? record : current)),
    );
    this.editingRecordCompleted.set(record.isCompleted);
  }

  protected recordsForDate(date: string): ServiceRecord[] {
    return this.records().filter((record) => this.dateKey(new Date(record.serviceDate)) === date);
  }

  protected assetLabel(record: ServiceRecord): string {
    const asset = this.assetMap().get(record.assetId);
    return asset ? `${asset.equipment_code} - ${asset.location}` : `Asset #${record.assetId}`;
  }

  protected timeLabel(record: ServiceRecord): string {
    const formatter = new Intl.DateTimeFormat('th-TH', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const start = formatter.format(new Date(record.serviceDate));
    return record.endDate ? `${start}-${formatter.format(new Date(record.endDate))}` : start;
  }

  protected selectedDateLabel(): string {
    return new Intl.DateTimeFormat('th-TH', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(this.parseDateKey(this.selectedDate()));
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
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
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
      this.openFormForEquipment(this.route.snapshot.queryParamMap.get('equipmentCode') ?? '');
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
        this.openFormForEquipment(this.route.snapshot.queryParamMap.get('equipmentCode') ?? '');
      },
      error: (error: HttpErrorResponse) => {
        this.errorMessage.set(error.error?.error ?? 'ไม่สามารถโหลดข้อมูลเครื่องจักรได้');
      },
    });
  }

  private openFormForEquipment(equipmentCode: string): void {
    if (!equipmentCode || this.assets().length === 0) {
      return;
    }
    const asset = this.assets().find((item) => item.equipment_code === equipmentCode);
    if (asset) {
      if (this.formPage) {
        if (this.route.snapshot.queryParamMap.get('id') === null) {
          this.eventForm.patchValue({ assetId: asset.id });
        }
      } else {
        void this.router.navigate(['/admin/pm-form'], {
          queryParams: { equipmentCode, date: this.selectedDate(), view: this.view() },
        });
      }
    }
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
