import { HttpErrorResponse } from '@angular/common/http';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  OnDestroy,
  OnInit,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { User as UserRecord, UserService } from '../../services/user.service';

interface UserTable {
  clear(): UserTable;
  rows: { add(rows: string[][]): UserTable };
  draw(resetPaging?: boolean | 'page'): UserTable;
  destroy(): void;
  page(): number;
  page(page: number): UserTable;
  on(event: string, callback: () => void): void;
  on(event: string, selector: string, callback: (event: Event) => void): void;
  row(element: EventTarget | null): { index(): number };
}

declare const $: {
  (selector: string): { DataTable(options?: object): UserTable };
  fn: { dataTable: { render: { text(): unknown } } };
};

@Component({
  selector: 'app-user',
  imports: [RouterLink],
  templateUrl: './user.html',
  styleUrl: './user.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class User implements OnInit, AfterViewInit, OnDestroy {
  public errorMessage = '';
  public isLoading = true;
  private users: UserRecord[] = [];
  private table?: UserTable;
  private request?: Subscription;
  private requestedPage = 0;
  private hasLoadedUsers = false;
  private restorePage = true;

  constructor(
    private userService: UserService,
    private route: ActivatedRoute,
    private router: Router,
    private changeDetector: ChangeDetectorRef,
  ) {}

  ngOnInit(): void {
    const rawPage = this.route.snapshot.queryParamMap.get('page');
    const page = rawPage === null ? 0 : Number(rawPage);
    this.requestedPage = Number.isSafeInteger(page) && page >= 0 ? page : 0;

    this.request = this.userService.get().subscribe({
      next: (users) => {
        this.users = users;
        this.hasLoadedUsers = true;
        this.isLoading = false;
        this.refreshTable();
        this.changeDetector.markForCheck();
      },
      error: (error: HttpErrorResponse) => {
        this.errorMessage = error.error?.error ?? 'ไม่สามารถโหลดรายชื่อผู้ใช้งานได้';
        this.isLoading = false;
        this.changeDetector.markForCheck();
      },
    });
  }

  ngAfterViewInit(): void {
    this.table = $('#users-table').DataTable({
      dom: 'Bfrtip',
      buttons: ['copy', 'csv', 'excel', 'print'],
      columnDefs: [
        { targets: '_all', render: $.fn.dataTable.render.text() },
        { targets: [0], width: '12em' },
        { targets: [3], width: '8em', className: 'dt-center' },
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
      pageLength: 10,
      pagingType: 'full_numbers',
    });

    const table = this.table;

    table.on('page.dt', () => {
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { page: table.page() },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    });

    table.on('click', 'tbody tr', (event) => {
      const user = this.users[table.row(event.currentTarget).index()];
      if (user) {
        void this.router.navigate(['/admin/user-form'], {
          queryParams: { id: user.id, page: table.page() },
        });
      }
    });

    this.refreshTable();
  }

  ngOnDestroy(): void {
    this.request?.unsubscribe();
    this.table?.destroy();
  }

  private refreshTable(): void {
    const rows = this.users.map((user) => [
      user.username,
      user.fullName,
      user.role,
      user.isActive ? 'ใช้งาน' : 'ไม่ใช้งาน',
    ]);
    if (!this.table) return;

    this.table.clear().rows.add(rows).draw(false);
    if (this.hasLoadedUsers && this.restorePage) {
      this.table.page(this.requestedPage).draw('page');
      this.restorePage = false;
    }
  }
}
