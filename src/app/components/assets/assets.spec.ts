import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { Subject, of } from 'rxjs';
import { vi } from 'vitest';
import { AssetService } from '../../services/asset.service';
import { CategoryService } from '../../services/category.service';
import { Assets } from './assets';

describe('Assets category labels', () => {
  let fixture: ComponentFixture<Assets>;
  const allAssets = new Subject<
    {
      id: number;
      category_id: number;
      equipment_code: string;
      buildings: { code: string; name: string }[];
    }[]
  >();
  const filteredAsset = { id: 8, category_id: 2, equipment_code: 'GN-001', buildings: [] };
  const assetService = {
    retrieveAssets: vi.fn(),
    retrieveAssetsByCategory: vi.fn(),
  };
  const categories = [
    { id: 1, name: 'หม้อแปลง', group: '' },
    { id: 2, name: 'เครื่องกำเนิดไฟฟ้า', group: '' },
    { id: 3, name: 'ยังไม่มีเครื่องจักร', group: '' },
  ];

  beforeEach(async () => {
    let currentPage = 0;
    const table = {
      on: vi.fn(),
      clear: vi.fn(),
      rows: { add: vi.fn() },
      page: vi.fn((page?: number) => {
        if (page === undefined) return currentPage;
        currentPage = page;
        return table;
      }),
      draw: vi.fn(),
      destroy: vi.fn(),
    };
    table.clear.mockReturnValue(table);
    table.rows.add.mockReturnValue(table);
    vi.stubGlobal('$', () => ({ DataTable: () => table }));
    assetService.retrieveAssets.mockReturnValue(allAssets);
    assetService.retrieveAssetsByCategory.mockReturnValue(of([filteredAsset]));
    await TestBed.configureTestingModule({
      imports: [Assets],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({ selectedCategoryId: '2' }) } },
        },
        { provide: AssetService, useValue: assetService },
        { provide: CategoryService, useValue: { get: () => of(categories) } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(Assets);
    fixture.detectChanges();
  });

  describe('Assets table navigation', () => {
    it('opens the clicked DataTables row after asynchronous loads and category changes', () => {
      fixture.destroy();
      const allAssets = new Subject<
        { id: number; category_id: number; equipment_code: string; buildings: never[] }[]
      >();
      const filteredAssets = new Subject<
        { id: number; category_id: number; equipment_code: string; buildings: never[] }[]
      >();
      let rows: string[][] = [];
      let currentPage = 0;
      const indices = new WeakMap<Element, number>();
      let listener: ((event: MouseEvent) => void) | undefined;
      const table = {
        on: (
          event: string,
          _selector: string,
          callback: (event: { currentTarget: Element }) => void,
        ) => {
          if (event !== 'click') return;
          listener = (click: MouseEvent) => {
            const target = click.target;
            if (!(target instanceof Element)) return;
            const row = target.closest('tbody tr');
            if (row) callback({ currentTarget: row });
          };
          fixture.nativeElement.querySelector('table').addEventListener('click', listener);
        },
        row: (element: Element) => ({ index: () => indices.get(element) }),
        page: (page?: number) => {
          if (page === undefined) return currentPage;
          currentPage = page;
          return table;
        },
        clear: () => {
          rows = [];
          return table;
        },
        rows: {
          add: (values: string[][]) => {
            rows = values;
            return table;
          },
        },
        draw: () => {
          const body = fixture.nativeElement.querySelector('tbody') as HTMLTableSectionElement;
          body.replaceChildren();
          rows.forEach((values, index) => {
            const row = document.createElement('tr');
            indices.set(row, index);
            for (const value of values) {
              const cell = document.createElement('td');
              cell.textContent = value;
              row.append(cell);
            }
            body.prepend(row);
          });
          return table;
        },
        destroy: () => {
          if (listener)
            fixture.nativeElement.querySelector('table').removeEventListener('click', listener);
        },
      };
      vi.stubGlobal('$', () => ({ DataTable: () => table }));
      const params = TestBed.inject(ActivatedRoute).snapshot.queryParamMap;
      vi.spyOn(params, 'get').mockImplementation((key) => (key === 'page' ? '1' : null));
      assetService.retrieveAssets.mockReturnValue(allAssets);
      assetService.retrieveAssetsByCategory.mockReturnValue(filteredAssets);
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      fixture = TestBed.createComponent(Assets);
      fixture.detectChanges();
      allAssets.next([
        { id: 1, category_id: 1, equipment_code: 'TP-01', buildings: [] },
        { id: 2, category_id: 2, equipment_code: 'GN-01', buildings: [] },
      ]);
      fixture.detectChanges();
      expect(currentPage).toBe(1);
      const body = fixture.nativeElement.querySelector('tbody') as HTMLTableSectionElement;
      expect(body.querySelectorAll('tr')).toHaveLength(2);
      (body.querySelector('td') as HTMLTableCellElement).click();
      expect(navigate).toHaveBeenLastCalledWith(['/admin/asset-form'], {
        queryParams: { id: 2, selectedCategoryId: null, page: 1 },
      });

      const select = fixture.nativeElement.querySelector('select') as HTMLSelectElement;
      select.value = '2';
      select.dispatchEvent(new Event('change'));
      filteredAssets.next([{ id: 9, category_id: 2, equipment_code: 'GN-02', buildings: [] }]);
      fixture.detectChanges();
      expect(body.querySelectorAll('tr')).toHaveLength(1);
      (body.querySelector('td') as HTMLTableCellElement).click();
      expect(navigate).toHaveBeenLastCalledWith(['/admin/asset-form'], {
        queryParams: { id: 9, selectedCategoryId: 2, page: 0 },
      });
      fixture.destroy();
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    assetService.retrieveAssets.mockReset();
    assetService.retrieveAssetsByCategory.mockReset();
  });

  it('shows all unique prefixes before the first hyphen even when a category is selected', () => {
    allAssets.next([
      { id: 1, category_id: 1, equipment_code: ' TP-01 ', buildings: [] },
      { id: 2, category_id: 1, equipment_code: 'PU-01', buildings: [] },
      { id: 3, category_id: 1, equipment_code: 'TP-02', buildings: [] },
      { id: 4, category_id: 1, equipment_code: 'X', buildings: [] },
      { id: 5, category_id: 1, equipment_code: 'LONG-01-02', buildings: [] },
      { id: 6, category_id: 1, equipment_code: 'A-01', buildings: [] },
      { id: 7, category_id: 1, equipment_code: '-01', buildings: [] },
      { id: 9, category_id: 1, equipment_code: '  SP  -01', buildings: [] },
      { id: 10, category_id: 1, equipment_code: 'NOHYPHEN', buildings: [] },
      filteredAsset,
    ]);
    fixture.detectChanges();
    const options = fixture.nativeElement.querySelectorAll(
      'option',
    ) as NodeListOf<HTMLOptionElement>;
    expect(Array.from(options, (option) => option.textContent?.trim())).toEqual([
      'ทุกหมวดหมู่',
      'หม้อแปลง (A, LONG, PU, SP, TP)',
      'เครื่องกำเนิดไฟฟ้า (GN)',
      'ยังไม่มีเครื่องจักร',
    ]);
    expect((fixture.nativeElement.querySelector('select') as HTMLSelectElement).value).toBe('2');
    expect(fixture.componentInstance.data[0][0]).toBe('GN-001');
    expect(assetService.retrieveAssetsByCategory).toHaveBeenCalledWith(2);
  });

  it('does not replace filtered rows when the all-assets request finishes later', () => {
    fixture.destroy();
    const params = TestBed.inject(ActivatedRoute).snapshot.queryParamMap;
    vi.spyOn(params, 'get').mockReturnValue(null);
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(Assets);
    fixture.detectChanges();
    const select = fixture.nativeElement.querySelector('select') as HTMLSelectElement;
    select.value = '2';
    select.dispatchEvent(new Event('change'));
    allAssets.next([{ id: 1, category_id: 1, equipment_code: 'TP-01', buildings: [] }]);
    fixture.detectChanges();
    expect(fixture.componentInstance.data.map((row) => row[0])).toEqual(['GN-001']);
    expect(fixture.nativeElement.textContent).toContain('หม้อแปลง (TP)');
  });

  it('uses the initial all-assets response for both the table and category labels', () => {
    fixture.destroy();
    const params = TestBed.inject(ActivatedRoute).snapshot.queryParamMap;
    vi.spyOn(params, 'get').mockReturnValue(null);
    assetService.retrieveAssets.mockClear();
    fixture = TestBed.createComponent(Assets);
    fixture.detectChanges();
    allAssets.next([{ id: 1, category_id: 1, equipment_code: 'TP-01', buildings: [] }]);
    fixture.detectChanges();
    expect(assetService.retrieveAssets).toHaveBeenCalledOnce();
    expect(fixture.componentInstance.data.map((row) => row[0])).toEqual(['TP-01']);
    expect(fixture.nativeElement.textContent).toContain('หม้อแปลง (TP)');
  });
});
