import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { ServiceRecord } from '../interface';

export interface Attachment {
  id: number;
  serviceRecordId: number;
  fileName: string;
  filePath: string;
  fileSize: number;
  fileType: string;
  createdAt: string;
}

@Injectable({ providedIn: 'root' })
export class ServiceRecordService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/serviceRecord/`;
  private readonly attachmentUrl = `${environment.apiUrl}/attachment/`;

  get(type: 'PM' | 'OM'): Observable<ServiceRecord[]> {
    return this.http.get<ServiceRecord[]>(this.url, { params: { type } });
  }

  getById(id: number): Observable<ServiceRecord> {
    return this.http.get<ServiceRecord>(`${this.url}${id}`);
  }

  getByAssetIdAndType(assetId: number, type: 'PM' | 'OM'): Observable<ServiceRecord[]> {
    return this.http.get<ServiceRecord[]>(`${this.url}asset/${assetId}`, { params: { type } });
  }

  create(
    draft: Pick<ServiceRecord, 'assetId' | 'recordType' | 'serviceDate' | 'details'> &
      Partial<Pick<ServiceRecord, 'endDate'>>,
  ) {
    return this.http.post<ServiceRecord>(this.url, draft);
  }

  createRepeated(
    draft: Pick<ServiceRecord, 'assetId' | 'recordType' | 'serviceDate' | 'details'> & {
      repeatInterval: string;
      repeatEndDate: string;
    },
  ): Observable<ServiceRecord[]> {
    return this.http.post<ServiceRecord[]>(`${this.url}repeat`, draft);
  }

  update(
    id: number,
    draft: Partial<
      Pick<
        ServiceRecord,
        'assetId' | 'recordType' | 'serviceDate' | 'details' | 'workLog' | 'endDate' |
        'isCompleted' | 'completedAt' | 'latitude' | 'longitude' | 'omChecklist'
      >
    >,
  ): Observable<ServiceRecord> {
    return this.http.put<ServiceRecord>(`${this.url}${id}`, draft);
  }

  uploadAttachments(
    serviceRecordId: number,
    files: File[],
  ): Observable<{ uploaded: Attachment[]; failed: string[] }> {
    const formData = new FormData();
    files.forEach((file) => {
      formData.append('files', file);
    });
    return this.http.post<{ uploaded: Attachment[]; failed: string[] }>(
      `${this.attachmentUrl}${serviceRecordId}/multiple`,
      formData,
    );
  }

  getAttachments(serviceRecordId: number): Observable<Attachment[]> {
    return this.http.get<Attachment[]>(`${this.attachmentUrl}${serviceRecordId}`);
  }

  deleteAttachment(id: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.attachmentUrl}${id}`);
  }

  getAttachmentDownloadUrl(id: number): string {
    return `${this.attachmentUrl}download/${id}`;
  }
}
