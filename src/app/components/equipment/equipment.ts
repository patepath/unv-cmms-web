import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Asset, GpsCoordinates } from '../../interface';
import { AssetService } from '../../services/asset.service';

@Component({
  selector: 'app-equipment',
  imports: [RouterLink],
  templateUrl: './equipment.html',
  styleUrl: './equipment.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Equipment {
  private readonly assetService = inject(AssetService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly asset = signal<Asset | null>(null);
  protected readonly equipmentCode = signal('');
  protected readonly hasRouteCode = signal(false);
  protected readonly isLoading = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly gpsCoordinates = signal<GpsCoordinates | null>(null);
  protected readonly gpsError = signal('');
  protected readonly isLocating = signal(false);
  protected readonly isSavingGps = signal(false);
  protected readonly gpsMessage = signal('');
  protected readonly gpsSaveError = signal('');
  private loadSequence = 0;

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const equipmentCode = params.get('equipmentCode')?.trim() ?? '';
      this.equipmentCode.set(equipmentCode);
      this.hasRouteCode.set(Boolean(equipmentCode));
      if (equipmentCode) {
        this.loadAsset(equipmentCode);
      } else {
        this.loadSequence++;
        this.asset.set(null);
        this.gpsCoordinates.set(null);
        this.isLocating.set(false);
        this.isSavingGps.set(false);
        this.gpsMessage.set('');
        this.gpsSaveError.set('');
        this.gpsError.set('');
        this.errorMessage.set('');
      }
    });
  }

  protected updateEquipmentCode(event: Event): void {
    this.equipmentCode.set((event.target as HTMLInputElement).value);
  }

  protected submitSearch(event: Event): void {
    event.preventDefault();
    const equipmentCode = this.equipmentCode().trim();
    if (!equipmentCode) {
      this.asset.set(null);
      this.errorMessage.set('กรุณากรอกรหัสเครื่องจักร');
      return;
    }

    this.hasRouteCode.set(true);
    void this.router.navigate(['/equipment', equipmentCode], { replaceUrl: true });
  }

  protected reload(): void {
    const equipmentCode = this.equipmentCode().trim();
    if (equipmentCode) {
      this.loadAsset(equipmentCode);
    }
  }

  protected buildingCodes(asset: Asset): string {
    return asset.buildings.map((building) => building.code).join(', ') || '-';
  }

  protected buildingNames(asset: Asset): string {
    return asset.buildings.map((building) => building.name).join(', ') || '-';
  }

  protected saveCurrentGps(): void {
    if (!this.asset() || this.isLocating() || this.isSavingGps()) return;
    this.isSavingGps.set(true);
    this.gpsMessage.set('');
    this.gpsSaveError.set('');
    this.loadGpsCoordinates(this.loadSequence, true);
  }

  private loadAsset(equipmentCode: string): void {
    const sequence = ++this.loadSequence;
    this.isLoading.set(true);
    this.errorMessage.set('');
    this.asset.set(null);
    this.gpsCoordinates.set(null);
    this.gpsError.set('');
    this.isLocating.set(false);
    this.isSavingGps.set(false);
    this.gpsMessage.set('');
    this.gpsSaveError.set('');
    this.assetService.getByEquipmentCode(equipmentCode).subscribe({
      next: (asset) => {
        if (sequence !== this.loadSequence) return;
        this.asset.set(asset);
        this.isLoading.set(false);
        if (asset.latitude != null && asset.longitude != null) {
          this.gpsCoordinates.set({ latitude: asset.latitude, longitude: asset.longitude });
        } else {
          this.loadGpsCoordinates(sequence);
        }
      },
      error: (error: HttpErrorResponse) => {
        if (sequence !== this.loadSequence) return;
        this.errorMessage.set(
          error.status === 404
            ? `ไม่พบเครื่องจักร ${equipmentCode}`
            : (error.error?.error ?? 'ไม่สามารถโหลดข้อมูลเครื่องจักรได้'),
        );
        this.isLoading.set(false);
      },
    });
  }

  private loadGpsCoordinates(sequence: number, save = false): void {
    this.gpsError.set('');

    if (!navigator.geolocation) {
      this.gpsError.set('อุปกรณ์ไม่รองรับ GPS');
      this.isSavingGps.set(false);
      return;
    }

    this.isLocating.set(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (sequence !== this.loadSequence || this.destroyRef.destroyed) return;
        const coordinates = {
          latitude: Number(position.coords.latitude.toFixed(6)),
          longitude: Number(position.coords.longitude.toFixed(6)),
        };
        const asset = this.asset();
        if (!save || asset?.latitude == null || asset.longitude == null) {
          this.gpsCoordinates.set(coordinates);
        }
        this.isLocating.set(false);
        if (save && asset) {
          this.assetService.updateGps(asset.id, coordinates).subscribe({
            next: (updated) => {
              if (sequence !== this.loadSequence || this.destroyRef.destroyed) return;
              this.asset.update((current) =>
                current?.id === asset.id
                  ? { ...current, latitude: updated.latitude, longitude: updated.longitude }
                  : current,
              );
              if (updated.latitude != null && updated.longitude != null) {
                this.gpsCoordinates.set({ latitude: updated.latitude, longitude: updated.longitude });
              }
              this.isSavingGps.set(false);
              this.gpsMessage.set('บันทึกพิกัดปัจจุบันแล้ว');
            },
            error: (error: HttpErrorResponse) => {
              if (sequence !== this.loadSequence || this.destroyRef.destroyed) return;
              this.isSavingGps.set(false);
              this.gpsSaveError.set(error.error?.error ?? 'ไม่สามารถบันทึกพิกัดได้');
            },
          });
        }
      },
      (error) => {
        if (sequence !== this.loadSequence || this.destroyRef.destroyed) return;
        const messages: Record<number, string> = {
          1: 'ผู้ใช้ไม่อนุญาตการเข้าถึงตำแหน่ง',
          2: 'ไม่สามารถระบุตำแหน่งได้',
          3: 'ขอพิกัดใช้เวลานานเกินไป',
        };
        this.gpsError.set(messages[error.code] ?? 'ไม่สามารถรับพิกัด GPS ได้');
        this.isLocating.set(false);
        this.isSavingGps.set(false);
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: save ? 0 : 30000,
      },
    );
  }
}
