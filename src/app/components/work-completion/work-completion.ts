import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  EventEmitter,
  Input,
  OnChanges,
  Output,
  ViewChild,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';
import { Observable, Subscription } from 'rxjs';
import { Asset, GpsCoordinates, ServiceRecord } from '../../interface';
import { Attachment, ServiceRecordService } from '../../services/service-record.service';
import { WorkOrder, WorkOrderService } from '../../services/work-order.service';
import { ImageLightbox } from '../image-lightbox/image-lightbox';
import { WorkGps } from '../work-gps/work-gps';

type CompletionAttachment = Omit<Attachment, 'serviceRecordId'>;
type CompletionChanges =
  | { kind: 'record'; draft: Parameters<ServiceRecordService['update']>[1] }
  | { kind: 'order'; draft: Parameters<WorkOrderService['update']>[1] };

@Component({
  selector: 'app-work-completion',
  imports: [ReactiveFormsModule, ImageLightbox, WorkGps],
  templateUrl: './work-completion.html',
  styleUrl: './work-completion.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WorkCompletion implements OnChanges {
  @Input({ required: true }) record!: ServiceRecord | WorkOrder;
  @Input() showGps = false;
  @Input() equipmentGps: GpsCoordinates | null = null;
  @Input() gpsAsset: Asset | null = null;
  @Input() canCloseJob = false;
  @Input() showSaveButton = true;
  @Input() showMachineStatus = true;
  @Input() captureWorkGps = false;
  @Input() recordChanges: Parameters<ServiceRecordService['update']>[1] | null = null;
  @Output() readonly recordUpdated = new EventEmitter<ServiceRecord>();
  @Output() readonly workOrderUpdated = new EventEmitter<WorkOrder>();
  @Output() readonly savingChange = new EventEmitter<boolean>();
  @Output() readonly authorizationFailed = new EventEmitter<void>();

  private readonly formBuilder = inject(FormBuilder);
  private readonly serviceRecordService = inject(ServiceRecordService);
  private readonly workOrderService = inject(WorkOrderService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly destroyRef = inject(DestroyRef);
  @ViewChild(WorkGps) private workGps?: WorkGps;
  private loadedRecordKey: string | null = null;
  private recordVersion = 0;
  private attachmentRequest?: Subscription;

  protected readonly isSaving = signal(false);
  protected readonly pendingMediaReads = signal(0);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');
  protected readonly locationWarning = signal('');
  protected readonly mediaItems = signal<
    Array<{
      id: string;
      preview: SafeUrl;
      type: 'image' | 'video';
      file: File;
    }>
  >([]);
  protected readonly savedAttachments = signal<CompletionAttachment[]>([]);
  protected readonly previewImage = signal<{ src: string | SafeUrl; alt: string } | null>(null);
  protected readonly workCompletionForm = this.formBuilder.nonNullable.group({
    workDetails: ['', [Validators.required, Validators.maxLength(1000)]],
    machineStatus: ['normal', Validators.required],
  });

  ngOnChanges(): void {
    const key = `${this.isServiceRecord(this.record) ? 'service' : 'order'}:${this.record.id}`;
    if (this.loadedRecordKey !== key) {
      this.loadedRecordKey = key;
      this.recordVersion++;
      this.attachmentRequest?.unsubscribe();
      this.mediaItems.set([]);
      this.savedAttachments.set([]);
      this.errorMessage.set('');
      this.successMessage.set('');
      this.locationWarning.set('');
      this.populateWorkCompletionForm(this.record.workLog, this.isCompleted());
      this.loadSavedAttachments(this.record.id);
    }
  }

  hasUnsavedChanges(): boolean {
    return (
      this.workCompletionForm.dirty || this.mediaItems().length > 0 || this.pendingMediaReads() > 0
    );
  }

  saveWithRecordChanges(
    changes: Parameters<ServiceRecordService['update']>[1],
    onSuccess: () => void,
  ): void {
    this.saveWorkCompletion(false, { kind: 'record', draft: changes }, onSuccess);
  }

  saveWithOrderChanges(
    changes: Parameters<WorkOrderService['update']>[1],
    onSuccess: () => void,
  ): void {
    this.saveWorkCompletion(false, { kind: 'order', draft: changes }, onSuccess);
  }

  protected saveWorkCompletion(
    closeJob = false,
    changes?: CompletionChanges,
    onSuccess?: () => void,
  ): void {
    const job = this.record;
    if (closeJob && !this.canCloseJob) {
      this.errorMessage.set(`เฉพาะ Administrator เท่านั้นที่สามารถปิดงาน ${this.recordLabel(job)} ได้`);
      return;
    }
    if (this.isCompleted() || this.isSaving()) return;
    if (this.pendingMediaReads() > 0) {
      this.errorMessage.set('กรุณารอให้โหลดไฟล์เสร็จก่อนบันทึก');
      return;
    }
    if (this.workCompletionForm.invalid) {
      this.workCompletionForm.markAllAsTouched();
      this.errorMessage.set('กรุณาระบุรายละเอียดการปฏิบัติงานไม่เกิน 1,000 ตัวอักษร');
      return;
    }
    const names = this.mediaItems().map((item) => item.file.name);
    if (new Set(names).size !== names.length) {
      this.errorMessage.set('ชื่อไฟล์ซ้ำกัน กรุณาเปลี่ยนชื่อหรือนำไฟล์ที่ซ้ำออกก่อนบันทึก');
      return;
    }
    if (closeJob && !confirm(`ยืนยันการปิดงาน ${this.recordLabel(job)}?`)) return;

    const value = this.workCompletionForm.getRawValue();
    const workLog = `สถานะเครื่องจักร: ${this.getMachineStatusLabel(value.machineStatus)}\nรายละเอียดการปฏิบัติงาน: ${value.workDetails.trim()}`;
    this.setSaving(true);
    this.errorMessage.set('');
    this.successMessage.set('');
    this.locationWarning.set('');

    const save = (gps: GpsCoordinates | null) => {
      if (closeJob && this.mediaItems().length > 0) {
        this.uploadMediaFiles(job.id, () =>
          this.updateWorkCompletion(job, workLog, true, changes, onSuccess, gps),
        );
      } else {
        this.updateWorkCompletion(job, workLog, closeJob, changes, onSuccess, gps);
      }
    };
    if (this.captureWorkGps && this.workGps) this.workGps.capture(save);
    else save(null);
  }

  protected saveGps(): void {
    const job = this.record;
    const gps = this.equipmentGps;
    if (!this.isServiceRecord(job) || !gps || this.isCompleted() || this.isSaving()) return;

    this.setSaving(true);
    this.errorMessage.set('');
    this.successMessage.set('');
    this.serviceRecordService.update(job.id, {
      assetId: job.assetId,
      recordType: job.recordType,
      serviceDate: job.serviceDate,
      ...gps,
    }).subscribe({
      next: (record) => {
        this.record = record;
        this.recordUpdated.emit(record);
        this.successMessage.set('บันทึกพิกัด GPS เรียบร้อยแล้ว');
        this.setSaving(false);
      },
      error: (error: HttpErrorResponse) => {
        this.errorMessage.set(error.error?.error ?? 'ไม่สามารถบันทึกพิกัด GPS ได้');
        this.setSaving(false);
      },
    });
  }

  private uploadMediaFiles(recordId: number, onSuccess: () => void): void {
    const mediaFiles = this.mediaItems().map((item) => item.file);
    const request: Observable<{ uploaded: CompletionAttachment[]; failed: string[] }> =
      this.isServiceRecord(this.record)
        ? this.serviceRecordService.uploadAttachments(recordId, mediaFiles)
        : this.workOrderService.uploadAttachments(recordId, mediaFiles);
    request.subscribe({
      next: (result) => {
        const uploadedNames = result.uploaded.map((attachment) => attachment.fileName);
        this.mediaItems.update((items) =>
          items.filter((item) => {
            const index = uploadedNames.indexOf(item.file.name);
            if (index < 0) return true;
            uploadedNames.splice(index, 1);
            return false;
          }),
        );
        this.savedAttachments.update((items) => [...items, ...result.uploaded]);
        if (result.failed.length > 0) {
          this.setSaving(false);
          this.errorMessage.set(`อัปโหลดไฟล์ไม่สำเร็จ: ${result.failed.join(', ')}`);
          return;
        }
        onSuccess();
      },
      error: (error: HttpErrorResponse) => {
        this.setSaving(false);
        this.errorMessage.set(
          'อัปโหลดไฟล์ไม่สำเร็จ: ' +
            (error.error?.error ?? error.message ?? 'เกิดข้อผิดพลาดในการอัปโหลดไฟล์'),
        );
      },
    });
  }

  private updateWorkCompletion(
    job: ServiceRecord | WorkOrder,
    workLog: string,
    closeJob: boolean,
    changes?: CompletionChanges,
    onSuccess?: () => void,
    gps?: GpsCoordinates | null,
  ): void {
    const label = this.recordLabel(job);
    const request: Observable<ServiceRecord | WorkOrder> = this.isServiceRecord(job)
      ? this.serviceRecordService.update(job.id, {
          assetId: job.assetId,
          recordType: job.recordType,
          serviceDate: job.serviceDate,
          ...(this.recordChanges ?? {}),
          ...(changes?.kind === 'record' ? changes.draft : {}),
          workLog,
          ...(gps ?? {}),
          ...(closeJob ? { isCompleted: true, completedAt: new Date().toISOString() } : {}),
        })
      : this.workOrderService.update(job.id, {
          ...(changes?.kind === 'order' ? changes.draft : {}),
          workLog,
          ...(gps ?? {}),
          ...(closeJob ? { status: 'Completed' as const } : {}),
        });
    request.subscribe({
      next: (updatedJob) => {
        this.record = updatedJob;
        if (this.isServiceRecord(updatedJob)) this.recordUpdated.emit(updatedJob);
        else this.workOrderUpdated.emit(updatedJob);
        this.successMessage.set(
          closeJob ? `ปิดงาน ${label} เรียบร้อยแล้ว` : `บันทึกการปฏิบัติงาน ${label} เรียบร้อยแล้ว`,
        );
        if (this.captureWorkGps) {
          if (!gps) {
            this.locationWarning.set('บันทึกงานแล้ว แต่ไม่สามารถบันทึกพิกัด GPS ปัจจุบันได้');
          } else if (updatedJob.distanceMeters == null) {
            this.locationWarning.set('บันทึกพิกัด GPS แล้ว แต่ไม่สามารถคำนวณระยะจากเครื่องจักรได้');
          }
        }
        this.populateWorkCompletionForm(updatedJob.workLog, this.isCompleted());
        const finish = () => {
          this.setSaving(false);
          onSuccess?.();
        };
        if (!closeJob && this.mediaItems().length > 0) {
          this.uploadMediaFiles(job.id, finish);
        } else {
          finish();
        }
      },
      error: (error: HttpErrorResponse) => {
        this.setSaving(false);
        if (closeJob && (error.status === 401 || error.status === 403)) {
          this.authorizationFailed.emit();
        }
        this.errorMessage.set(
          error.error?.error ??
            (closeJob
              ? `ไม่สามารถปิดงาน ${label} ได้`
              : changes
                ? `ไม่สามารถบันทึกการแก้ไขงาน ${label} ได้`
                : `ไม่สามารถบันทึกการปฏิบัติงาน ${label} ได้`),
        );
      },
    });
  }

  protected isServiceRecord(record: ServiceRecord | WorkOrder): record is ServiceRecord {
    return 'recordType' in record;
  }

  protected isCompleted(): boolean {
    return this.isServiceRecord(this.record)
      ? this.record.isCompleted
      : this.record.status === 'Completed';
  }

  private recordLabel(record: ServiceRecord | WorkOrder): string {
    return this.isServiceRecord(record) ? record.recordType : 'Work Order';
  }

  private setSaving(value: boolean): void {
    this.isSaving.set(value);
    this.savingChange.emit(value);
  }

  private getMachineStatusLabel(status: string): string {
    const statusMap: Record<string, string> = {
      normal: 'ปกติ',
      adjustment: 'มีปรับแต่ง',
      'not-working': 'ใช้งานไม่ได้',
    };
    return statusMap[status] || status;
  }

  private populateWorkCompletionForm(workLog: string, isCompleted: boolean): void {
    const match = /^สถานะเครื่องจักร: (ปกติ|มีปรับแต่ง|ใช้งานไม่ได้)\nรายละเอียดการปฏิบัติงาน: ([\s\S]*)$/.exec(
      workLog,
    );
    const machineStatus =
      match?.[1] === 'มีปรับแต่ง'
        ? 'adjustment'
        : match?.[1] === 'ใช้งานไม่ได้'
          ? 'not-working'
          : 'normal';
    this.workCompletionForm.reset({ workDetails: match ? match[2] : workLog, machineStatus });
    if (isCompleted) this.workCompletionForm.disable();
    else this.workCompletionForm.enable();
  }

  protected onMediaSelected(event: Event): void {
    if (this.isCompleted() || this.isSaving()) return;
    const input = event.target as HTMLInputElement;
    const files = input.files;
    if (!files || files.length === 0) return;
    this.errorMessage.set('');

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const isImage = file.type.startsWith('image/');
      const isVideo = file.type.startsWith('video/');
      if (!isImage && !isVideo) {
        this.errorMessage.set('โปรดเลือกเฉพาะรูปภาพหรือคลิปวิดีโอเท่านั้น');
        continue;
      }
      const reader = new FileReader();
      const recordVersion = this.recordVersion;
      this.pendingMediaReads.update((count) => count + 1);
      reader.onload = (e) => {
        if (this.isCompleted() || this.recordVersion !== recordVersion) return;
        this.mediaItems.update((items) => [
          ...items,
          {
            id: `${Date.now()}-${i}-${Math.random()}`,
            preview: this.sanitizer.bypassSecurityTrustUrl(e.target?.result as string),
            type: isImage ? 'image' : 'video',
            file,
          },
        ]);
      };
      reader.onerror = () => {
        if (this.recordVersion === recordVersion) {
          this.errorMessage.set(`ไม่สามารถอ่านไฟล์ ${file.name} ได้`);
        }
      };
      reader.onloadend = () => this.pendingMediaReads.update((count) => count - 1);
      reader.readAsDataURL(file);
    }
    input.value = '';
  }

  protected removeMedia(id: string): void {
    if (this.isCompleted() || this.isSaving()) return;
    this.mediaItems.update((items) => items.filter((item) => item.id !== id));
  }

  private loadSavedAttachments(recordId: number): void {
    const request: Observable<CompletionAttachment[]> = this.isServiceRecord(this.record)
      ? this.serviceRecordService.getAttachments(recordId)
      : this.workOrderService.getAttachments(recordId);
    this.attachmentRequest = request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (attachments) => this.savedAttachments.set(attachments),
      error: (error: HttpErrorResponse) => {
        this.errorMessage.set(error.error?.error ?? 'ไม่สามารถโหลดไฟล์แนบได้');
      },
    });
  }

  protected getAttachmentPreviewUrl(attachment: CompletionAttachment): string {
    return this.isServiceRecord(this.record)
      ? this.serviceRecordService.getAttachmentDownloadUrl(attachment.id)
      : this.workOrderService.getAttachmentDownloadUrl(attachment.id);
  }

  protected isImageAttachment(attachment: CompletionAttachment): boolean {
    return attachment.fileType.startsWith('image/');
  }

  protected openImagePreview(src: string | SafeUrl, alt: string): void {
    this.previewImage.set({ src, alt });
  }

  protected closeImagePreview(): void {
    this.previewImage.set(null);
  }

  protected isVideoAttachment(attachment: CompletionAttachment): boolean {
    return attachment.fileType.startsWith('video/');
  }

  protected deleteSavedAttachment(attachmentId: number): void {
    if (this.isCompleted() || this.isSaving()) return;
    if (!confirm('ยืนยันการลบไฟล์นี้?')) return;
    const request = this.isServiceRecord(this.record)
      ? this.serviceRecordService.deleteAttachment(attachmentId)
      : this.workOrderService.deleteAttachment(attachmentId);
    request.subscribe({
      next: () => {
        this.savedAttachments.update((items) => items.filter((item) => item.id !== attachmentId));
        this.successMessage.set('ลบไฟล์เรียบร้อยแล้ว');
      },
      error: (error: HttpErrorResponse) => {
        this.errorMessage.set(error.error?.error ?? 'ไม่สามารถลบไฟล์ได้');
      },
    });
  }
}
