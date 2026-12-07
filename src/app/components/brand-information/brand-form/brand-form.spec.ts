import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { BrandService } from '../../../services/brand.service';
import { CategoryService } from '../../../services/category.service';
import { BrandForm } from './brand-form';

describe('BrandForm', () => {
  let fixture: ComponentFixture<BrandForm>;
  let navigate: ReturnType<typeof vi.spyOn>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BrandForm],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap({
                id: '7',
                selectedCategoryId: '2',
                page: '3',
              }),
            },
          },
        },
        {
          provide: BrandService,
          useValue: {
            getById: () => of({ id: 7, name: 'ยี่ห้อทดสอบ', category_id: 2 }),
          },
        },
        { provide: CategoryService, useValue: { get: () => of([]) } },
      ],
    }).compileComponents();

    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(BrandForm);
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    vi.restoreAllMocks();
  });

  it('returns to the selected category and page when exiting edit', () => {
    fixture.componentInstance.cancel();
    expect(navigate).toHaveBeenCalledWith(['/admin/brand-list'], {
      queryParams: { selectedCategoryId: 2, page: 3 },
    });
  });
});
