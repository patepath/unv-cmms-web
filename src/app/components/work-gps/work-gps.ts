import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, input, signal } from '@angular/core';
import { Asset, GpsCoordinates } from '../../interface';

@Component({
  selector: 'app-work-gps',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <strong>พิกัด GPS ปัจจุบัน</strong>
    @if (isLocating()) {
      <p role="status">กำลังรับพิกัด...</p>
    } @else if (workGps(); as gps) {
      <p>{{ gps.latitude.toFixed(6) }}, {{ gps.longitude.toFixed(6) }}</p>
      @let distance = distanceFromAsset();
      @if (distance === null) {
        <p class="error" role="alert">ไม่พบพิกัดเครื่องจักรที่ใช้เปรียบเทียบ</p>
      } @else if (distance > 30) {
        <p class="error" role="alert">พิกัดการทำงานไม่อยู่ในระยะของเครื่องจักร (เกิน 30 เมตร)</p>
      }
    } @else if (gpsError()) {
      <p class="error" role="alert">{{ gpsError() }}</p>
    }
  `,
  styles: `
    :host {
      display: block;
      color: #4b5a53;
      font-size: 13px;
    }
    p {
      margin: 7px 0 0;
    }
    .error {
      padding: 13px;
      border-radius: 10px;
      background: #fff0eb;
      color: #a3371b;
      text-align: center;
    }
  `,
})
export class WorkGps implements OnInit {
  readonly asset = input.required<Asset>();
  protected readonly workGps = signal<GpsCoordinates | null>(null);
  protected readonly isLocating = signal(true);
  protected readonly gpsError = signal('');
  private readonly destroyRef = inject(DestroyRef);

  protected readonly distanceFromAsset = computed(() => {
    const gps = this.workGps();
    const { latitude, longitude } = this.asset();
    if (
      !gps ||
      latitude == null ||
      longitude == null ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      Math.abs(latitude) > 90 ||
      Math.abs(longitude) > 180
    ) {
      return null;
    }

    const radians = Math.PI / 180;
    const latitudeDifference = (gps.latitude - latitude) * radians;
    const longitudeDifference = (gps.longitude - longitude) * radians;
    const a =
      Math.sin(latitudeDifference / 2) ** 2 +
      Math.cos(latitude * radians) *
        Math.cos(gps.latitude * radians) *
        Math.sin(longitudeDifference / 2) ** 2;
    return 2 * 6371000 * Math.asin(Math.sqrt(Math.min(1, a)));
  });

  ngOnInit(): void {
    if (!navigator.geolocation) {
      this.gpsError.set('อุปกรณ์ไม่รองรับ GPS หรือเบราว์เซอร์ไม่อนุญาตให้เข้าถึงตำแหน่ง');
      this.isLocating.set(false);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (this.destroyRef.destroyed) return;
        if (
          !Number.isFinite(position.coords.latitude) ||
          !Number.isFinite(position.coords.longitude) ||
          Math.abs(position.coords.latitude) > 90 ||
          Math.abs(position.coords.longitude) > 180
        ) {
          this.gpsError.set('พิกัด GPS ที่ได้รับไม่ถูกต้อง');
          this.isLocating.set(false);
          return;
        }
        this.workGps.set({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
        this.isLocating.set(false);
      },
      (error) => {
        if (this.destroyRef.destroyed) return;
        const messages: Record<number, string> = {
          1: 'ผู้ใช้ไม่อนุญาตการเข้าถึงตำแหน่ง',
          2: 'ไม่สามารถระบุตำแหน่งได้',
          3: 'ขอพิกัดใช้เวลานานเกินไป',
        };
        this.gpsError.set(messages[error.code] ?? 'ไม่สามารถรับพิกัด GPS ได้');
        this.isLocating.set(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    );
  }
}
