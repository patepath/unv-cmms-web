import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { UserService } from '../../services/user.service';
import { User } from './user';

describe('User list', () => {
  const users = [
    { id: 8, username: '<user>', fullName: 'ชื่อ ทดสอบ', role: 'Technician', isActive: false },
  ];
  let get: ReturnType<typeof vi.fn>;
  let table: {
    clear: ReturnType<typeof vi.fn>;
    rows: { add: ReturnType<typeof vi.fn> };
    draw: ReturnType<typeof vi.fn>;
    destroy: ReturnType<typeof vi.fn>;
    on: ReturnType<typeof vi.fn>;
    row: ReturnType<typeof vi.fn>;
    page: ReturnType<typeof vi.fn>;
  };
  let dataTable: ReturnType<typeof vi.fn>;
  let currentPage: number;

  beforeEach(async () => {
    currentPage = 0;
    table = {
      clear: vi.fn(),
      rows: { add: vi.fn() },
      draw: vi.fn(),
      destroy: vi.fn(),
      on: vi.fn(),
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
    dataTable = vi.fn().mockReturnValue(table);
    const jquery = Object.assign(vi.fn().mockReturnValue({ DataTable: dataTable }), {
      fn: { dataTable: { render: { text: () => 'text-renderer' } } },
    });
    vi.stubGlobal('$', jquery);
    get = vi.fn().mockReturnValue(of(users));
    await TestBed.configureTestingModule({
      imports: [User],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({ page: '1' }) } },
        },
        { provide: UserService, useValue: { get } },
      ],
    }).compileComponents();
  });

  afterEach(() => vi.unstubAllGlobals());

  it('displays user data safely and opens the selected user for editing', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(User);
    fixture.detectChanges();

    expect(currentPage).toBe(1);
    expect(table.rows.add).toHaveBeenLastCalledWith([
      ['<user>', 'ชื่อ ทดสอบ', 'Technician', 'ไม่ใช้งาน'],
    ]);
    expect(dataTable.mock.calls[0][0].columnDefs).toEqual([
      { targets: '_all', render: 'text-renderer' },
      { targets: [0], width: '12em' },
      { targets: [3], width: '8em', className: 'dt-center' },
    ]);
    const click = table.on.mock.calls.find((call) => call[0] === 'click')?.[2];
    expect(click).toBeDefined();
    click({ currentTarget: document.createElement('tr') });
    expect(navigate).toHaveBeenCalledWith(['/admin/user-form'], {
      queryParams: { id: 8, page: 1 },
    });
    fixture.destroy();
    expect(table.destroy).toHaveBeenCalledOnce();
  });

  it('reports loading failures', () => {
    get.mockReturnValue(throwError(() => ({ error: { error: 'โหลดไม่สำเร็จ' } })));
    const fixture = TestBed.createComponent(User);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('โหลดไม่สำเร็จ');
  });
});
