import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnChanges, Output } from '@angular/core';
import { OMChecklist, OMChecklistItem, ServiceRecord } from '../../interface';
import templates from './om-checklist-templates.json';

const categoryForms: Record<string, string> = {
  'เครื่องสูบน้ำแบบจุ่ม': '05',
  'ปั้มจุ่ม': '05',
  'ปั้มจุ่ม': '05',
  'submersible pump': '05',
  'เครื่องเติมอากาศแบบกังหันตีน้ำ': '06',
  'กังหันตีน้ำ': '06',
  'paddle wheel aerator': '06',
  'เครื่องกำเนิดไฟฟ้า': '07',
  'generator': '07',
  'ระบบไฟฟ้า (mdb, emdb, db, edb)': '09',
  'ตู้ไฟฟ้า': '09',
  'electrical system: mdb, emdb, db, edb': '09',
  'ระบบแจ้งเหตุเพลิงไหม้': '10',
  'แจ้งเหตุเพลิงไหม้': '10',
  'fire alarm system': '10',
  'transfer pump': '11',
  'ปั้มส่งน้ำ': '11',
  'เครื่องสูบน้ำเสริมแรงดัน': '12',
  'ปั้มเพิ่มแรงดัน': '12',
  'booster pump': '12',
  'เครื่องสูบน้ำระบายน้ำ (ไฟฟ้า)': '13',
  'สูบน้ำระบบไฟฟ้า': '13',
  'electric drain pump': '13',
  'เครื่องสูบน้ำระบายน้ำ (เครื่องยนต์ดีเซล)': '14',
  'สูบน้ำระบบเครื่องยนต์': '14',
  'diesel engine drain pump': '14',
  'เครื่องสูบน้ำรดน้ำต้นไม้': '15',
  'สปริงเกอร์': '15',
  'garden irrigation pump': '15',
  'sprinkler pump': '15',
  'เครื่องสูบน้ำดับเพลิง': '16',
  'ดับเพลิงชะลอน้ำ': '16',
  'ปั้มดับเพลิง': '16',
  'fire pump': '16',
  'เครื่องสูบน้ำรักษาแรงดัน': '17',
  'jockey pump': '17',
  'เครื่องเติมอากาศ': '18',
  'ปั้มเติมอากาศ': '18',
  'air pump': '18',
  'roots blower': '18',
};

@Component({
  selector: 'app-om-checklist',
  templateUrl: './om-checklist.html',
  styleUrl: './om-checklist.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OmChecklistComponent implements OnChanges {
  @Input({ required: true }) record!: ServiceRecord;
  @Input({ required: true }) categoryName = '';
  @Input() disabled = false;
  @Input() saveButtonLabel = 'บันทึกการปฏิบัติงาน';
  @Output() readonly checklistChange = new EventEmitter<OMChecklist>();

  protected checklist: OMChecklist | null = null;
  private recordId: number | null = null;
  private dirty = false;

  ngOnChanges(): void {
    if (this.recordId !== this.record.id) {
      this.recordId = this.record.id;
      this.dirty = false;
      this.checklist = this.record.omChecklist ?? this.createChecklist();
    } else if (this.record.omChecklist && JSON.stringify(this.record.omChecklist) === JSON.stringify(this.checklist)) {
      this.dirty = false;
    }
  }

  hasUnsavedChanges(): boolean {
    return this.dirty;
  }

  protected update(index: number, field: 'status' | 'measuredValue' | 'remarks', event: Event): void {
    if (!this.checklist || this.record.isCompleted || this.disabled) return;
    const value = (event.target as HTMLInputElement | HTMLSelectElement).value;
    if (field === 'status' && value !== '' && value !== 'normal' && value !== 'abnormal' && value !== 'not_applicable') return;
    const items = this.checklist.items.map((item, i): OMChecklistItem =>
      i === index ? { ...item, [field]: value } : item,
    );
    this.checklist = { ...this.checklist, items };
    this.dirty = true;
    this.checklistChange.emit(this.checklist);
  }

  private createChecklist(): OMChecklist | null {
    const code = categoryForms[this.categoryName.trim().toLowerCase()];
    const template = templates.find((entry) => entry.code === `FO-BGM-MAN-${code}`);
    if (!template) return null;
    return {
      formCode: template.code,
      formName: template.name,
      items: template.items.map((item) => ({
        ...item, status: '', measuredValue: '', remarks: '',
      })),
    };
  }
}
