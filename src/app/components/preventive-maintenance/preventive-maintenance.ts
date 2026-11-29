import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { Asset, ServiceRecord } from '../../interface';
import { AssetService } from '../../services/asset.service';
import { AuthService } from '../../services/auth.service';
import { ServiceRecordClosure } from '../../services/service-record-closure.service';
import { Attachment, ServiceRecordService } from '../../services/service-record.service';
import { map } from 'rxjs';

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
  imports: [ReactiveFormsModule],
  providers: [ServiceRecordClosure],
  templateUrl: './preventive-maintenance.html',
  styleUrl: './preventive-maintenance.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PreventiveMaintenance {
  private readonly formBuilder = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly assetService = inject(AssetService);
  private readonly serviceRecordService = inject(ServiceRecordService);
  protected readonly auth = inject(AuthService);
  protected readonly closer = inject(ServiceRecordClosure);
  private formVersion = 0;

  protected readonly weekdays = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];
  protected readonly view = signal<CalendarView>('month');
  protected readonly visibleDate = signal(new Date());
  protected readonly selectedDate = signal(this.dateKey(new Date()));
  protected readonly assets = signal<Asset[]>([]);
  protected readonly records = signal<ServiceRecord[]>([]);
  protected readonly isFormOpen = signal(false);
  protected readonly isLoading = signal(true);
  protected readonly isSaving = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly editingRecordId = signal<number | null>(null);
  protected readonly savedAttachments = signal<Attachment[]>([]);
  protected readonly previewImage = signal<Attachment | null>(null);
  protected readonly previewZoom = signal(1);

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
    this.loadAssets();
    this.loadRecords();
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
    this.openForm(day.key);
  }

  protected editRecord(record: ServiceRecord, event?: Event): void {
    event?.stopPropagation();
    if (this.closer.pendingIds().has(record.id)) return;
    this.formVersion++;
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
    this.loadAttachments(record.id);
    this.isFormOpen.set(true);
  }

  protected openForm(date = this.selectedDate()): void {
    this.formVersion++;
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
    this.savedAttachments.set([]);
    this.isFormOpen.set(true);
  }

  protected closeForm(): void {
    this.formVersion++;
    this.isFormOpen.set(false);
    this.editingRecordId.set(null);
    this.savedAttachments.set([]);
  }

  protected getAttachmentUrl(attachment: Attachment): string {
    return this.serviceRecordService.getAttachmentDownloadUrl(attachment.id);
  }

  protected isImageAttachment(attachment: Attachment): boolean {
    return attachment.fileType.startsWith('image/');
  }

  protected openImagePreview(attachment: Attachment): void {
    this.previewZoom.set(1);
    this.previewImage.set(attachment);
  }

  protected closeImagePreview(): void {
    this.previewImage.set(null);
  }

  protected zoomIn(): void {
    this.previewZoom.update((zoom) => Math.min(zoom + 0.25, 4));
  }

  protected zoomOut(): void {
    this.previewZoom.update((zoom) => Math.max(zoom - 0.25, 0.5));
  }

  protected resetZoom(): void {
    this.previewZoom.set(1);
  }

  protected isVideoAttachment(attachment: Attachment): boolean {
    return attachment.fileType.startsWith('video/');
  }

  protected savePlan(): void {
    if (this.planForm.invalid || this.isSaving() || this.isEditingCompleted() || this.editingRecordClosing()) {
      this.planForm.markAllAsTouched();
      return;
    }
    const value = this.planForm.getRawValue();
    if (
      this.editingRecordId() === null &&
      value.repeatInterval !== 'none' &&
      (!value.repeatEndDate || value.repeatEndDate < value.date)
    ) {
      this.errorMessage.set('กรุณาระบุวันที่สิ้นสุดที่ไม่ก่อนวันที่เริ่มงาน');
      return;
    }
    this.isSaving.set(true);
    this.errorMessage.set('');
    const draft = {
      assetId: value.assetId,
      recordType: 'PM' as const,
      serviceDate: this.toISOString(value.date, value.time),
      details: value.details.trim(),
    };
    const editingId = this.editingRecordId();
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
        this.isFormOpen.set(false);
        this.editingRecordId.set(null);
        this.planForm.patchValue({ details: '' });
      },
      error: (error: HttpErrorResponse) => {
        this.errorMessage.set(error.error?.error ?? 'ไม่สามารถบันทึกงาน PM ได้');
        this.isSaving.set(false);
      },
    });
  }

  protected closeRecord(record: ServiceRecord, event?: Event, fromForm = false): void {
    event?.stopPropagation();
    if (this.isSaving()) return;
    const formVersion = this.formVersion;
    this.closer.close(record, fromForm && this.planForm.dirty, (updated) => {
      this.records.update((records) =>
        records.map((current) => (current.id === updated.id ? updated : current)),
      );
      if (fromForm && this.formVersion === formVersion) this.closeForm();
    });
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

  private loadAttachments(recordId: number): void {
    this.serviceRecordService.getAttachments(recordId).subscribe({
      next: (attachments) => {
        if (this.editingRecordId() === recordId) this.savedAttachments.set(attachments);
      },
      error: (error: HttpErrorResponse) =>
        this.errorMessage.set(error.error?.error ?? 'ไม่สามารถโหลดไฟล์แนบได้'),
    });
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

  private loadAssets(): void {
    this.assetService.retrieveAssets().subscribe({
      next: (assets) => {
        this.assets.set(assets);
        const equipmentCode = this.route.snapshot.queryParamMap.get('equipmentCode');
        const asset = assets.find((item) => item.equipment_code === equipmentCode);
        if (asset) {
          this.planForm.patchValue({ assetId: asset.id });
          this.isFormOpen.set(true);
        }
      },
      error: (error: HttpErrorResponse) =>
        this.errorMessage.set(error.error?.error ?? 'ไม่สามารถโหลดข้อมูลเครื่องจักรได้'),
    });
  }

  private loadRecords(): void {
    this.isLoading.set(true);
    this.errorMessage.set('');

    this.serviceRecordService.get('PM').subscribe({
      next: (records) => {
        this.records.set([...records].sort((a, b) => a.serviceDate.localeCompare(b.serviceDate)));
        const nearestRecord = this.nearestRecord(records);

        if (nearestRecord) {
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
