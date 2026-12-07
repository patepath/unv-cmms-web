import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { BuildingService } from '../../services/building.service';
import { BuildingInformation } from './building-information';

describe('Building deletion', () => {
  let fixture: ComponentFixture<BuildingInformation>;
  const buildings = [
    { id: 1, code: 'B1', name: 'อาคารหนึ่ง', created_at: '' },
    { id: 2, code: 'B2', name: 'อาคารสอง', created_at: '' },
  ];
  const service = { get: vi.fn(), delete: vi.fn() };
  let navigate: ReturnType<typeof vi.spyOn>;
  let setTablePage: (page: number) => void;
  let getTablePage: () => number;
  let notifyPageChange: (() => void) | undefined;

  beforeEach(async () => {
    let rows: string[][] = [];
    let currentPage = 0;
    setTablePage = (page) => {
      currentPage = page;
    };
    getTablePage = () => currentPage;
    const indices = new WeakMap<Element, number>();
    let listener: ((event: MouseEvent) => void) | undefined;
    const table = {
      on: (
        event: string,
        selectorOrCallback: string | (() => void),
        callback?: (event: Event) => void,
      ) => {
        if (typeof selectorOrCallback === 'function') {
          notifyPageChange = selectorOrCallback;
          return;
        }
        listener = (event: MouseEvent) => {
          const row = (event.target as Element).closest('tbody tr');
          if (row) {
            Object.defineProperty(event, 'currentTarget', { configurable: true, value: row });
            callback?.(event);
          }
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
          values.forEach((value, cellIndex) => {
            const cell = document.createElement('td');
            if (cellIndex === 2) cell.innerHTML = value;
            else cell.textContent = value;
            row.append(cell);
          });
          body.prepend(row);
        });
        return table;
      },
      destroy: () => {
        if (listener)
          fixture.nativeElement.querySelector('table').removeEventListener('click', listener);
      },
    };
    const jquery = Object.assign(() => ({ DataTable: () => table }), {
      fn: { dataTable: { render: { text: () => ({}) } } },
    });
    vi.stubGlobal('$', jquery);
    service.get.mockReset().mockReturnValue(of(buildings));
    service.delete.mockReset();
    await TestBed.configureTestingModule({
      imports: [BuildingInformation],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({ page: '1' }) } },
        },
        { provide: BuildingService, useValue: service },
      ],
    }).compileComponents();
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(BuildingInformation);
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('navigates from a row but deletes the correct building without navigating', () => {
    const response = new Subject<{ message: string }>();
    service.delete.mockReturnValue(response);
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const firstRow = fixture.nativeElement.querySelector('tbody tr') as HTMLTableRowElement;
    expect(getTablePage()).toBe(1);
    setTablePage(2);
    notifyPageChange?.();
    expect(navigate).toHaveBeenCalledWith([], {
      relativeTo: TestBed.inject(ActivatedRoute),
      queryParams: { page: 2 },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
    navigate.mockClear();
    (firstRow.querySelector('td') as HTMLTableCellElement).click();
    expect(navigate).toHaveBeenCalledWith(['/admin/building-form'], {
      queryParams: { id: 2, page: 2 },
    });
    navigate.mockClear();
    (firstRow.querySelector('button') as HTMLButtonElement).click();
    expect(service.delete).toHaveBeenCalledWith(2);
    expect(navigate).not.toHaveBeenCalled();
    expect(
      Array.from(
        fixture.nativeElement.querySelectorAll('tbody button') as NodeListOf<HTMLButtonElement>,
      ).every((button) => button.disabled),
    ).toBe(true);
    response.next({ message: 'deleted' });
    response.complete();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('tbody')?.textContent).not.toContain('อาคารสอง');
    expect(fixture.nativeElement.querySelector('tbody')?.textContent).toContain('อาคารหนึ่ง');
  });

  it('keeps the row on cancellation or failure and reports the error', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    (fixture.nativeElement.querySelector('tbody button') as HTMLButtonElement).click();
    expect(service.delete).not.toHaveBeenCalled();
    vi.mocked(window.confirm).mockReturnValue(true);
    service.delete.mockReturnValue(throwError(() => ({ error: { error: 'ลบไม่สำเร็จ' } })));
    (fixture.nativeElement.querySelector('tbody button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent).toContain(
      'ลบไม่สำเร็จ',
    );
    expect(fixture.nativeElement.querySelectorAll('tbody tr')).toHaveLength(2);
    expect(
      (fixture.nativeElement.querySelector('tbody button') as HTMLButtonElement).disabled,
    ).toBe(false);
    expect(navigate).not.toHaveBeenCalled();
  });
});
