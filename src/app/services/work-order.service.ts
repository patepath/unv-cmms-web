import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { Attachment } from './service-record.service';

export type WorkOrderStatus = 'Open' | 'Assigned' | 'In progress' | 'Completed';
export const WORK_ORDER_TECHNICIANS = ['Unassigned', 'Narin K.', 'Mali P.', 'Somchai T.'];

export type WorkOrder = {
  id: number;
  title: string;
  assetId: number | null;
  priority: 'Low' | 'Medium' | 'High';
  assignee: string;
  status: WorkOrderStatus;
  scheduledDate: string;
  time: string;
  details: string;
  workLog: string;
  latitude?: number | null;
  longitude?: number | null;
  distanceMeters?: number | null;
  completedAt?: string | null;
  createdAt: string;
  updatedAt: string;
};

export interface WorkOrderAttachment extends Omit<Attachment, 'serviceRecordId'> {
  workOrderId: number;
}

export type WorkOrderTechnician = {
  id: number;
  username: string;
  fullName: string;
  isActive: boolean;
};

@Injectable({ providedIn: 'root' })
export class WorkOrderService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/workOrder/`;
  private readonly attachmentUrl = `${environment.apiUrl}/workOrderAttachment/`;

  get(): Observable<WorkOrder[]> {
    return this.http.get<WorkOrder[]>(this.url);
  }

  getById(id: number): Observable<WorkOrder> {
    return this.http.get<WorkOrder>(`${this.url}${id}`);
  }

  getTechnicians(): Observable<WorkOrderTechnician[]> {
    return this.http.get<WorkOrderTechnician[]>(`${this.url}technicians`);
  }

  create(
    draft: Pick<
      WorkOrder,
      'title' | 'assetId' | 'priority' | 'assignee' | 'status' | 'scheduledDate' | 'time' | 'details'
    >,
  ): Observable<WorkOrder> {
    return this.http.post<WorkOrder>(this.url, draft);
  }

  update(
    id: number,
    draft: Partial<Omit<WorkOrder, 'id' | 'createdAt' | 'updatedAt' | 'distanceMeters'>>,
  ): Observable<WorkOrder> {
    return this.http.put<WorkOrder>(`${this.url}${id}`, draft);
  }

  uploadAttachments(
    id: number,
    files: File[],
  ): Observable<{ uploaded: WorkOrderAttachment[]; failed: string[] }> {
    const formData = new FormData();
    files.forEach((file) => formData.append('files', file));
    return this.http.post<{ uploaded: WorkOrderAttachment[]; failed: string[] }>(
      `${this.attachmentUrl}${id}/multiple`,
      formData,
    );
  }

  getAttachments(id: number): Observable<WorkOrderAttachment[]> {
    return this.http.get<WorkOrderAttachment[]>(`${this.attachmentUrl}${id}`);
  }

  deleteAttachment(id: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.attachmentUrl}${id}`);
  }

  getAttachmentDownloadUrl(id: number): string {
    return `${this.attachmentUrl}download/${id}`;
  }
}
