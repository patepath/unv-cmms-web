import {
  AfterViewInit,
  ChangeDetectorRef,
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  OnInit,
} from '@angular/core';
import { Brand, Category, DataTable } from '../../interface';
import { BrandService } from '../../services/brand.service';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { CategoryService } from '../../services/category.service';
import { HttpErrorResponse } from '@angular/common/http';

declare let $: any;

interface BrandTable {
  clear(): BrandTable;
  rows: { add(rows: string[][]): BrandTable };
  draw(resetPaging?: boolean | 'page'): BrandTable;
  destroy(): void;
  page(): number;
  page(page: number): BrandTable;
  on(event: string, callback: () => void): void;
  on(event: string, selector: string, callback: (event: Event) => void): void;
  row(element: EventTarget | null): { index(): number | undefined };
}

@Component({
  selector: 'app-brand-information',
  imports: [RouterLink],
  templateUrl: './brand-information.html',
  styleUrl: './brand-information.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BrandInformation implements OnInit, AfterViewInit, OnDestroy {
  public dataTable!: DataTable;
  public data!: string[][];
  public categories: Category[] = [];
  public selectedCategoryId = 0;
  public errorMessage = '';
  private tableInitialized = false;
  private table?: BrandTable;
  private displayedBrands: Brand[] = [];
  private requestedPage = 0;
  private hasLoadedBrands = false;
  private restorePage = true;

  constructor(
    private brandService: BrandService,
    private categoryService: CategoryService,
    private route: ActivatedRoute,
    private router: Router,
    private changeDetector: ChangeDetectorRef,
  ) {
    this.dataTable = {
      headerRow: ['หมวดหมู่', 'ชื่อยี่ห้อ'],
      footerRow: ['หมวดหมู่', 'ชื่อยี่ห้อ'],
      dataRows: [],
    };

    this.data = [];
  }

  ngOnInit(): void {
    const selectedCategoryId = Number(this.route.snapshot.queryParamMap.get('selectedCategoryId'));
    this.selectedCategoryId =
      Number.isInteger(selectedCategoryId) && selectedCategoryId > 0 ? selectedCategoryId : 0;
    const rawPage = this.route.snapshot.queryParamMap.get('page');
    const page = rawPage === null ? 0 : Number(rawPage);
    this.requestedPage = Number.isSafeInteger(page) && page >= 0 ? page : 0;

    this.categoryService.get().subscribe({
      next: (categories) => {
        this.categories = categories;
        this.changeDetector.markForCheck();
      },
      error: (error: HttpErrorResponse) => {
        this.errorMessage = error.error?.error ?? 'ไม่สามารถโหลดข้อมูลหมวดหมู่ได้';
        this.changeDetector.markForCheck();
      },
    });
    this.loadBrands();
  }

  ngAfterViewInit(): void {
    this.initTable();
    this.tableInitialized = true;
    this.refreshTable();
  }

  ngOnDestroy(): void {
    this.table?.destroy();
  }

  initTable() {
    const table: BrandTable = $('#setting-brand-table').DataTable({
      dom: 'Bfrtip',
      buttons: ['copy', 'csv', 'excel', 'print'],
      columnDefs: [{ target: [0], width: '15em' }],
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
      language: {
        search: '_INPUT_',
        searchPlaceholder: 'Search records',
      },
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
      const rowIndex = table.row(event.currentTarget).index();
      const brand = rowIndex === undefined ? undefined : this.displayedBrands[rowIndex];
      if (brand) {
        void this.router.navigate(['/admin/brand-form'], {
          queryParams: {
            id: brand.id,
            selectedCategoryId: this.selectedCategoryId || null,
            page: table.page(),
          },
        });
      }
    });

    //self.search();
  }

  search() {
    this.loadBrands();
  }

  selectCategory(event: Event): void {
    const categoryId = Number((event.target as HTMLSelectElement).value);
    this.selectedCategoryId = Number.isInteger(categoryId) && categoryId > 0 ? categoryId : 0;
    this.errorMessage = '';
    this.requestedPage = 0;
    this.table?.page(0).draw('page');
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { selectedCategoryId: this.selectedCategoryId || null, page: 0 },
      replaceUrl: true,
    });
    this.loadBrands();
  }

  private loadBrands(): void {
    const request =
      this.selectedCategoryId === 0
        ? this.brandService.get()
        : this.brandService.getByCategory(this.selectedCategoryId);

    request.subscribe({
      next: (brands) => {
        this.hasLoadedBrands = true;
        this.displayedBrands = [...brands].sort((a, b) => {
          const categoryCompare = (a.category?.name ?? '').localeCompare(
            b.category?.name ?? '',
            'th',
          );
          return categoryCompare || a.name.localeCompare(b.name, 'th');
        });
        this.data = this.displayedBrands.map((brand) => [brand.category?.name ?? '-', brand.name]);

        this.dataTable.dataRows = this.data;
        this.refreshTable();
        this.changeDetector.markForCheck();
      },
      error: (error: HttpErrorResponse) => {
        this.errorMessage = error.error?.error ?? 'ไม่สามารถโหลดข้อมูลยี่ห้อได้';
        this.changeDetector.markForCheck();
      },
    });
  }

  private refreshTable(): void {
    if (!this.tableInitialized || !this.table) return;

    this.table.clear().rows.add(this.data).draw(false);
    if (this.hasLoadedBrands && this.restorePage) {
      this.table.page(this.requestedPage).draw('page');
      this.restorePage = false;
    }
  }
}
