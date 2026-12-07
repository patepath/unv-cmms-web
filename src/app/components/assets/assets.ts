import {
  AfterViewInit,
  ChangeDetectorRef,
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  OnInit,
} from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Asset, Category, DataTable } from '../../interface';
import { ReactiveFormsModule } from '@angular/forms';
import { AssetService } from '../../services/asset.service';
import { Subscription } from 'rxjs';
import { CategoryService } from '../../services/category.service';

declare let $: any;

interface AssetTable {
  clear(): AssetTable;
  rows: { add(rows: string[][]): AssetTable };
  draw(resetPaging?: boolean | 'page'): AssetTable;
  destroy(): void;
  page(): number;
  page(page: number): AssetTable;
  on(event: string, callback: () => void): void;
  on(event: string, selector: string, callback: (event: Event) => void): void;
  row(element: EventTarget | null): { index(): number | undefined };
}

@Component({
  selector: 'app-assets',
  imports: [RouterLink, ReactiveFormsModule],
  templateUrl: './assets.html',
  styleUrl: './assets.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Assets implements OnInit, AfterViewInit, OnDestroy {
  public dataTable!: DataTable;
  public data!: string[][];
  public errorMessage = '';
  public selectedCategoryId = 0;
  public categories: Category[] = [];
  private assets: Asset[] = [];
  private displayedAssets: Asset[] = [];
  private tableInitialized = false;
  private table?: AssetTable;
  private assetRequest?: Subscription;
  private categoryAssetsRequest?: Subscription;
  private assetLoadSequence = 0;
  private prefixLoadSequence = 0;
  private categoryPrefixes = new Map<number, string[]>();
  private requestedPage = 0;
  private hasLoadedAssets = false;
  private restorePage = true;

  constructor(
    private assetService: AssetService,
    private categoryService: CategoryService,
    private router: Router,
    private route: ActivatedRoute,
    private changeDetector: ChangeDetectorRef,
  ) {
    this.dataTable = {
      headerRow: [
        'Equipment ID.',
        'Building No.',
        'Building Name',
        'สถานที่ติดตั้ง',
        'ชั้น',
        'หมายเลขครุภัณฑ์',
        'Asset Tag',
        'ยี่ห้อ',
      ],
      footerRow: [
        'Equipment ID.',
        'Building No.',
        'Building Name',
        'สถานที่ติดตั้ง',
        'ชั้น',
        'หมายเลขครุภัณฑ์',
        'Asset Tag',
        'ยี่ห้อ',
      ],
      dataRows: [],
    };

    this.data = [];
  }

  public ngOnInit(): void {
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
    this.loadCategoryPrefixes();
    if (this.selectedCategoryId !== 0) this.loadAssets();
  }

  public ngOnDestroy(): void {
    this.assetRequest?.unsubscribe();
    this.categoryAssetsRequest?.unsubscribe();
    this.table?.destroy();
  }

  private loadCategoryPrefixes(): void {
    const assetSequence = this.assetLoadSequence;
    const prefixSequence = ++this.prefixLoadSequence;
    const showInitialAssets = this.selectedCategoryId === 0;
    this.categoryAssetsRequest = this.assetService.retrieveAssets().subscribe({
      next: (assets) => {
        if (prefixSequence === this.prefixLoadSequence) this.updateCategoryPrefixes(assets);
        if (showInitialAssets && assetSequence === this.assetLoadSequence)
          this.setAssetRows(assets);
        this.changeDetector.markForCheck();
      },
      error: (error: HttpErrorResponse) => {
        if (prefixSequence !== this.prefixLoadSequence) return;
        this.errorMessage = error.error?.error ?? 'ไม่สามารถโหลดข้อมูล asset ได้';
        this.changeDetector.markForCheck();
      },
    });
  }

  private loadAssets(): void {
    this.assetRequest?.unsubscribe();
    this.assetLoadSequence++;
    const prefixSequence = this.selectedCategoryId === 0 ? ++this.prefixLoadSequence : null;
    const request =
      this.selectedCategoryId === 0
        ? this.assetService.retrieveAssets()
        : this.assetService.retrieveAssetsByCategory(this.selectedCategoryId);

    this.assetRequest = request.subscribe({
      next: (assets) => {
        if (prefixSequence !== null && prefixSequence === this.prefixLoadSequence) {
          this.updateCategoryPrefixes(assets);
        }
        this.setAssetRows(assets);
        this.changeDetector.markForCheck();
      },
      error: (error: HttpErrorResponse) => {
        this.errorMessage = error.error?.error ?? 'ไม่สามารถโหลดข้อมูล asset ได้';
        this.changeDetector.markForCheck();
      },
    });
  }

  public categoryLabel(category: Category): string {
    const prefixes = this.categoryPrefixes.get(category.id);
    return prefixes?.length ? `${category.name} (${prefixes.join(', ')})` : category.name;
  }

  private updateCategoryPrefixes(assets: Asset[]): void {
    const prefixes = new Map<number, Set<string>>();
    for (const asset of assets) {
      const code = asset.equipment_code?.trim();
      const separator = code?.indexOf('-') ?? -1;
      if (asset.category_id == null || !code || separator <= 0) continue;
      const prefix = code.slice(0, separator).trim();
      if (!prefix) continue;
      const categoryCodes = prefixes.get(asset.category_id) ?? new Set<string>();
      categoryCodes.add(prefix);
      prefixes.set(asset.category_id, categoryCodes);
    }
    this.categoryPrefixes = new Map(
      Array.from(prefixes, ([categoryId, codes]) => [categoryId, Array.from(codes).sort()]),
    );
  }

  public ngAfterViewInit(): void {
    this.initTable();
    this.tableInitialized = true;
    this.refreshTable();
  }

  initTable() {
    const table: AssetTable = $('#setting-user-table').DataTable({
      dom: 'Bfrtip',
      buttons: ['copy', 'csv', 'excel', 'print'],
      columnDefs: [
        { target: [0, 1], width: '8em', className: 'dt-center' },
        { target: [3], width: '25em' },
        { target: [4, 6], width: '6em', className: 'dt-center' },
      ],
      responsive: true,
      language: {
        search: '_INPUT_',
        searchPlaceholder: 'Search records',
      },
      ordering: false,
      paging: true,
      pageLength: 10,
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

    table.on('mouseover', 'tr', function (this: any) {
      $(this).css('cursor', 'pointer');
      $(this).css('font-weight', 'bold');
    });

    table.on('mouseout', 'tr', function (this: any) {
      $(this).css('font-weight', 'normal');
    });

    table.on('click', 'tbody tr', (event: Event) => {
      const rowIndex = table.row(event.currentTarget).index();
      const asset = rowIndex === undefined ? undefined : this.displayedAssets[rowIndex];
      if (asset) {
        void this.router.navigate(['/admin/asset-form'], {
          queryParams: {
            id: asset.id,
            selectedCategoryId: this.selectedCategoryId || null,
            page: table.page(),
          },
        });
      }
    });
  }

  private setAssetRows(assets: Asset[]): void {
    this.assets = assets;
    this.hasLoadedAssets = true;
    this.applyCategoryFilter();
  }

  public search(event: Event): void {
    const categoryId = Number((event.target as HTMLSelectElement).value);
    this.selectedCategoryId = Number.isNaN(categoryId) ? 0 : categoryId;
    this.errorMessage = '';
    this.requestedPage = 0;
    this.table?.page(0).draw('page');
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { selectedCategoryId: this.selectedCategoryId || null, page: 0 },
      replaceUrl: true,
    });
    this.loadAssets();
  }

  private applyCategoryFilter(): void {
    this.displayedAssets = this.assets;

    this.data = this.displayedAssets.map((asset) => {
      const buildings = asset.buildings ?? [];
      return [
        String(asset.equipment_code),
        this.joinBuildingValues(buildings.map((building) => building.code)),
        this.joinBuildingValues(buildings.map((building) => building.name)),
        asset.location,
        asset.floor,
        asset.asset_no,
        asset.asset_tag,
        asset.brand?.name ?? '-',
      ];
    });
    this.refreshTable();
  }

  private joinBuildingValues(values: string[]): string {
    const nonEmptyValues = values.map((value) => value?.trim()).filter(Boolean);
    return nonEmptyValues.length > 0 ? nonEmptyValues.join(', ') : '-';
  }

  private refreshTable(): void {
    if (!this.tableInitialized) {
      return;
    }

    if (!this.table) return;

    this.table.clear().rows.add(this.data).draw(false);
    if (this.hasLoadedAssets && this.restorePage) {
      this.table.page(this.requestedPage).draw('page');
      this.restorePage = false;
    }
  }
}
