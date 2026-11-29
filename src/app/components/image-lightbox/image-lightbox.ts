import { DOCUMENT } from '@angular/common';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnDestroy,
  Output,
  ViewChild,
  inject,
  signal,
} from '@angular/core';
import { SafeUrl } from '@angular/platform-browser';

@Component({
  selector: 'app-image-lightbox',
  templateUrl: './image-lightbox.html',
  styleUrl: './image-lightbox.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ImageLightbox implements AfterViewInit, OnDestroy {
  @Input({ required: true }) src!: string | SafeUrl;
  @Input({ required: true }) alt!: string;
  @Output() readonly closed = new EventEmitter<void>();
  @ViewChild('dialog') private dialog?: ElementRef<HTMLDivElement>;

  private readonly document = inject(DOCUMENT);
  private previousFocus: HTMLElement | null = null;
  protected readonly zoom = signal(1);

  ngAfterViewInit(): void {
    const activeElement = this.document.activeElement;
    this.previousFocus = activeElement instanceof HTMLElement ? activeElement : null;
    this.dialog?.nativeElement.focus();
  }

  ngOnDestroy(): void {
    if (this.previousFocus?.isConnected) this.previousFocus.focus();
  }

  protected zoomIn(): void {
    this.zoom.update((zoom) => Math.min(zoom + 0.25, 4));
  }

  protected zoomOut(): void {
    this.zoom.update((zoom) => Math.max(zoom - 0.25, 0.5));
  }

  protected resetZoom(): void {
    this.zoom.set(1);
  }
}
