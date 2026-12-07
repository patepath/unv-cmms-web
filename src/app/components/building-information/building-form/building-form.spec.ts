import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { BuildingService } from '../../../services/building.service';
import { BuildingForm } from './building-form';

describe('BuildingForm', () => {
  let fixture: ComponentFixture<BuildingForm>;
  const service = {
    getById: vi.fn(),
    updateById: vi.fn(),
    create: vi.fn(),
  };
  let navigate: ReturnType<typeof vi.spyOn>;

  beforeEach(async () => {
    service.getById
      .mockReset()
      .mockReturnValue(of({ id: 42, code: 'B1', name: 'อาคารหนึ่ง', created_at: '' }));
    service.updateById.mockReset().mockReturnValue(of({}));
    service.create.mockReset().mockReturnValue(of({}));
    await TestBed.configureTestingModule({
      imports: [BuildingForm],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({ id: '42', page: '3' }) } },
        },
        { provide: BuildingService, useValue: service },
      ],
    }).compileComponents();

    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(BuildingForm);
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    vi.restoreAllMocks();
  });

  it('loads and saves the selected building by ID', () => {
    expect(service.getById).toHaveBeenCalledWith(42);
    expect(fixture.componentInstance.buildingForm.getRawValue()).toEqual({
      code: 'B1',
      name: 'อาคารหนึ่ง',
    });

    fixture.componentInstance.buildingForm.setValue({ code: 'B2', name: 'อาคารใหม่' });
    fixture.componentInstance.save();

    expect(service.updateById).toHaveBeenCalledWith(42, { code: 'B2', name: 'อาคารใหม่' });
    expect(service.create).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(['/admin/building-list'], {
      queryParams: { page: 3 },
    });
  });
});
