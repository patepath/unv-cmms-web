import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, ViewChild, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Asset } from '../../interface';
import { AssetService } from '../../services/asset.service';
import { AuthService } from '../../services/auth.service';
import {
  WORK_ORDER_TECHNICIANS,
  WorkOrder,
  WorkOrderService,
  WorkOrderStatus,
} from '../../services/work-order.service';
import { WorkCompletion } from '../work-completion/work-completion';
import { Subscription } from 'rxjs';

@Component({
  selector: 'app-workorder-phone-form',
  imports: [ReactiveFormsModule, WorkCompletion, RouterLink],
  templateUrl: './workorder-phone-form.html',
  styleUrl: './workorder-phone-form.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WorkorderPhoneForm {
  private readonly route = inject(ActivatedRoute);
  protected readonly router = inject(Router);
  protected readonly auth = inject(AuthService);
  private readonly formBuilder = inject(FormBuilder);
  private readonly assetService = inject(AssetService);
  private readonly workOrderService = inject(WorkOrderService);
  private readonly destroyRef = inject(DestroyRef);
  private orderAssetRequest?: Subscription;
  @ViewChild(WorkCompletion) private workCompletion?: WorkCompletion;

  protected readonly technicians = WORK_ORDER_TECHNICIANS;
  protected readonly selectedDate = signal(this.localDate(new Date()));
  protected readonly asset = signal<Asset | null>(null);
  protected readonly orders = signal<WorkOrder[]>([]);
  protected readonly selectedOrder = signal<WorkOrder | null>(null);
  protected readonly orderGpsAsset = signal<Asset | null>(null);
  protected readonly orderGpsAssetError = signal('');
  protected readonly view = signal<'list' | 'create' | 'order'>('list');
  protected readonly isLoading = signal(true);
  protected readonly isSaving = signal(false);
  protected readonly isWorking = signal(false);
  protected readonly loadFailed = signal(false);
  protected readonly errorMessage = signal('');

  protected readonly form = this.formBuilder.nonNullable.group({
    title: ['', [Validators.required, Validators.maxLength(80)]],
    details: ['', Validators.maxLength(300)],
    date: [this.localDate(new Date()), Validators.required],
    time: ['09:00', Validators.required],
    priority: ['Medium' as WorkOrder['priority'], Validators.required],
    assignee: ['Unassigned', Validators.required],
  });

  constructor() {
    const equipmentCode =
      this.route.snapshot.queryParamMap.get('equipmentCode')?.trim() ??
      this.route.snapshot.paramMap.get('equipmentCode')?.trim() ??
      '';
    if (!equipmentCode) {
      this.errorMessage.set('ไม่พบรหัสเครื่องจักร');
      this.isLoading.set(false);
      return;
    }
    this.loadAsset(equipmentCode);
  }

  protected ordersForSelectedDate(): WorkOrder[] {
    return this.orders().filter((order) => order.scheduledDate.slice(0, 10) === this.selectedDate());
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
    this.showList();
    if (!input.value) this.errorMessage.set('กรุณาเลือกวันที่ทำงาน');
  }

  protected createNew(): void {
    this.errorMessage.set('');
    this.form.reset({
      title: '',
      details: '',
      date: this.selectedDate(),
      time: '09:00',
      priority: 'Medium',
      assignee: 'Unassigned',
    });
    this.view.set('create');
  }

  protected save(): void {
    const asset = this.asset();
    if (!asset || this.form.invalid || this.isSaving()) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    if (!value.title.trim()) {
      this.errorMessage.set('กรุณาระบุหัวข้องาน');
      return;
    }
    this.isSaving.set(true);
    this.errorMessage.set('');
    this.workOrderService
      .create({
        title: value.title.trim(),
        assetId: asset.id,
        details: value.details.trim(),
        scheduledDate: value.date,
        time: value.time,
        priority: value.priority,
        assignee: value.assignee,
        status: value.assignee === 'Unassigned' ? 'Open' : 'Assigned',
      })
      .subscribe({
        next: (order) => {
          this.isSaving.set(false);
          this.orders.update((orders) => [...orders, order]);
          this.selectedOrder.set(order);
          this.loadOrderGpsAsset(order);
          this.view.set('order');
        },
        error: (error: HttpErrorResponse) => {
          this.isSaving.set(false);
          this.errorMessage.set(error.error?.error ?? 'ไม่สามารถบันทึกใบสั่งงานได้');
        },
      });
  }

  protected selectOrder(order: WorkOrder): void {
    this.selectedOrder.set(order);
    this.loadOrderGpsAsset(order);
    this.view.set('order');
  }

  protected onOrderUpdated(order: WorkOrder): void {
    this.orders.update((orders) =>
      orders.map((current) => (current.id === order.id ? order : current)),
    );
    this.selectedOrder.set(order);
  }

  protected showList(): void {
    this.errorMessage.set('');
    this.orderAssetRequest?.unsubscribe();
    this.orderGpsAsset.set(null);
    this.orderGpsAssetError.set('');
    this.selectedOrder.set(null);
    this.view.set('list');
  }

  protected cancel(): void {
    const equipmentCode = this.asset()?.equipment_code;
    void this.router.navigate(equipmentCode ? ['/equipment', equipmentCode] : ['/equipment']);
  }

  protected buildingLabel(asset: Asset): string {
    return (
      asset.buildings.map((building) => `${building.code} - ${building.name}`).join(', ') || '-'
    );
  }

  protected statusLabel(status: WorkOrderStatus): string {
    const labels: Record<WorkOrderStatus, string> = {
      Open: 'เปิดงาน',
      Assigned: 'มอบหมายแล้ว',
      'In progress': 'กำลังดำเนินการ',
      Completed: 'ปิดงานแล้ว',
    };
    return labels[status];
  }

  private loadOrderGpsAsset(order: WorkOrder): void {
    this.orderAssetRequest?.unsubscribe();
    this.orderGpsAsset.set(null);
    this.orderGpsAssetError.set('');
    if (order.assetId == null) return;
    const currentAsset = this.asset();
    if (currentAsset?.id === order.assetId) {
      this.orderGpsAsset.set(currentAsset);
      return;
    }
    this.orderAssetRequest = this.assetService.get(order.assetId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (asset) => this.orderGpsAsset.set(asset),
        error: (error: HttpErrorResponse) => {
          this.orderGpsAssetError.set(error.error?.error ?? 'ไม่สามารถโหลดพิกัดเครื่องจักรของใบสั่งงานได้');
        },
      });
  }

  private loadAsset(equipmentCode: string): void {
    this.assetService.getByEquipmentCode(equipmentCode).subscribe({
      next: (asset) => {
        this.asset.set(asset);
        this.workOrderService.get().subscribe({
          next: (orders) => {
            this.orders.set(orders);
            this.isLoading.set(false);
          },
          error: (error: HttpErrorResponse) => {
            this.loadFailed.set(true);
            this.errorMessage.set(error.error?.error ?? 'ไม่สามารถโหลดใบสั่งงานได้');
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
}
