import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { BrandService } from '../../services/brand.service';
import { CategoryService } from '../../services/category.service';
import { BrandInformation } from './brand-information';

describe('BrandInformation page restoration', () => {
  let fixture: ComponentFixture<BrandInformation>;
  let currentPage: number;
  let clickRow: ((event: Event) => void) | undefined;
  let notifyPageChange: (() => void) | undefined;
  const brands = [
    { id: 7, name: 'ยี่ห้อทดสอบ', category_id: 2, category: { name: 'เครื่องจักร' } },
  ];

  beforeEach(async () => {
    currentPage = 0;
    const table = {
      clear: vi.fn(),
      rows: { add: vi.fn() },
      draw: vi.fn(),
      destroy: vi.fn(),
      on: vi.fn(
        (
          event: string,
          selectorOrCallback: string | (() => void),
          callback?: (event: Event) => void,
        ) => {
          if (event === 'page.dt' && typeof selectorOrCallback === 'function') {
            notifyPageChange = selectorOrCallback;
          } else if (event === 'click') {
            clickRow = callback;
          }
        },
      ),
      row: vi.fn().mockReturnValue({ index: () => 0 }),
      page: vi.fn((page?: number) => {
        if (page === undefined) return currentPage;
        currentPage = page;
        return table;
      }),
    };
    table.clear.mockReturnValue(table);
    table.rows.add.mockReturnValue(table);
    table.draw.mockReturnValue(table);
    vi.stubGlobal('$', () => ({ DataTable: () => table }));
    await TestBed.configureTestingModule({
      imports: [BrandInformation],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap({ page: '1' }),
            },
          },
        },
        {
          provide: BrandService,
          useValue: { get: () => of(brands), getByCategory: () => of(brands) },
        },
        { provide: CategoryService, useValue: { get: () => of([]) } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(BrandInformation);
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('restores the requested page and carries it through edit navigation', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    expect(currentPage).toBe(1);

    currentPage = 2;
    notifyPageChange?.();
    expect(navigate).toHaveBeenCalledWith([], {
      relativeTo: TestBed.inject(ActivatedRoute),
      queryParams: { page: 2 },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });

    clickRow?.({ currentTarget: document.createElement('tr') } as unknown as Event);
    expect(navigate).toHaveBeenLastCalledWith(['/admin/brand-form'], {
      queryParams: { id: 7, selectedCategoryId: null, page: 2 },
    });
  });
});
