import { HttpErrorResponse } from '@angular/common/http';
import {
  AfterViewInit,
  ChangeDetectorRef,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnDestroy,
  OnInit,
  inject,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Building, DataTable } from '../../interface';
import { BuildingService } from '../../services/building.service';

interface BuildingTable {
  clear(): BuildingTable;
  rows: { add(rows: string[][]): BuildingTable };
  draw(resetPaging?: boolean | 'page'): BuildingTable;
  destroy(): void;
  page(): number;
  page(page: number): BuildingTable;
  on(event: string, callback: () => void): void;
  on(event: string, selector: string, callback: (event: Event) => void): void;
  row(element: EventTarget | null): { index(): number | undefined };
}

declare const $: {
  (selector: string): { DataTable(options?: object): BuildingTable };
  fn: { dataTable: { render: { text(): unknown } } };
};

@Component({
  selector: 'app-building-information',
  imports: [RouterLink],
  templateUrl: './building-information.html',
  styleUrl: './building-information.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BuildingInformation implements OnInit, AfterViewInit, OnDestroy {
  private readonly destroyRef = inject(DestroyRef);
  private table?: BuildingTable;
  private deletingId: number | null = null;
  private requestedPage = 0;
  private hasLoadedBuildings = false;
  private restorePage = true;
  public errorMessage = '';
  public buildings: Building[] = [];
  public readonly dataTable: DataTable = {
    headerRow: ['รหัสอาคาร', 'ชื่ออาคาร', 'จัดการ'],
    footerRow: ['รหัสอาคาร', 'ชื่ออาคาร', 'จัดการ'],
    dataRows: [],
  };

  constructor(
    private buildingService: BuildingService,
    private route: ActivatedRoute,
    private router: Router,
    private changeDetector: ChangeDetectorRef,
  ) {}

  ngOnInit(): void {
    const rawPage = this.route.snapshot.queryParamMap.get('page');
    const page = rawPage === null ? 0 : Number(rawPage);
    this.requestedPage = Number.isSafeInteger(page) && page >= 0 ? page : 0;
    this.search();
  }

  ngAfterViewInit(): void {
    const table = $('#setting-building-table').DataTable({
      dom: 'Bfrtip',
      buttons: ['copy', 'csv', 'excel', 'print'],
      columnDefs: [
        { targets: [0, 1], render: $.fn.dataTable.render.text() },
        { targets: [0], width: '8em', className: 'text-center' },
      ],
      createdRow: (row: HTMLTableRowElement) => {
        row.style.cursor = 'pointer';
        row.addEventListener('mouseenter', () => {
          row.style.fontWeight = 'bold';
        });
        row.addEventListener('mouseleave', () => {
          row.style.fontWeight = 'normal';
        });
      },
      responsive: true,
      language: { search: '_INPUT_', searchPlaceholder: 'Search records' },
      ordering: false,
      paging: true,
      pageLength: 15,
      pagingType: 'full_numbers',
    });

    this.table = table;

    table.on('page.dt', () => {
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { page: table.page() },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    });

    table.on('click', 'tbody tr', (event: Event) => {
      const index = table.row(event.currentTarget).index();
      const building = index === undefined ? undefined : this.buildings[index];

      if (!building) return;

      if (event.target instanceof Element && event.target.closest('.delete-building')) {
        event.stopPropagation();
        this.deleteBuilding(building);
        return;
      }

      void this.router.navigate(['/admin/building-form'], {
        queryParams: { id: building.id, page: table.page() },
      });
    });

    this.refreshTable();
  }

  ngOnDestroy(): void {
    this.table?.destroy();
  }

  public search(): void {
    this.buildingService
      .get()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (buildings) => {
          this.buildings = buildings;
          this.hasLoadedBuildings = true;
          this.errorMessage = '';
          this.refreshTable();
          this.changeDetector.markForCheck();
        },
        error: (error: HttpErrorResponse) => {
          this.errorMessage = error.error?.error ?? 'ไม่สามารถโหลดข้อมูลอาคารได้';
          this.changeDetector.markForCheck();
        },
      });
  }

  private deleteBuilding(building: Building): void {
    if (this.deletingId !== null) return;
    if (
      !confirm(
        `ยืนยันการลบอาคาร ${building.code} - ${building.name}? อาคารจะถูกซ่อนแต่ข้อมูลยังคงอยู่`,
      )
    )
      return;
    this.deletingId = building.id;
    this.errorMessage = '';
    this.refreshTable();
    this.buildingService
      .delete(building.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.buildings = this.buildings.filter((item) => item.id !== building.id);
          this.deletingId = null;
          this.refreshTable();
          this.changeDetector.markForCheck();
        },
        error: (error: HttpErrorResponse) => {
          this.deletingId = null;
          this.errorMessage = error.error?.error ?? 'ไม่สามารถลบอาคารได้';
          this.refreshTable();
          this.changeDetector.markForCheck();
        },
      });
  }

  private refreshTable(): void {
    this.dataTable.dataRows = this.buildings.map((building) => [
      building.code,
      building.name,
      `<button type="button" class="delete-building"${this.deletingId !== null ? ' disabled' : ''}>ลบ</button>`,
    ]);

    if (!this.table) return;

    this.table.clear().rows.add(this.dataTable.dataRows).draw(false);
    if (this.hasLoadedBuildings && this.restorePage) {
      this.table.page(this.requestedPage).draw('page');
      this.restorePage = false;
    }
  }
}
