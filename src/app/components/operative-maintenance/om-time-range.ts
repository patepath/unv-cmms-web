import { AbstractControl, ValidationErrors } from '@angular/forms';

export const latestSameDayStartTime = '22:59';

function minutesFromTime(value: unknown): number | null {
  if (typeof value !== 'string') return null;
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

const latestSameDayStartMinutes = minutesFromTime(latestSameDayStartTime) ?? 0;

export function sameDayStartTimeValidator(control: AbstractControl): ValidationErrors | null {
  if (!control.value) return null;
  const minutes = minutesFromTime(control.value);
  if (minutes === null) return { invalidTime: true };
  return minutes > latestSameDayStartMinutes ? { startTimePastLimit: true } : null;
}

export function sameDayTimeRangeValidator(control: AbstractControl): ValidationErrors | null {
  const start = control.get('startTime')?.value;
  const end = control.get('endTime')?.value;
  if (!start || !end) return null;
  const startMinutes = minutesFromTime(start);
  const endMinutes = minutesFromTime(end);
  return startMinutes !== null && endMinutes !== null && endMinutes > startMinutes
    ? null
    : { invalidTimeRange: true };
}

export function oneHourLater(time: string): string | null {
  const minutes = minutesFromTime(time);
  if (minutes === null || minutes + 60 >= 24 * 60) return null;
  const endMinutes = minutes + 60;
  const hours = String(Math.floor(endMinutes / 60)).padStart(2, '0');
  const remainingMinutes = String(endMinutes % 60).padStart(2, '0');
  return `${hours}:${remainingMinutes}`;
}
