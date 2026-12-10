import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { forkJoin, Subscription } from 'rxjs';
import { Asset, Category, ServiceRecord } from '../../interface';
import { AssetService } from '../../services/asset.service';
import { CategoryService } from '../../services/category.service';
import { ServiceRecordService } from '../../services/service-record.service';
import { WorkOrder, WorkOrderService } from '../../services/work-order.service';

type ChartSlice = {
  label: string;
  count: number;
  percentage: number;
  color: string;
  dashArray: string;
  dashOffset: number;
};

type JobStatus = 'open' | 'inProgress' | 'closed';

type OverviewData = {
  openOrders: number;
  completedPercentage: number | null;
  statusSlices: ChartSlice[];
  unknownStatuses: number;
  totalAssets: number;
  activeAssets: number;
  yearToDate: number;
  invalidYearDates: number;
  categoryJobs: { key: string; id: number | null; label: string; count: number }[];
  categoryTotal: number;
  categoryAxisMax: number;
  categoryTicks: number[];
  missingAssetJobs: number;
  missingCategoryJobs: number;
  trendTotal: number;
  daily: { label: string; count: number; x: number; y: number }[];
  trendLabels: { label: string; count: number | null }[];
  trendTicks: number[];
  linePoints: string;
  areaPoints: string;
};

@Component({
  selector: 'app-overview',
  imports: [],
  templateUrl: './overview.html',
  styleUrl: './overview.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Overview {
  private readonly assetService = inject(AssetService);
  private readonly categoryService = inject(CategoryService);
  private readonly serviceRecordService = inject(ServiceRecordService);
  private readonly workOrderService = inject(WorkOrderService);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;
  private refreshTimer?: ReturnType<typeof setTimeout>;

  protected readonly data = signal<OverviewData | null>(null);
  protected readonly loading = signal(true);
  protected readonly errorMessage = signal('');

  constructor() {
    this.load();
    this.scheduleDailyRefresh();
    this.destroyRef.onDestroy(() => clearTimeout(this.refreshTimer));
  }

  private scheduleDailyRefresh(): void {
    const now = new Date();
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    this.refreshTimer = setTimeout(() => {
      this.load();
      this.scheduleDailyRefresh();
    }, tomorrow.getTime() - now.getTime());
  }

  protected load(): void {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.errorMessage.set('');
    this.data.set(null);
    this.request = forkJoin({
      orders: this.workOrderService.get(),
      assets: this.assetService.retrieveAssets(),
      categories: this.categoryService.get(),
      om: this.serviceRecordService.get('OM'),
      pm: this.serviceRecordService.get('PM'),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ orders, assets, categories, om, pm }) => {
          this.data.set(this.buildOverview(orders, assets, categories, [...om, ...pm], new Date()));
          this.loading.set(false);
        },
        error: (error: HttpErrorResponse) => {
          this.errorMessage.set(
            error.error?.error ?? 'ไม่สามารถโหลดข้อมูลภาพรวมได้ กรุณาลองอีกครั้ง',
          );
          this.loading.set(false);
        },
      });
  }

  private buildOverview(
    orders: WorkOrder[],
    assets: Asset[],
    categories: Category[],
    records: ServiceRecord[],
    now: Date,
  ): OverviewData {
    const openOrders = orders.filter((order) => order.status !== 'Completed');
    const activeAssets = assets.filter(
      (asset) => asset.status?.trim().toUpperCase() === 'ACTIVE',
    ).length;
    const yearStart = new Date(now.getFullYear(), 0, 1);
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const dailyCounts = new Map<number, number>();
    const assetsById = new Map(assets.map((asset) => [asset.id, asset]));
    const categoryJobs: OverviewData['categoryJobs'] = categories.map((category) => ({
      key: `category-${category.id}`,
      id: category.id,
      label: category.name?.trim() || `หมวดหมู่ #${category.id}`,
      count: 0,
    }));
    const categoryById = new Map(categoryJobs.map((category) => [category.id, category]));
    const uncategorized = {
      key: 'uncategorized',
      id: null,
      label: 'ไม่ระบุหมวดหมู่',
      count: 0,
    };
    let missingAssetJobs = 0;
    let missingCategoryJobs = 0;
    let yearToDate = 0;
    let invalidYearDates = 0;
    let unknownStatuses = 0;
    const statusCounts: Record<JobStatus, number> = { open: 0, inProgress: 0, closed: 0 };
    const addScheduled = (date: Date | null, assetId: number | null, status: JobStatus | null) => {
      if (!date) {
        invalidYearDates++;
        return;
      }
      if (date >= yearStart && date < tomorrow) {
        yearToDate++;
        if (status === null) unknownStatuses++;
        else statusCounts[status]++;
        const asset = assetId == null ? undefined : assetsById.get(assetId);
        if (!asset) {
          missingAssetJobs++;
        } else if (asset.category_id == null) {
          uncategorized.count++;
        } else {
          const category = categoryById.get(asset.category_id);
          if (category) category.count++;
          else missingCategoryJobs++;
        }
        const day = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
        dailyCounts.set(day, (dailyCounts.get(day) ?? 0) + 1);
      }
    };
    for (const order of orders) {
      addScheduled(
        this.workOrderDate(order.scheduledDate),
        order.assetId,
        this.orderStatus(order.status),
      );
    }
    for (const record of records) {
      const date = new Date(record.serviceDate);
      const status = record.isCompleted ? 'closed' : record.workLog?.trim() ? 'inProgress' : 'open';
      addScheduled(Number.isNaN(date.getTime()) ? null : date, record.assetId, status);
    }
    const statuses: { label: string; status: JobStatus; color: string }[] = [
      { label: 'เปิดงาน', status: 'open', color: '#d9a52d' },
      { label: 'กำลังดำเนินการ', status: 'inProgress', color: '#fa4616' },
      { label: 'ปิดงาน', status: 'closed', color: '#4a7739' },
    ];
    let offset = 0;
    const statusSlices = statuses.map(({ label, status, color }) => {
      const count = statusCounts[status];
      const percentage = yearToDate ? (count / yearToDate) * 100 : 0;
      const slice = {
        label,
        count,
        percentage,
        color,
        dashArray: `${percentage} ${100 - percentage}`,
        dashOffset: -offset,
      };
      offset += percentage;
      return slice;
    });
    if (uncategorized.count > 0) categoryJobs.push(uncategorized);
    if (missingAssetJobs > 0) {
      categoryJobs.push({
        key: 'missing-asset',
        id: null,
        label: 'ไม่พบเครื่องจักร',
        count: missingAssetJobs,
      });
    }
    if (missingCategoryJobs > 0) {
      categoryJobs.push({
        key: 'missing-category',
        id: null,
        label: 'ไม่พบหมวดหมู่',
        count: missingCategoryJobs,
      });
    }
    const categoryTotal = categoryJobs.reduce((total, category) => total + category.count, 0);
    const categoryStep = Math.max(
      1,
      Math.ceil(categoryJobs.reduce((max, category) => Math.max(max, category.count), 0) / 4),
    );
    const categoryAxisMax = categoryStep * 4;
    const formatter = new Intl.DateTimeFormat('th-TH', {
      day: 'numeric',
      month: 'short',
      year: '2-digit',
    });
    const days: { label: string; count: number }[] = [];
    let trendTotal = 0;
    for (let day = 0; ; day++) {
      const date = new Date(yearStart.getFullYear(), 0, 1 + day);
      if (date >= tomorrow) break;
      trendTotal += dailyCounts.get(date.getTime()) ?? 0;
      days.push({ label: formatter.format(date), count: trendTotal });
    }
    const trendStep = Math.max(1, Math.ceil(trendTotal / 4));
    const trendAxisMax = trendStep * 4;
    const calendarDayCount =
      (Date.UTC(now.getFullYear() + 1, 0, 1) - Date.UTC(now.getFullYear(), 0, 1)) /
      86_400_000;
    const daily = days.map((day, index) => ({
      ...day,
      x: 5 + (index * 690) / (calendarDayCount - 1),
      y: 190 - (day.count / trendAxisMax) * 170,
    }));
    const trendLabels = Array.from({ length: 5 }, (_, index) => {
      const dayIndex = Math.round((index * (calendarDayCount - 1)) / 4);
      return {
        label: formatter.format(new Date(yearStart.getFullYear(), 0, 1 + dayIndex)),
        count: days[dayIndex]?.count ?? null,
      };
    });
    const linePoints = daily.map((point) => `${point.x},${point.y}`).join(' ');
    const lastPoint = daily.at(-1);
    return {
      openOrders: openOrders.length,
      completedPercentage: yearToDate ? (statusCounts.closed / yearToDate) * 100 : null,
      statusSlices,
      unknownStatuses,
      totalAssets: assets.length,
      activeAssets,
      yearToDate,
      invalidYearDates,
      categoryJobs,
      categoryTotal,
      categoryAxisMax,
      categoryTicks: [4, 3, 2, 1, 0].map((tick) => tick * categoryStep),
      missingAssetJobs,
      missingCategoryJobs,
      trendTotal,
      daily,
      trendLabels,
      trendTicks: [4, 3, 2, 1, 0].map((tick) => tick * trendStep),
      linePoints,
      areaPoints:
        daily.length < 2 || !lastPoint ? '' : `${linePoints} ${lastPoint.x},190 5,190`,
    };
  }

  private orderStatus(status: WorkOrder['status']): JobStatus | null {
    switch (status) {
      case 'Open':
        return 'open';
      case 'Assigned':
      case 'In progress':
        return 'inProgress';
      case 'Completed':
        return 'closed';
      default:
        return null;
    }
  }

  private workOrderDate(value: string): Date | null {
    const match = /^(\d{4})-(\d{2})-(\d{2})(?:$|T)/.exec(value);
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]) - 1;
    const day = Number(match[3]);
    const date = new Date(year, month, day);
    return date.getFullYear() === year && date.getMonth() === month && date.getDate() === day
      ? date
      : null;
  }

  protected percent(value: number): string {
    return new Intl.NumberFormat('th-TH', { maximumFractionDigits: 1 }).format(value);
  }
}
