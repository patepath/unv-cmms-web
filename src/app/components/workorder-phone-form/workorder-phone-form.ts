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
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Asset, GpsCoordinates } from '../../interface';
import { AssetService } from '../../services/asset.service';
import { AuthService } from '../../services/auth.service';
import {
  WORK_ORDER_TECHNICIANS,
  WorkOrder,
  WorkOrderService,
  WorkOrderStatus,
} from '../../services/work-order.service';
import { WorkCompletion } from '../work-completion/work-completion';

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
  @ViewChild(WorkCompletion) private workCompletion?: WorkCompletion;

  protected readonly technicians = WORK_ORDER_TECHNICIANS;
  protected readonly selectedDate = signal(this.localDate(new Date()));
  protected readonly asset = signal<Asset | null>(null);
  protected readonly orders = signal<WorkOrder[]>([]);
  protected readonly selectedOrder = signal<WorkOrder | null>(null);
  protected readonly view = signal<'list' | 'create' | 'order'>('list');
  protected readonly isLoading = signal(true);
  protected readonly isSaving = signal(false);
  protected readonly isWorking = signal(false);
  protected readonly loadFailed = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly workGps = signal<GpsCoordinates | null>(null);
  protected readonly isLocating = signal(false);
  protected readonly gpsError = signal('');
  protected readonly distanceFromAsset = computed(() => {
    const gps = this.workGps();
    const asset = this.asset();
    const latitude = asset?.latitude;
    const longitude = asset?.longitude;
    if (
      !gps ||
      latitude == null ||
      longitude == null ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      Math.abs(latitude) > 90 ||
      Math.abs(longitude) > 180
    ) {
      return null;
    }

    const radians = Math.PI / 180;
    const latitudeDifference = (gps.latitude - latitude) * radians;
    const longitudeDifference = (gps.longitude - longitude) * radians;
    const a =
      Math.sin(latitudeDifference / 2) ** 2 +
      Math.cos(latitude * radians) *
        Math.cos(gps.latitude * radians) *
        Math.sin(longitudeDifference / 2) ** 2;
    return 2 * 6371000 * Math.asin(Math.sqrt(Math.min(1, a)));
  });
  private gpsRequestSequence = 0;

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
    this.loadWorkGps();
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

  private loadWorkGps(): void {
    const sequence = ++this.gpsRequestSequence;
    this.workGps.set(null);
    this.gpsError.set('');
    if (!navigator.geolocation) {
      this.gpsError.set('อุปกรณ์ไม่รองรับ GPS หรือเบราว์เซอร์ไม่อนุญาตให้เข้าถึงตำแหน่ง');
      this.isLocating.set(false);
      return;
    }

    this.isLocating.set(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (
          sequence !== this.gpsRequestSequence ||
          this.view() !== 'create' ||
          this.destroyRef.destroyed
        ) return;
        if (
          !Number.isFinite(position.coords.latitude) ||
          !Number.isFinite(position.coords.longitude) ||
          Math.abs(position.coords.latitude) > 90 ||
          Math.abs(position.coords.longitude) > 180
        ) {
          this.gpsError.set('พิกัด GPS ที่ได้รับไม่ถูกต้อง');
          this.isLocating.set(false);
          return;
        }
        this.workGps.set({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
        this.isLocating.set(false);
      },
      (error) => {
        if (
          sequence !== this.gpsRequestSequence ||
          this.view() !== 'create' ||
          this.destroyRef.destroyed
        ) return;
        const messages: Record<number, string> = {
          1: 'ผู้ใช้ไม่อนุญาตการเข้าถึงตำแหน่ง',
          2: 'ไม่สามารถระบุตำแหน่งได้',
          3: 'ขอพิกัดใช้เวลานานเกินไป',
        };
        this.gpsError.set(messages[error.code] ?? 'ไม่สามารถรับพิกัด GPS ได้');
        this.isLocating.set(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    );
  }

  private localDate(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
      date.getDate(),
    ).padStart(2, '0')}`;
  }
}
