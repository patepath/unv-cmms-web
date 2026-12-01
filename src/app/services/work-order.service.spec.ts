import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { WorkOrder, WorkOrderService } from './work-order.service';

describe('WorkOrderService', () => {
  it('loads technician choices from the work order endpoint', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const http = TestBed.inject(HttpTestingController);
    const service = TestBed.inject(WorkOrderService);
    const technicians = [{ id: 1, username: 'tech', fullName: 'ช่าง', isActive: true }];
    service.getTechnicians().subscribe((result) => expect(result).toEqual(technicians));
    const request = http.expectOne(`${environment.apiUrl}/workOrder/technicians`);
    expect(request.request.method).toBe('GET');
    request.flush(technicians);
    http.verify();
  });

  it('loads the selected work order from its detail endpoint', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const http = TestBed.inject(HttpTestingController);
    const service = TestBed.inject(WorkOrderService);
    const order: WorkOrder = {
      id: 5, title: 'repair', assetId: null, priority: 'High', assignee: 'Unassigned',
      status: 'Completed', scheduledDate: '2026-03-02', time: '09:00',
      details: 'inspect', workLog: 'fixed', createdAt: '', updatedAt: '',
    };
    let result: WorkOrder | undefined;
    service.getById(5).subscribe((value) => { result = value; });
    const request = http.expectOne(`${environment.apiUrl}/workOrder/5`);
    expect(request.request.method).toBe('GET');
    request.flush(order);
    expect(result).toEqual(order);
    http.verify();
  });
});
