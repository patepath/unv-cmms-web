import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { environment } from '../../../environments/environment';
import { Overview } from './overview';

describe('Overview', () => {
  let fixture: ComponentFixture<Overview>;
  let http: HttpTestingController;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 2, 4, 12));
    TestBed.configureTestingModule({
      imports: [Overview],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Overview);
    fixture.detectChanges();
  });

  afterEach(() => {
    http.verify({ ignoreCancelled: true });
    vi.useRealTimers();
  });

  function flushData(
    orders: object[] = [],
    assets: object[] = [],
    pm: object[] = [],
    om: object[] = [],
    categories: object[] = [],
  ): void {
    http.expectOne(`${environment.apiUrl}/workOrder/`).flush(orders);
    http.expectOne(`${environment.apiUrl}/asset/`).flush(assets);
    http.expectOne(`${environment.apiUrl}/category/`).flush(categories);
    http
      .expectOne(
        (request) =>
          request.url === `${environment.apiUrl}/serviceRecord/` &&
          request.params.get('type') === 'PM',
      )
      .flush(pm);
    http
      .expectOne(
        (request) =>
          request.url === `${environment.apiUrl}/serviceRecord/` &&
          request.params.get('type') === 'OM',
      )
      .flush(om);
    fixture.detectChanges();
  }

  function order(
    status: string,
    scheduledDate: string,
    priority = 'Medium',
    assetId: number | null = null,
  ): object {
    return { status, scheduledDate, priority, assetId };
  }

  function record(
    date: Date,
    isCompleted = false,
    assetId: number | null = null,
    workLog = '',
  ): object {
    return { serviceDate: date.toISOString(), isCompleted, assetId, workLog };
  }

  function formatDate(date: Date): string {
    return new Intl.DateTimeFormat('th-TH', {
      day: 'numeric',
      month: 'short',
      year: '2-digit',
    }).format(date);
  }

  it('uses real work order, asset, PM and OM data for the year and daily chart', () => {
    expect(fixture.nativeElement.textContent).toContain('กำลังโหลดข้อมูลภาพรวม');
    flushData(
      [
        order('Open', '2026-03-01', 'High'),
        order('Assigned', '2026-03-07T00:00:00Z'),
        order('In progress', '2026-03-08', 'High'),
        order('Completed', '2026-03-03', 'High'),
        order('Unexpected', '2026-02-31'),
        order('Open', '2026-09-10'),
        order('Open', '2026-10-01'),
      ],
      [{ status: 'ACTIVE' }, { status: 'active' }, { status: '' }],
      [record(new Date(2026, 2, 4, 9)), record(new Date(2026, 2, 3, 9), true)],
      [record(new Date(2026, 8, 1, 9)), record(new Date(2026, 2, 7, 9))],
    );
    const cards = fixture.nativeElement.querySelectorAll('.metric-card');
    expect(cards[0].querySelector('strong').textContent.trim()).toBe('6');
    expect(cards[1].querySelector('strong').textContent.trim()).toBe('3');
    expect(cards[1].textContent).toContain('ACTIVE 2');
    expect(cards[2].querySelector('strong').textContent.trim()).toBe('4');
    expect(cards[2].textContent).toContain('รวมทุกสถานะ');
    expect(fixture.nativeElement.querySelector('.work-order-chart').textContent).toContain('รวม 4');
    expect(fixture.nativeElement.querySelector('.donut-chart strong').textContent.trim()).toBe(
      '50%',
    );
    expect(fixture.nativeElement.querySelectorAll('.legend-row')).toHaveLength(3);
    expect(fixture.nativeElement.querySelector('.work-order-chart').textContent).not.toContain(
      'ไม่สามารถจัดสถานะได้',
    );
    expect(fixture.nativeElement.querySelector('.category-chart').textContent).toContain(
      'งานสะสมตามหมวดหมู่เครื่องจักร',
    );
    expect(fixture.nativeElement.querySelector('.trend-value').textContent).toContain('4');
    const points = fixture.nativeElement.querySelectorAll('.axis-labels span');
    expect(points).toHaveLength(5);
    expect(points[0].querySelector('strong').textContent).toBe('0');
    expect(points[4].querySelector('strong')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('มีงาน 1 รายการที่วันที่ไม่ถูกต้อง');
  });

  it('shows empty states and zero counts without percentages for empty datasets', () => {
    flushData();
    expect(fixture.nativeElement.textContent).toContain('ไม่มีงานตามกำหนดในช่วงนี้');
    expect(fixture.nativeElement.textContent).toContain('ยังไม่มีหมวดหมู่เครื่องจักรสำหรับแสดง');
    expect(fixture.nativeElement.querySelector('.donut-chart')).toBeNull();
    const cards = fixture.nativeElement.querySelectorAll('.metric-card strong');
    expect(Array.from(cards, (element) => (element as HTMLElement).textContent?.trim())).toEqual([
      '0',
      '0',
      '0',
    ]);
    expect(fixture.nativeElement.querySelector('.trend-value').textContent).toContain('0');
  });

  it('accumulates all work types by day from the beginning of the current year', () => {
    flushData(
      [
        order('Open', '2025-12-31'),
        order('Open', '2026-01-01'),
        order('Completed', '2026-02-28'),
        order('In progress', '2026-03-03'),
        order('Assigned', '2026-03-04'),
        order('Open', '2026-03-05'),
        order('Completed', '2026-02-31'),
      ],
      [],
      [record(new Date(2026, 0, 1, 9), true)],
      [record(new Date(2026, 1, 28, 23))],
    );
    const rows = Array.from(
      fixture.nativeElement.querySelectorAll('.trend-details tbody tr') as NodeListOf<HTMLElement>,
      (row) => Array.from(row.querySelectorAll('td'), (cell) => cell.textContent?.trim()),
    );
    expect(rows).toHaveLength(63);
    expect(rows[0]).toEqual([formatDate(new Date(2026, 0, 1)), '2']);
    expect(rows[1]).toEqual([formatDate(new Date(2026, 0, 2)), '2']);
    expect(rows.find((row) => row[0] === formatDate(new Date(2026, 1, 28)))?.[1]).toBe('4');
    expect(rows.at(-2)).toEqual([formatDate(new Date(2026, 2, 3)), '5']);
    expect(rows.at(-1)).toEqual([formatDate(new Date(2026, 2, 4)), '6']);
    expect(fixture.nativeElement.querySelector('.trend-value').textContent).toContain('6');
    expect(
      fixture.nativeElement.querySelectorAll('.metric-card strong')[2].textContent.trim(),
    ).toBe('6');
    expect(
      Array.from(
        fixture.nativeElement.querySelectorAll('.trend-y-axis span') as NodeListOf<HTMLElement>,
        (tick) => tick.textContent?.trim(),
      ),
    ).toEqual(['8', '6', '4', '2', '0']);
    const circles = fixture.nativeElement.querySelectorAll('.trend-point');
    expect(circles).toHaveLength(rows.length);
    expect(circles[0].getAttribute('cx')).toBe('5');
    expect(Number(circles[circles.length - 1].getAttribute('cx'))).toBeCloseTo(
      5 + (62 * 690) / 364,
    );
    const axisLabels = fixture.nativeElement.querySelectorAll('.axis-labels span');
    expect(axisLabels).toHaveLength(5);
    expect(axisLabels[0].textContent).toContain(formatDate(new Date(2026, 0, 1)));
    expect(axisLabels[axisLabels.length - 1].textContent).toContain(
      formatDate(new Date(2026, 11, 31)),
    );
    expect(axisLabels[0].querySelector('strong')?.textContent).toBe('2');
    expect(axisLabels[axisLabels.length - 1].querySelector('strong')).toBeNull();
    expect(fixture.nativeElement.querySelector('.trend-line').getAttribute('points')).not.toContain(
      '695,',
    );
    expect(fixture.nativeElement.querySelector('.trend-chart-card').textContent).toContain(
      'มีงาน 1 รายการที่วันที่ไม่ถูกต้อง',
    );
  });

  it('includes February 29 in a leap year', () => {
    vi.setSystemTime(new Date(2028, 1, 29, 12));
    flushData([
      order('Open', '2027-12-31'),
      order('Completed', '2028-01-01'),
      order('Open', '2028-02-29'),
      order('Open', '2028-03-01'),
    ]);
    const rows = fixture.nativeElement.querySelectorAll('.trend-details tbody tr');
    expect(rows).toHaveLength(60);
    expect(rows[0].querySelectorAll('td')[1].textContent.trim()).toBe('1');
    expect(rows[rows.length - 1].querySelectorAll('td')[1].textContent.trim()).toBe('2');
    expect(fixture.nativeElement.querySelector('.trend-value').textContent).toContain('2');
    const points = fixture.nativeElement.querySelectorAll('.trend-point');
    expect(Number(points[points.length - 1].getAttribute('cx'))).toBeCloseTo(
      5 + (59 * 690) / 365,
    );
    const axisLabels = fixture.nativeElement.querySelectorAll('.axis-labels span');
    expect(axisLabels[0].textContent).toContain(formatDate(new Date(2028, 0, 1)));
    expect(axisLabels[axisLabels.length - 1].textContent).toContain(
      formatDate(new Date(2028, 11, 31)),
    );
  });

  it('counts all statuses through today and resets automatically at the new year', () => {
    fixture.destroy();
    expect(http.match(() => true).every((request) => request.cancelled)).toBe(true);
    vi.setSystemTime(new Date(2026, 11, 31, 23, 59));
    fixture = TestBed.createComponent(Overview);
    fixture.detectChanges();
    const orders = [
      order('Open', '2026-12-30', 'Medium', 1),
      order('Completed', '2026-12-31', 'Medium', 1),
      order('Open', '2025-12-31', 'Medium', 1),
      order('Open', '2027-01-01', 'Medium', 1),
    ];
    const pm = [record(new Date(2026, 11, 31, 23, 59, 30), true, 1)];
    const om = [
      record(new Date(2026, 0, 1, 0), false, 1),
      record(new Date(2027, 0, 1, 23), false, 1),
    ];
    const assets = [{ id: 1, status: 'ACTIVE', category_id: 1 }];
    const categories = [{ id: 1, name: 'ปั๊ม' }];
    flushData(orders, assets, pm, om, categories);
    expect(
      fixture.nativeElement.querySelectorAll('.metric-card strong')[2].textContent.trim(),
    ).toBe('4');
    expect(fixture.nativeElement.querySelector('.category-value').textContent.trim()).toBe('4');
    expect(fixture.nativeElement.querySelector('.work-order-chart').textContent).toContain('รวม 4');
    expect(fixture.nativeElement.querySelector('.trend-value').textContent).toContain('4');
    expect(fixture.nativeElement.querySelectorAll('.trend-point')).toHaveLength(365);

    vi.advanceTimersByTime(60_000);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('กำลังโหลดข้อมูลภาพรวม');
    flushData(orders, assets, pm, om, categories);
    expect(
      fixture.nativeElement.querySelectorAll('.metric-card strong')[2].textContent.trim(),
    ).toBe('2');
    expect(fixture.nativeElement.querySelector('.category-value').textContent.trim()).toBe('2');
    expect(fixture.nativeElement.querySelector('.work-order-chart').textContent).toContain('รวม 2');
    expect(fixture.nativeElement.querySelector('.trend-value').textContent).toContain('2');
    const points = fixture.nativeElement.querySelectorAll('.trend-point');
    expect(points).toHaveLength(1);
    expect(points[0].getAttribute('cx')).toBe('5');
    expect(points[0].getAttribute('cy')).not.toContain('NaN');
    expect(fixture.nativeElement.querySelectorAll('.axis-labels span')).toHaveLength(5);
    expect(fixture.nativeElement.querySelector('.trend-area').getAttribute('points')).toBe('');
  });

  it('combines year-to-date work types into three statuses and reports unknown statuses', () => {
    flushData(
      [
        order('Open', '2026-01-01'),
        order('Assigned', '2026-03-04'),
        order('In progress', '2026-02-01'),
        order('Completed', '2026-03-03'),
        order('Unexpected', '2026-03-02'),
        order('Completed', '2025-12-31'),
        order('Completed', '2026-03-05'),
        order('Open', '2026-02-31'),
      ],
      [],
      [
        record(new Date(2026, 2, 1, 9)),
        record(new Date(2026, 2, 1, 9), false, null, 'ตรวจแล้ว'),
        record(new Date(2026, 2, 1, 9), true, null, 'ตรวจแล้ว'),
      ],
      [
        record(new Date(2026, 2, 4, 9)),
        record(new Date(2026, 2, 4, 9), false, null, 'ซ่อมอยู่'),
        record(new Date(2026, 2, 4, 9), false, null, '   '),
        record(new Date(2026, 2, 4, 9), true, null, 'ซ่อมเสร็จ'),
      ],
    );
    const chart = fixture.nativeElement.querySelector('.work-order-chart') as HTMLElement;
    expect(chart.textContent).toContain('รวม 12');
    expect(
      fixture.nativeElement.querySelectorAll('.metric-card strong')[2].textContent.trim(),
    ).toBe('12');
    const rows = Array.from(chart.querySelectorAll('.legend-row'), (row) => [
      row.querySelectorAll('span')[1].textContent?.trim(),
      row.querySelector('strong')?.textContent?.trim(),
    ]);
    expect(rows).toEqual([
      ['เปิดงาน', '4 (33.3%)'],
      ['กำลังดำเนินการ', '4 (33.3%)'],
      ['ปิดงาน', '3 (25%)'],
    ]);
    expect(chart.querySelector('.donut-chart strong')?.textContent?.trim()).toBe('25%');
    expect(chart.textContent).toContain('มี 1 งานที่ไม่สามารถจัดสถานะได้');
  });

  it('groups year-to-date jobs by their actual equipment category, including zero and unclassified categories', () => {
    flushData(
      [
        order('Open', '2026-01-01', 'Medium', 1),
        order('Completed', '2026-03-04', 'Medium', 2),
        order('Open', '2026-02-01'),
        order('Open', '2026-02-01', 'Medium', 999),
        order('Open', '2026-02-01', 'Medium', 4),
        order('Open', '2026-02-01', 'Medium', 5),
        order('Open', '2026-03-05', 'Medium', 1),
        order('Open', '2025-12-31', 'Medium', 3),
        order('Open', '2026-02-31', 'Medium', 3),
      ],
      [
        { id: 1, category_id: 10, status: 'ACTIVE' },
        { id: 2, category_id: 10, status: 'ACTIVE' },
        { id: 3, category_id: 20, status: 'ACTIVE' },
        { id: 4, category_id: null, status: 'ACTIVE' },
        { id: 5, category_id: 99, status: 'ACTIVE' },
      ],
      [record(new Date(2026, 0, 1, 9), true, 3)],
      [record(new Date(2026, 2, 4, 23), false, 3)],
      [
        { id: 10, name: 'ปั๊ม' },
        { id: 20, name: 'แผงไฟ' },
        { id: 30, name: 'เครื่องปั่น' },
      ],
    );
    const columns = Array.from(
      fixture.nativeElement.querySelectorAll('.category-column') as NodeListOf<HTMLElement>,
    );
    expect(
      columns.map((column) => [
        column.querySelector('.category-label')?.textContent?.trim(),
        column.querySelector('.category-value')?.textContent?.trim(),
      ]),
    ).toEqual([
      ['ปั๊ม', '2'],
      ['แผงไฟ', '2'],
      ['เครื่องปั่น', '0'],
      ['ไม่ระบุหมวดหมู่', '1'],
      ['ไม่พบเครื่องจักร', '2'],
      ['ไม่พบหมวดหมู่', '1'],
    ]);
    expect(
      fixture.nativeElement.querySelectorAll('.metric-card strong')[2].textContent.trim(),
    ).toBe('8');
    const chart = fixture.nativeElement.querySelector('.category-chart');
    expect(chart.textContent).toContain('รวม 8 งาน');
    expect(chart.textContent).toContain('นับ 2 งานที่ไม่ได้ผูกหรือไม่พบเครื่องจักรไว้ในหมวดหมู่แยก');
    expect(chart.textContent).toContain(
      'นับ 1 งานที่ไม่พบหมวดหมู่ของเครื่องจักรไว้ในหมวดหมู่แยก',
    );
    expect(columns[0].querySelector<HTMLElement>('.category-bar')?.style.height).toBe('50%');
  });

  it('scales the vertical axis to fit the highest category count', () => {
    flushData(
      Array.from({ length: 9 }, () => order('Open', '2026-03-04', 'Medium', 1)),
      [{ id: 1, category_id: 10, status: 'ACTIVE' }],
      [],
      [],
      [{ id: 10, name: 'ปั๊ม' }],
    );
    const ticks = Array.from(
      fixture.nativeElement.querySelectorAll('.category-y-axis span') as NodeListOf<HTMLElement>,
      (tick) => tick.textContent?.trim(),
    );
    expect(ticks).toEqual(['12', '9', '6', '3', '0']);
    expect((fixture.nativeElement.querySelector('.category-bar') as HTMLElement).style.height).toBe(
      '75%',
    );
  });

  it('reports category load failure rather than rendering an incomplete chart', () => {
    http
      .expectOne(`${environment.apiUrl}/category/`)
      .flush({ error: 'โหลดหมวดหมู่ไม่สำเร็จ' }, { status: 503, statusText: 'Unavailable' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('โหลดหมวดหมู่ไม่สำเร็จ');
    expect(fixture.nativeElement.querySelector('.category-chart')).toBeNull();
  });

  it('shows a load error instead of misleading zeroes and retries all sources', () => {
    http
      .expectOne(`${environment.apiUrl}/asset/`)
      .flush({ error: 'โหลดเครื่องจักรไม่สำเร็จ' }, { status: 503, statusText: 'Unavailable' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('โหลดเครื่องจักรไม่สำเร็จ');
    expect(fixture.nativeElement.querySelector('.metric-grid')).toBeNull();
    expect(http.match(() => true).every((request) => request.cancelled)).toBe(true);
    const retry = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.trim() === 'ลองอีกครั้ง');
    expect(retry).toBeDefined();
    retry?.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('กำลังโหลดข้อมูลภาพรวม');
    flushData([order('Open', '2026-03-04')]);
    expect(fixture.nativeElement.querySelector('.metric-card strong').textContent.trim()).toBe('1');
  });
});
