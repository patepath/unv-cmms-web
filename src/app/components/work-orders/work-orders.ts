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
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { Asset } from '../../interface';
import { AssetService } from '../../services/asset.service';
import { AuthService } from '../../services/auth.service';
import { WorkOrder, WorkOrderService, WorkOrderStatus, WorkOrderTechnician } from '../../services/work-order.service';
import { WorkCompletion } from '../work-completion/work-completion';

type CalendarView = 'week' | 'month';
type CalendarDay = {
  date: Date;
  key: string;
  number: number;
  isCurrentMonth: boolean;
  isToday: boolean;
};

@Component({
  selector: 'app-work-orders',
  imports: [ReactiveFormsModule, WorkCompletion],
  templateUrl: './work-orders.html',
  styleUrl: './work-orders.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WorkOrders {
  private readonly formBuilder = inject(FormBuilder);
  private readonly workOrderService = inject(WorkOrderService);
  protected readonly auth = inject(AuthService);
  private readonly assetService = inject(AssetService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly today = new Date();
  @ViewChild(WorkCompletion) private workCompletion?: WorkCompletion;
  private assetRequest?: Subscription;
  private technicianRequest?: Subscription;
  private originalAssetId: number | null = null;
  protected originalAssignee = 'Unassigned';
  private formVersion = 0;
  private skipLeaveConfirmation = false;
  private orderRequest?: Subscription;
  protected readonly formPage = this.route.snapshot.data?.['formPage'] === true;

  protected readonly weekdays = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];
  protected readonly technicians = signal<WorkOrderTechnician[]>([]);
  protected readonly isLoadingTechnicians = signal(false);
  protected readonly techniciansError = signal('');
  protected readonly view = signal<CalendarView>(
    this.route.snapshot.queryParamMap.get('view') === 'week' ? 'week' : 'month',
  );
  protected readonly visibleDate = signal(new Date());
  protected readonly selectedDate = signal(this.dateKey(new Date()));
  protected readonly isFormOpen = signal(false);
  protected readonly isLoading = signal(true);
  protected readonly isSaving = signal(false);
  protected readonly isWorking = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly editingOrderId = signal<number | null>(null);
  protected readonly editingOrderCompleted = signal(false);
  protected readonly workOrders = signal<WorkOrder[]>([]);
  protected readonly assets = signal<Asset[]>([]);
  protected readonly isLoadingAssets = signal(false);
  protected readonly assetsError = signal('');
  protected readonly updatingOrderIds = signal<Set<number>>(new Set());

  protected readonly requestForm = this.formBuilder.nonNullable.group({
    title: ['', [Validators.required, Validators.maxLength(80)]],
    details: ['', Validators.maxLength(300)],
    assetId: this.formBuilder.control<number | null>(null),
    date: [this.dateKey(this.today), Validators.required],
    time: ['09:00', Validators.required],
    priority: ['Medium' as WorkOrder['priority'], Validators.required],
    assignee: ['Unassigned', Validators.required],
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

  protected readonly selectedOrders = computed(() =>
    this.ordersForDate(this.selectedDate()).sort((a, b) => a.time.localeCompare(b.time)),
  );
  protected readonly editingOrder = computed(() =>
    this.workOrders().find((order) => order.id === this.editingOrderId()),
  );
  protected readonly editingOrderUpdating = computed(() => {
    const id = this.editingOrderId();
    return id !== null && this.updatingOrderIds().has(id);
  });

  constructor() {
    const date = this.route.snapshot.queryParamMap.get('date');
    if (date && this.validDateKey(date)) {
      this.selectedDate.set(date);
      this.visibleDate.set(this.parseDateKey(date));
    }
    if (this.formPage) {
      this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
        this.view.set(params.get('view') === 'week' ? 'week' : 'month');
        const id = params.get('id');
        if (id !== null && String(this.editingOrderId()) === id && this.isFormOpen()) return;
        this.loadForm();
      });
    } else this.loadWorkOrders();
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
    this.visibleDate.set(new Date());
    this.selectedDate.set(this.dateKey(new Date()));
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
    void this.router.navigate(['/admin/work-order-form'], {
      queryParams: { date, view: this.view() },
    });
  }

  protected editOrderPage(order: WorkOrder, event?: Event): void {
    event?.stopPropagation();
    if (this.updatingOrderIds().has(order.id)) return;
    void this.router.navigate(['/admin/work-order-form'], {
      queryParams: { id: order.id, date: order.scheduledDate, view: this.view() },
    });
  }

  protected editOrder(order: WorkOrder, event?: Event): void {
    event?.stopPropagation();
    if (this.updatingOrderIds().has(order.id)) return;
    this.formVersion++;
    this.editingOrderId.set(order.id);
    this.editingOrderCompleted.set(order.status === 'Completed');
    this.originalAssetId = order.assetId;
    this.originalAssignee = order.assignee;
    this.selectedDate.set(order.scheduledDate);
    this.requestForm.patchValue({
      title: order.title,
      details: order.details ?? '',
      assetId: order.assetId,
      date: order.scheduledDate,
      time: order.time,
      priority: order.priority,
      assignee: order.assignee,
    });
    this.requestForm.markAsPristine();
    if (order.status === 'Completed') this.requestForm.disable();
    else this.requestForm.enable();
    this.isFormOpen.set(true);
    this.loadAssets();
    this.loadTechnicians();
  }

  protected openForm(date = this.selectedDate()): void {
    this.formVersion++;
    this.editingOrderId.set(null);
    this.editingOrderCompleted.set(false);
    this.originalAssetId = null;
    this.originalAssignee = 'Unassigned';
    this.requestForm.enable();
    this.requestForm.reset({
      title: '',
      details: '',
      assetId: null,
      date,
      time: '09:00',
      priority: 'Medium',
      assignee: 'Unassigned',
    });
    this.isFormOpen.set(true);
    this.loadAssets();
    this.loadTechnicians();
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
    ) return;
    this.dismissForm();
  }

  private dismissForm(): void {
    this.formVersion++;
    if (this.formPage) {
      this.navigateToCalendar(true);
      return;
    }
    this.assetRequest?.unsubscribe();
    this.technicianRequest?.unsubscribe();
    this.isFormOpen.set(false);
    this.editingOrderId.set(null);
    this.editingOrderCompleted.set(false);
  }

  public canDeactivate(): boolean {
    if (this.isSaving() || this.isWorking() || this.editingOrderUpdating()) return false;
    if (this.skipLeaveConfirmation) {
      this.skipLeaveConfirmation = false;
      return true;
    }
    if (this.workCompletion?.hasUnsavedChanges()) {
      return confirm('ข้อมูลการปฏิบัติงานหรือไฟล์ที่ยังไม่ได้บันทึกจะหายไป ต้องการดำเนินการต่อหรือไม่?');
    }
    return !this.requestForm.dirty || confirm('ข้อมูลใบสั่งงานที่ยังไม่ได้บันทึกจะหายไป ต้องการดำเนินการต่อหรือไม่?');
  }

  private navigateToCalendar(skipConfirmation = false): void {
    this.skipLeaveConfirmation = skipConfirmation;
    void this.router.navigate(['/admin/work-orders'], {
      queryParams: { date: this.selectedDate(), view: this.view() },
    });
  }

  protected createWorkOrder(): void {
    const editingId = this.editingOrderId();
    if (
      this.editingOrderCompleted() ||
      this.requestForm.invalid ||
      this.isSaving() ||
      this.isWorking() ||
      (editingId !== null && this.updatingOrderIds().has(editingId))
    ) {
      this.requestForm.markAllAsTouched();
      return;
    }

    const value = this.requestForm.getRawValue();
    this.errorMessage.set('');
    const draft = {
      title: value.title.trim(),
      details: value.details.trim(),
      priority: value.priority,
      assignee: value.assignee,
      status:
        this.editingOrderId() === null
          ? value.assignee === 'Unassigned'
            ? ('Open' as const)
            : ('Assigned' as const)
          : (this.workOrders().find((order) => order.id === this.editingOrderId())?.status ??
            ('Open' as const)),
      scheduledDate: value.date,
      time: value.time,
    };
    const changes = {
      ...draft,
      ...(value.assetId !== this.originalAssetId ? { assetId: value.assetId } : {}),
    };
    if (editingId !== null && this.workCompletion?.hasUnsavedChanges()) {
      this.workCompletion.saveWithOrderChanges(changes, () => {
        this.selectedDate.set(value.date);
        this.visibleDate.set(this.parseDateKey(value.date));
        this.dismissForm();
      });
      return;
    }
    this.isSaving.set(true);
    const request =
      editingId === null
        ? this.workOrderService.create({ ...draft, assetId: value.assetId })
        : this.workOrderService.update(editingId, changes);

    request.subscribe({
      next: (workOrder) => {
        this.workOrders.update((orders) => [
          ...orders.filter((current) => current.id !== workOrder.id),
          this.normalizeWorkOrder(workOrder),
        ]);
        this.selectedDate.set(value.date);
        this.visibleDate.set(this.parseDateKey(value.date));
        this.isSaving.set(false);
        if (editingId === null) {
          this.editOrder(this.normalizeWorkOrder(workOrder));
          if (this.formPage) {
            void this.router.navigate(['/admin/work-order-form'], {
              queryParams: { id: workOrder.id, date: value.date, view: this.view() },
              replaceUrl: true,
            });
          }
        }
        else this.dismissForm();
      },
      error: (error: HttpErrorResponse) => {
        this.errorMessage.set(error.error?.error ?? 'ไม่สามารถบันทึกใบสั่งงานได้');
        this.isSaving.set(false);
      },
    });
  }

  protected selectedAssetMissing(): boolean {
    const id = this.requestForm.controls.assetId.value;
    return id !== null && !this.assets().some((asset) => asset.id === id);
  }

  protected technicianValue(technician: WorkOrderTechnician): string {
    return `@${technician.username}`;
  }

  protected originalAssigneeMissing(): boolean {
    return this.originalAssignee !== 'Unassigned' &&
      !this.technicians().some((technician) => this.technicianValue(technician) === this.originalAssignee);
  }

  protected loadTechnicians(): void {
    this.technicianRequest?.unsubscribe();
    this.technicians.set([]);
    this.techniciansError.set('');
    this.isLoadingTechnicians.set(true);
    this.technicianRequest = this.workOrderService.getTechnicians()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (technicians) => {
          this.technicians.set(technicians);
          this.isLoadingTechnicians.set(false);
        },
        error: (error: HttpErrorResponse) => {
          this.techniciansError.set(error.error?.error ?? 'ไม่สามารถโหลดรายชื่อช่างเทคนิคได้');
          this.isLoadingTechnicians.set(false);
        },
      });
  }

  protected loadAssets(): void {
    this.assetRequest?.unsubscribe();
    this.assets.set([]);
    this.assetsError.set('');
    this.isLoadingAssets.set(true);
    this.assetRequest = this.assetService
      .retrieveAssets()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (assets) => {
          this.assets.set(assets);
          this.isLoadingAssets.set(false);
        },
        error: (error: HttpErrorResponse) => {
          this.assetsError.set(error.error?.error ?? 'ไม่สามารถโหลดรายการเครื่องจักรได้');
          this.isLoadingAssets.set(false);
        },
      });
  }

  protected ordersForDate(date: string): WorkOrder[] {
    return this.workOrders().filter((workOrder) => workOrder.scheduledDate === date);
  }

  protected selectedDateLabel(): string {
    return new Intl.DateTimeFormat('th-TH', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(this.parseDateKey(this.selectedDate()));
  }

  protected advanceStatus(order: WorkOrder, event?: Event): void {
    event?.stopPropagation();
    if (order.status !== 'Open' && order.status !== 'Assigned') return;
    const status: WorkOrderStatus = order.status === 'Open' ? 'Assigned' : 'In progress';
    this.updateStatus(order, status);
  }

  protected closeOrder(order: WorkOrder, event?: Event, fromForm = false): void {
    event?.stopPropagation();
    if (
      this.auth.currentUser()?.role !== 'Administrator' ||
      !this.auth.currentUser()?.isActive ||
      order.status === 'Completed' ||
      this.isSaving() ||
      this.isWorking() ||
      this.updatingOrderIds().has(order.id)
    ) return;
    const message = fromForm && (this.requestForm.dirty || this.workCompletion?.hasUnsavedChanges())
      ? 'ยืนยันการปิดงาน Work Order? การแก้ไขที่ยังไม่บันทึกจะสูญหาย'
      : 'ยืนยันการปิดงาน Work Order?';
    if (!confirm(message)) return;
    const formVersion = this.formVersion;
    this.updateStatus(order, 'Completed', () => {
      if (fromForm && this.formVersion === formVersion) this.dismissForm();
    });
  }

  protected onWorkOrderUpdated(order: WorkOrder): void {
    this.workOrders.update((orders) =>
      orders.map((current) =>
        current.id === order.id ? this.normalizeWorkOrder(order) : current,
      ),
    );
    this.originalAssetId = order.assetId;
    this.originalAssignee = order.assignee;
    this.editingOrderCompleted.set(order.status === 'Completed');
    this.requestForm.markAsPristine();
  }

  private updateStatus(order: WorkOrder, status: WorkOrderStatus, onSuccess?: () => void): void {
    if (this.updatingOrderIds().has(order.id)) return;
    this.updatingOrderIds.update((ids) => new Set(ids).add(order.id));
    this.errorMessage.set('');
    this.workOrderService.update(order.id, { status }).subscribe({
      next: (updatedOrder) => {
        this.workOrders.update((orders) =>
          orders.map((current) =>
            current.id === updatedOrder.id ? this.normalizeWorkOrder(updatedOrder) : current,
          ),
        );
        this.updatingOrderIds.update((ids) => {
          const next = new Set(ids);
          next.delete(order.id);
          return next;
        });
        onSuccess?.();
      },
      error: (error: HttpErrorResponse) => {
        this.updatingOrderIds.update((ids) => {
          const next = new Set(ids);
          next.delete(order.id);
          return next;
        });
        this.errorMessage.set(error.error?.error ?? 'ไม่สามารถอัปเดตสถานะได้');
        if (error.status === 401 || error.status === 403) this.auth.refresh();
      },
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

  private loadWorkOrders(): void {
    this.isLoading.set(true);
    this.errorMessage.set('');
    this.workOrderService.get().subscribe({
      next: (workOrders) => {
        const normalizedOrders = workOrders.map((workOrder) => this.normalizeWorkOrder(workOrder));
        this.workOrders.set(normalizedOrders);
        const nearestOrder = this.nearestWorkOrder(normalizedOrders);
        if (nearestOrder && !this.validDateKey(this.route.snapshot.queryParamMap.get('date') ?? '')) {
          const date = this.parseDateKey(nearestOrder.scheduledDate);
          this.visibleDate.set(date);
          this.selectedDate.set(nearestOrder.scheduledDate);
        }
        this.isLoading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.errorMessage.set(error.error?.error ?? 'ไม่สามารถโหลดใบสั่งงานได้');
        this.isLoading.set(false);
      },
    });
  }

  private nearestWorkOrder(workOrders: WorkOrder[]): WorkOrder | undefined {
    const todayKey = this.dateKey(new Date());
    const sorted = [...workOrders].sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
    return sorted.find((workOrder) => workOrder.scheduledDate >= todayKey) ?? sorted.at(-1);
  }

  private normalizeWorkOrder(workOrder: WorkOrder): WorkOrder {
    return { ...workOrder, scheduledDate: workOrder.scheduledDate.slice(0, 10) };
  }

  private validDateKey(value: string): boolean {
    return /^\d{4}-\d{2}-\d{2}$/.test(value) && this.dateKey(this.parseDateKey(value)) === value;
  }

  private loadForm(): void {
    this.orderRequest?.unsubscribe();
    this.isFormOpen.set(false);
    this.editingOrderId.set(null);
    this.workOrders.set([]);
    this.errorMessage.set('');
    const date = this.route.snapshot.queryParamMap.get('date');
    if (date && this.validDateKey(date)) {
      this.selectedDate.set(date);
      this.visibleDate.set(this.parseDateKey(date));
    }
    const rawId = this.route.snapshot.queryParamMap.get('id');
    if (rawId === null) {
      this.openForm();
      this.isLoading.set(false);
      return;
    }
    const id = Number(rawId);
    if (!/^\d+$/.test(rawId) || !Number.isSafeInteger(id) || id <= 0) {
      this.errorMessage.set('รหัส Work Order ไม่ถูกต้อง');
      this.isLoading.set(false);
      return;
    }
    this.isLoading.set(true);
    this.orderRequest = this.workOrderService.getById(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (order) => {
        const normalized = this.normalizeWorkOrder(order);
        this.workOrders.set([normalized]);
        this.editOrder(normalized);
        this.isLoading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.errorMessage.set(error.status === 404 ? 'ไม่พบ Work Order' :
          (error.error?.error ?? 'ไม่สามารถโหลดใบสั่งงานได้'));
        this.isLoading.set(false);
      },
    });
  }

  private dateKey(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
      date.getDate(),
    ).padStart(2, '0')}`;
  }

  private parseDateKey(value: string): Date {
    const [year, month, day] = value.split('-').map(Number);
    return new Date(year, month - 1, day);
  }
}
