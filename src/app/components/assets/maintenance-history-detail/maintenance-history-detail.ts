import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  OnInit,
  inject,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { Observable, Subscription } from 'rxjs';
import { ServiceRecord } from '../../../interface';
import { AssetService } from '../../../services/asset.service';
import { Attachment, ServiceRecordService } from '../../../services/service-record.service';
import { WorkOrder, WorkOrderService } from '../../../services/work-order.service';
import { ImageLightbox } from '../../image-lightbox/image-lightbox';

type HistoryType = 'OM' | 'PM' | 'Work Order';
type HistoryAttachment = Omit<Attachment, 'serviceRecordId'>;

@Component({
  selector: 'app-maintenance-history-detail',
  imports: [DatePipe, ImageLightbox],
  templateUrl: './maintenance-history-detail.html',
  styleUrl: './maintenance-history-detail.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MaintenanceHistoryDetail implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly service = inject(ServiceRecordService);
  private readonly workOrderService = inject(WorkOrderService);
  private readonly assetService = inject(AssetService);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);
  private recordRequest?: Subscription;
  private attachmentRequest?: Subscription;
  private assetRequest?: Subscription;

  protected readonly historyType: HistoryType = this.getHistoryType();
  protected record: ServiceRecord | WorkOrder | null = null;
  protected attachments: HistoryAttachment[] = [];
  protected readonly failedPreviews = new Set<number>();
  protected previewImage: { src: string; alt: string } | null = null;
  protected isLoading = true;
  protected isLoadingAttachments = false;
  protected isLoadingAsset = false;
  protected recordError = '';
  protected attachmentError = '';
  protected assetError = '';
  protected equipmentCode = '';
  protected closeMessage = '';

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.recordRequest?.unsubscribe();
      this.attachmentRequest?.unsubscribe();
      this.assetRequest?.unsubscribe();
      this.record = null;
      this.attachments = [];
      this.previewImage = null;
      this.failedPreviews.clear();
      this.recordError = '';
      this.attachmentError = '';
      this.assetError = '';
      this.equipmentCode = '';
      this.isLoadingAttachments = false;
      this.isLoadingAsset = false;
      const rawId = params.get('id') ?? '';
      const id = Number(rawId);
      if (!/^\d+$/.test(rawId) || !Number.isSafeInteger(id) || id <= 0) {
        this.isLoading = false;
        this.recordError = `รหัสประวัติ ${this.historyType} ไม่ถูกต้อง`;
        this.changeDetector.markForCheck();
        return;
      }

      this.isLoading = true;
      const request: Observable<ServiceRecord | WorkOrder> =
        this.historyType === 'Work Order'
          ? this.workOrderService.getById(id)
          : this.service.getById(id);
      this.recordRequest = request
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (record) => {
            this.isLoading = false;
            if (
              this.historyType !== 'Work Order' &&
              (!('recordType' in record) || record.recordType !== this.historyType)
            ) {
              this.recordError = `ไม่พบประวัติ ${this.historyType}`;
            } else {
              this.record = record;
              this.loadAttachments();
              this.loadEquipmentCode();
            }
            this.changeDetector.markForCheck();
          },
          error: (error: HttpErrorResponse) => {
            this.isLoading = false;
            this.recordError =
              error.status === 404
                ? `ไม่พบประวัติ ${this.historyType}`
                : (error.error?.error ?? `ไม่สามารถโหลดประวัติ ${this.historyType} ได้`);
            this.changeDetector.markForCheck();
          },
        });
    });
  }

  private getHistoryType(): HistoryType {
    const type = this.route.snapshot.data['historyType'];
    if (type === 'OM' || type === 'PM' || type === 'Work Order') return type;
    throw new Error('Invalid history type in route configuration');
  }

  protected isWorkOrder(record: ServiceRecord | WorkOrder): record is WorkOrder {
    return 'scheduledDate' in record;
  }

  protected loadEquipmentCode(): void {
    if (!this.record) return;
    this.assetRequest?.unsubscribe();
    this.equipmentCode = '';
    this.assetError = '';
    const assetId = this.record.assetId;
    if (assetId === null && this.isWorkOrder(this.record)) {
      this.equipmentCode = 'ไม่ได้ระบุเครื่องจักร';
      this.isLoadingAsset = false;
      return;
    }
    if (assetId === null || !Number.isSafeInteger(assetId) || assetId <= 0) {
      this.isLoadingAsset = false;
      this.assetError = 'รหัสอ้างอิงเครื่องจักรไม่ถูกต้อง';
      return;
    }

    this.isLoadingAsset = true;
    this.assetRequest = this.assetService
      .get(assetId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (asset) => {
          this.isLoadingAsset = false;
          if (!asset.equipment_code?.trim()) {
            this.assetError = 'ไม่พบรหัสเครื่องจักรในข้อมูลเครื่องจักร';
          } else {
            this.equipmentCode = asset.equipment_code;
          }
          this.changeDetector.markForCheck();
        },
        error: (error: HttpErrorResponse) => {
          this.isLoadingAsset = false;
          this.assetError =
            error.status === 404 ? 'ไม่พบข้อมูลเครื่องจักร' : 'ไม่สามารถโหลดรหัสเครื่องจักรได้';
          this.changeDetector.markForCheck();
        },
      });
  }

  protected loadAttachments(): void {
    if (!this.record) return;
    this.attachmentRequest?.unsubscribe();
    this.attachments = [];
    this.failedPreviews.clear();
    this.attachmentError = '';
    this.isLoadingAttachments = true;
    const request: Observable<HistoryAttachment[]> =
      this.historyType === 'Work Order'
        ? this.workOrderService.getAttachments(this.record.id)
        : this.service.getAttachments(this.record.id);
    this.attachmentRequest = request
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (attachments) => {
          this.attachments = attachments;
          this.isLoadingAttachments = false;
          this.changeDetector.markForCheck();
        },
        error: (error: HttpErrorResponse) => {
          this.attachmentError = error.error?.error ?? 'ไม่สามารถโหลดไฟล์แนบได้';
          this.isLoadingAttachments = false;
          this.changeDetector.markForCheck();
        },
      });
  }

  protected attachmentUrl(id: number): string {
    return this.historyType === 'Work Order'
      ? this.workOrderService.getAttachmentDownloadUrl(id)
      : this.service.getAttachmentDownloadUrl(id);
  }

  protected previewFailed(id: number): void {
    this.failedPreviews.add(id);
  }

  protected closePage(): void {
    window.close();
    this.closeMessage = 'หากแท็บยังไม่ปิด กรุณาปิดแท็บนี้ด้วยเบราว์เซอร์';
  }
}
