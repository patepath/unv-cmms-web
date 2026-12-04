import { HttpErrorResponse } from '@angular/common/http';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  OnDestroy,
  OnInit,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { User as UserRecord, UserService } from '../../services/user.service';

interface UserTable {
  clear(): UserTable;
  rows: { add(rows: string[][]): UserTable };
  draw(): UserTable;
  destroy(): void;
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

  constructor(
    private userService: UserService,
    private router: Router,
    private changeDetector: ChangeDetectorRef,
  ) {}

  ngOnInit(): void {
    this.request = this.userService.get().subscribe({
      next: (users) => {
        this.users = users;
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
        { targets: [0], width: '12em'},
        { targets: [3], width: '8em', className: 'dt-center' }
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

    table.on('click', 'tbody tr', (event) => {
      const user = this.users[table.row(event.currentTarget).index()];
      if (user) {
        void this.router.navigate(['/admin/user-form'], { queryParams: { id: user.id } });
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
    this.table?.clear().rows.add(rows).draw();
  }
}
