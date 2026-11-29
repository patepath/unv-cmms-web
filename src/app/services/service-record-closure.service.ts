import { HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ServiceRecord } from '../interface';
import { AuthService } from './auth.service';
import { ServiceRecordService } from './service-record.service';

@Injectable()
export class ServiceRecordClosure {
  private readonly auth = inject(AuthService);
  private readonly service = inject(ServiceRecordService);
  private readonly destroyRef = inject(DestroyRef);

  readonly pendingIds = signal<Set<number>>(new Set());
  readonly error = signal('');

  close(
    record: ServiceRecord,
    hasUnsavedChanges: boolean,
    onSuccess: (record: ServiceRecord) => void,
  ): void {
    const user = this.auth.currentUser();
    if (
      !user?.isActive ||
      user.role !== 'Administrator' ||
      record.isCompleted ||
      this.pendingIds().has(record.id)
    ) {
      return;
    }
    const message = hasUnsavedChanges
      ? `ยืนยันการปิดงาน ${record.recordType}? การแก้ไขที่ยังไม่บันทึกจะสูญหาย`
      : `ยืนยันการปิดงาน ${record.recordType}?`;
    if (!confirm(message)) return;
    this.error.set('');
    this.pendingIds.update((ids) => new Set(ids).add(record.id));
    this.service
      .update(record.id, { isCompleted: true })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.finish(record.id);
          onSuccess(updated);
        },
        error: (error: HttpErrorResponse) => {
          this.finish(record.id);
          this.error.set(error.error?.error ?? `ไม่สามารถปิดงาน ${record.recordType} ได้`);
          if (error.status === 401 || error.status === 403) this.auth.refresh();
        },
      });
  }

  private finish(id: number): void {
    this.pendingIds.update((ids) => {
      const next = new Set(ids);
      next.delete(id);
      return next;
    });
  }
}
