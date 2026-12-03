import * as THREE from 'three';
import { HorrorAudio } from '../audio/horrorAudio';
import {
  AABBCollider,
  BASEMENT_Y,
  CabinetItemKind,
  DifficultyMode,
  FloorId,
  ReadableDocument,
  StorageCabinetSaveState,
} from '../types';

export type StorageCabinetStyle =
  | 'wood_classroom'
  | 'metal_utility'
  | 'medical_glass'
  | 'archive_display';

export interface CabinetShelfItem {
  id: string;
  cabinetId: string;
  floor: FloorId;
  kind: CabinetItemKind;
  label: string;
  labelAr: string;
  mesh: THREE.Group;
  worldPos: THREE.Vector3;
  collected: boolean;
  documentData?: ReadableDocument | null;
  cursedKeyId?: 'cursed_key_1' | 'cursed_key_2';
  photoMeta?: {
    id: string;
    title: string;
    caption: string;
    zone: string;
  } | null;
  propBanner?: string;
}

export interface StorageCabinet {
  id: string;
  style: StorageCabinetStyle;
  floor: FloorId;
  label: string;
  labelAr: string;
  zone: string;
  root: THREE.Group;
  leftDoorPivot: THREE.Group;
  rightDoorPivot: THREE.Group;
  frontNormal: THREE.Vector3;
  centerWorld: THREE.Vector3;
  isOpen: boolean;
  openAmount: number;
  targetOpen: number;
  items: CabinetShelfItem[];
  collider: AABBCollider;
}

export interface CabinetPromptResult {
  cabinet: StorageCabinet;
  item: CabinetShelfItem | null;
  kind: 'cabinet_open' | 'cabinet_close' | 'cabinet_item';
  promptText: string;
}

export interface CabinetInteractOutcome {
  handled: boolean;
  opened?: boolean;
  closed?: boolean;
  collectedKind?: CabinetItemKind;
  collectedLabel?: string;
  cursedKeyId?: 'cursed_key_1' | 'cursed_key_2';
  openedDocument?: ReadableDocument;
  discoveredPhoto?: {
    id: string;
    title: string;
    caption: string;
    floor: FloorId;
    zone: string;
  };
  statusBanner?: string;
}

export interface ReservedFurnitureBox {
  floor: FloorId;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

interface CabinetItemSpec {
  id: string;
  shelfIndex: 0 | 1 | 2; // 0 = bottom deck, 1 = middle shelf, 2 = upper shelf
  slotX: -0.29 | 0 | 0.29;
  kind: CabinetItemKind;
  label: string;
  labelAr: string;
  cursedKeyId?: 'cursed_key_1' | 'cursed_key_2';
  documentData?: Omit<ReadableDocument, 'collected'>;
  photoMeta?: { id: string; title: string; caption: string };
  propBanner?: string;
}

interface StorageCabinetSpec {
  id: string;
  style: StorageCabinetStyle;
  floor: FloorId;
  label: string;
  labelAr: string;
  zone: string;
  x: number;
  y: number;
  z: number;
  ry: number;
  items: CabinetItemSpec[];
}

const _tmpVec = new THREE.Vector3();
const _toItem = new THREE.Vector3();

function makeDoc(
  id: string,
  floor: FloorId,
  locationLabel: string,
  locationLabelAr: string,
  title: string,
  titleAr: string,
  bodyEn: string,
  bodyAr: string,
  extra?: {
    author?: string;
    authorAr?: string;
    dateLabel?: string;
    stamp?: string;
    clueHighlightEn?: string;
    clueHighlightAr?: string;
    isDisturbing?: boolean;
  }
): Omit<ReadableDocument, 'collected'> {
  return {
    id,
    sourceKind: 'cabinet_doc',
    floor,
    locationLabel,
    locationLabelAr,
    title,
    titleAr,
    bodyEn,
    bodyAr,
    author: extra?.author,
    authorAr: extra?.authorAr,
    dateLabel: extra?.dateLabel,
    stamp: extra?.stamp,
    clueHighlightEn: extra?.clueHighlightEn,
    clueHighlightAr: extra?.clueHighlightAr,
    isDisturbing: extra?.isDisturbing,
  };
}

function buildCabinetSpecsList(): StorageCabinetSpec[] {
  return [
    // ---------------- FLOOR 1 (9 Cabinets) ----------------
    {
      id: 'cab_f1_rec',
      style: 'wood_classroom',
      floor: 1,
      label: '1F Reception Supply Cabinet',
      labelAr: 'خزانة مستلزمات الاستقبال — الطابق ١',
      zone: 'Reception & Main Foyer',
      x: -14.58,
      y: 0,
      z: 24.5,
      ry: Math.PI / 2,
      items: [
        {
          id: 'cab_item_f1_rec_bat',
          shelfIndex: 2,
          slotX: -0.29,
          kind: 'battery',
          label: 'Flashlight Battery Cell',
          labelAr: 'بطارية مصباح يدوي',
        },
        {
          id: 'cab_item_f1_rec_doc',
          shelfIndex: 1,
          slotX: 0.29,
          kind: 'document',
          label: 'Night Watch Guard Shift Log',
          labelAr: 'سجل مناوبة الحارس الليلي',
          documentData: makeDoc(
            'cab_doc_f1_rec_watch',
            1,
            'Reception Supply Cabinet (1F)',
            'خزانة مستلزمات الاستقبال (الطابق ١)',
            'Night Watch Incident Log · 01:40 AM',
            'سجل حادثة الحراسة الليلية · ٠١:٤٠ صباحاً',
            'Guard Kareem reported heavy scraping inside the North Gym vents at 01:40 AM. Lockers along the West Hall are intact and hold a grown adult safely—provided your flashlight is off before it turns the corner.',
            'أبلغ الحارس كريم عن صوت احتكاك ثقيل داخل فتحات التهوية في الصالة الرياضية الشمالية عند الساعة ٠١:٤٠ صباحاً. الخزائن في الممر الغربي سليمة وتتسع لشخص بالغ بأمان—بشرط إطفاء المصباح اليدوي قبل التفاف المخلوق حول الزاوية.',
            {
              author: 'Campus Security Dispatch',
              authorAr: 'مكتب أمن المدرسة',
              dateLabel: 'NOV 14 · SHIFT B',
              stamp: 'SECURITY BRIEF',
              clueHighlightEn: 'Turn off your flashlight before hiding inside lockers.',
              clueHighlightAr: 'أطفئ المصباح اليدوي قبل الاختباء داخل الخزائن.',
            }
          ),
        },
        {
          id: 'cab_item_f1_rec_mug',
          shelfIndex: 0,
          slotX: 0,
          kind: 'harmless_prop',
          label: 'Cold Coffee Thermos',
          labelAr: 'ترمس قهوة باردة',
          propBanner: 'An abandoned security mug—still half full of cold, stale coffee.',
        },
      ],
    },
    {
      id: 'cab_f1_admin',
      style: 'wood_classroom',
      floor: 1,
      label: '1F Admin Key & Supply Closet',
      labelAr: 'خزانة الإدارة والمستلزمات — الطابق ١',
      zone: 'Admin Wing',
      x: 14.58,
      y: 0,
      z: 25.0,
      ry: -Math.PI / 2,
      items: [
        {
          id: 'cab_item_f1_adm_heal',
          shelfIndex: 2,
          slotX: 0,
          kind: 'healing_supply',
          label: 'Antiseptic Dressing Pack',
          labelAr: 'ضمادات ومطهر جروح',
        },
        {
          id: 'cab_item_f1_adm_photo',
          shelfIndex: 1,
          slotX: -0.29,
          kind: 'harmless_prop',
          label: '1994 Faculty Courtyard Photo',
          labelAr: 'صورة فناء المدرسة ١٩٩٤',
          photoMeta: {
            id: 'photo_cab_f1_adm',
            title: '1994 Courtyard Seal Print',
            caption:
              'Archived photograph showing stone masons sealing a grate beside the 1F Courtyard wall.',
          },
        },
      ],
    },
    {
      id: 'cab_f1_infirm_med',
      style: 'medical_glass',
      floor: 1,
      label: "1F Infirmary Blood & Trauma Cabinet",
      labelAr: 'خزانة الدم والإسعافات بالعيادة — الطابق ١',
      zone: "Nurse's Infirmary",
      x: 56.42,
      y: 0,
      z: -12.0,
      ry: Math.PI / 2,
      items: [
        {
          id: 'cab_item_f1_inf_med',
          shelfIndex: 2,
          slotX: -0.29,
          kind: 'medkit',
          label: 'First-Aid Trauma Kit',
          labelAr: 'حقيبة إسعافات أولية',
        },
        {
          id: 'cab_item_f1_inf_blood',
          shelfIndex: 1,
          slotX: 0.29,
          kind: 'blood_container',
          label: 'Sealed Plasma Blood Container',
          labelAr: 'عبوة دم وبلازما معقمة',
        },
        {
          id: 'cab_item_f1_inf_doc',
          shelfIndex: 0,
          slotX: 0,
          kind: 'document',
          label: 'Infirmary Bite Triage Memo',
          labelAr: 'تقرير علاج لدغات العيادة',
          documentData: makeDoc(
            'cab_doc_f1_inf_triage',
            1,
            "Nurse's Infirmary Cabinet (1F)",
            'خزانة عيادة الممرضة (الطابق ١)',
            'Triage Protocol: Venomous Scale Lacerations',
            'بروتوكول الطوارئ: جروح القشور السامة',
            'Two custodians suffered deep lacerations near the Gym vent shafts. Standard gauze slows bleeding, while chilled plasma containers inside infirmary and biology cabinets restore strength far faster.',
            'أصيب اثنان من عمال الصيانة بجروح عميقة قرب فتحات الصالة الرياضية. الشاش الطبي يبطئ النزيف، بينما عبوات الدم والبلازما المبردة داخل خزائن العيادة ومختبر الأحياء تستعيد القوة بسرعة أكبر.',
            {
              author: 'Nurse Halima · Infirmary',
              authorAr: 'الممرضة حليمة · العيادة',
              dateLabel: 'MED-LOG 09',
              stamp: 'MEDICAL',
              clueHighlightEn: 'Blood containers restore +45 HP immediately upon use.',
              clueHighlightAr: 'تستعيد عبوات الدم ٤٥ نقطة صحة فوراً عند أخذها.',
            }
          ),
        },
      ],
    },
    {
      id: 'cab_f1_r101',
      style: 'wood_classroom',
      floor: 1,
      label: 'Classroom 101 Supply Cabinet',
      labelAr: 'خزانة الفصل ١٠١ — الطابق ١',
      zone: 'Classroom 101',
      x: -67.5,
      y: 0,
      z: 0.42,
      ry: 0,
      items: [
        {
          id: 'cab_item_f1_r101_bat',
          shelfIndex: 1,
          slotX: 0.29,
          kind: 'battery',
          label: 'Flashlight Battery Cell',
          labelAr: 'بطارية مصباح يدوي',
        },
        {
          id: 'cab_item_f1_r101_books',
          shelfIndex: 0,
          slotX: -0.29,
          kind: 'harmless_prop',
          label: 'Moldy Algebra Textbooks',
          labelAr: 'كتب جبر قديمة متعفنة',
          propBanner: 'Water-warped student workbooks—nothing useful tucked inside.',
        },
      ],
    },
    {
      id: 'cab_f1_r102',
      style: 'wood_classroom',
      floor: 1,
      label: 'Classroom 102 Storage Cabinet',
      labelAr: 'خزانة الفصل ١٠٢ — الطابق ١',
      zone: 'Classroom 102',
      x: 64.5,
      y: 0,
      z: 0.42,
      ry: 0,
      items: [
        {
          id: 'cab_item_f1_r102_heal',
          shelfIndex: 2,
          slotX: 0,
          kind: 'healing_supply',
          label: 'Sterile Bandage Roll',
          labelAr: 'لفة شاش طبي معقم',
        },
        {
          id: 'cab_item_f1_r102_clue',
          shelfIndex: 1,
          slotX: -0.29,
          kind: 'clue_slip',
          label: 'Handwritten Decoy Warning Slip',
          labelAr: 'ورقة تحذير من البطاقات المزيفة',
          documentData: makeDoc(
            'cab_doc_f1_r102_decoy',
            1,
            'Classroom 102 Cabinet (1F)',
            'خزانة الفصل ١٠٢ (الطابق ١)',
            'Security Note: Decoy Alarm Keycards',
            'ملاحظة أمنية: بطاقات الإنذار المزيفة',
            'Someone scattered painted decoy cards in outer hallways. True Security Keycards sit ONLY on illuminated steel docks inside the 1F Gym, 2F Biology Lab, and 3F Principal Archive.',
            'نثر أحدهم بطاقات مزيفة مطلية في الممرات الجانبية. بطاقات الأمان الحقيقية موضوعة فقط على قواعد الفولاذ المضيئة داخل الصالة الرياضية (١) ومختبر الأحياء (٢) وأرشيف المدير (٣).',
            {
              author: 'Vice Principal Tariq',
              authorAr: 'وكيل المدرسة طارق',
              stamp: 'WARNING',
              clueHighlightEn: 'Real Keycards are only in 1F Gym, 2F Bio Lab, and 3F Archive.',
              clueHighlightAr: 'البطاقات الحقيقية فقط في الصالة (١) والأحياء (٢) والأرشيف (٣).',
            }
          ),
        },
      ],
    },
    {
      id: 'cab_f1_r103',
      style: 'archive_display',
      floor: 1,
      label: 'Classroom 103 Relic Locker',
      labelAr: 'خزانة الأثر الملعون بالفصل ١٠٣ — الطابق ١',
      zone: 'Classroom 103',
      x: -32.2,
      y: 0,
      z: 1.78,
      ry: Math.PI,
      items: [
        {
          id: 'cab_item_f1_r103_cursed',
          shelfIndex: 1,
          slotX: 0,
          kind: 'cursed_key',
          cursedKeyId: 'cursed_key_1',
          label: 'Cursed Key I · Crimson Sigil',
          labelAr: 'المفتاح الملعون ١ · الختم القرمزي',
        },
        {
          id: 'cab_item_f1_r103_prop',
          shelfIndex: 0,
          slotX: -0.29,
          kind: 'harmless_prop',
          label: 'Charred Chalk Ledger',
          labelAr: 'سجل طباشيري متفحم',
          propBanner: 'Scorched attendance pages covered in soot and salt.',
        },
      ],
    },
    {
      id: 'cab_f1_lockerhall',
      style: 'metal_utility',
      floor: 1,
      label: '1F Locker Hall First-Aid Cabinet',
      labelAr: 'خزانة إسعافات ممر الخزائن — الطابق ١',
      zone: 'Locker Hall',
      x: -21.42,
      y: 0,
      z: 46.5,
      ry: -Math.PI / 2,
      items: [
        {
          id: 'cab_item_f1_lh_med',
          shelfIndex: 2,
          slotX: 0,
          kind: 'medkit',
          label: 'First-Aid Trauma Kit',
          labelAr: 'حقيبة إسعافات أولية',
        },
        {
          id: 'cab_item_f1_lh_bat',
          shelfIndex: 1,
          slotX: 0.29,
          kind: 'battery',
          label: 'Flashlight Battery Cell',
          labelAr: 'بطارية مصباح يدوي',
        },
      ],
    },
    {
      id: 'cab_f1_kit_pantry',
      style: 'metal_utility',
      floor: 1,
      label: '1F Kitchen Dishroom Cabinet',
      labelAr: 'خزانة مطبخ المدرسة — الطابق ١',
      zone: 'Dishwashing Bay',
      x: 50.42,
      y: 0,
      z: -24.5,
      ry: Math.PI / 2,
      items: [
        {
          id: 'cab_item_f1_kit_mug',
          shelfIndex: 1,
          slotX: 0,
          kind: 'harmless_prop',
          label: 'Cracked Porcelain Bowl',
          labelAr: 'وعاء خزفي متشقق',
          propBanner: 'Empty kitchen dishware covered in dust—nothing useful on this shelf.',
        },
      ],
    },
    {
      id: 'cab_f1_boiler',
      style: 'metal_utility',
      floor: 1,
      label: '1F Boiler Maintenance Cabinet',
      labelAr: 'خزانة صيانة غرفة الغلايات — الطابق ١',
      zone: 'Boiler & Janitor Storage',
      x: -56.42,
      y: 0,
      z: -12.2,
      ry: -Math.PI / 2,
      items: [
        {
          id: 'cab_item_f1_boiler_bat',
          shelfIndex: 2,
          slotX: 0.29,
          kind: 'battery',
          label: 'Heavy-Duty Battery Cell',
          labelAr: 'بطارية مصباح عالية السعة',
        },
        {
          id: 'cab_item_f1_boiler_doc',
          shelfIndex: 1,
          slotX: -0.29,
          kind: 'document',
          label: 'Sub-Level Boiler Stairwell Memo',
          labelAr: 'مذكرة درج القبو السفلي',
          documentData: makeDoc(
            'cab_doc_f1_boiler',
            1,
            'Boiler Maintenance Cabinet (1F)',
            'خزانة صيانة الغلايات (الطابق ١)',
            'Sub-Level Maintenance Access Warning',
            'تحذير الدخول إلى نفق الصيانة السفلي',
            'The narrow concrete stairs behind Boiler Room drop into Sub-Level B. Broken valve steam down there carries strange echoes—and the Origin Vault remains sealed behind a 4-digit keypad.',
            'ينحدر الدرج الخرساني الضيق خلف غرفة الغلايات إلى الطابق السفلي (ب). يحمل البخار المتصاعد من الصمامات أصداءً غريبة—ولا يزال قبو المنشأ مغلقاً برمز مكون من ٤ أرقام.',
            {
              author: 'Chief Engineer Mansour',
              authorAr: 'كبير المهندسين منصور',
              stamp: 'RESTRICTED',
              clueHighlightEn: 'Look for Boiler Foreman & Flooded Sump notes for the Vault PIN.',
              clueHighlightAr: 'ابحث عن ملاحظات رئيس الغلايات وحوض الصرف لمعرفة رمز القبو.',
              isDisturbing: true,
            }
          ),
        },
      ],
    },

    // ---------------- FLOOR 2 (6 Cabinets) ----------------
    {
      id: 'cab_f2_bio_med',
      style: 'medical_glass',
      floor: 2,
      label: '2F Bio-Lab Containment Cabinet',
      labelAr: 'خزانة مختبر الأحياء والاحتواء — الطابق ٢',
      zone: 'Biology & Containment Lab',
      x: -21.42,
      y: 5,
      z: 24.5,
      ry: -Math.PI / 2,
      items: [
        {
          id: 'cab_item_f2_bio_med',
          shelfIndex: 2,
          slotX: -0.29,
          kind: 'medkit',
          label: 'Bio-Lab First-Aid Kit',
          labelAr: 'حقيبة إسعافات مختبر الأحياء',
        },
        {
          id: 'cab_item_f2_bio_blood',
          shelfIndex: 1,
          slotX: 0.29,
          kind: 'blood_container',
          label: 'Chilled Blood Container (Type O-)',
          labelAr: 'عبوة دم مبردة (فصيلة O-)',
        },
        {
          id: 'cab_item_f2_bio_doc',
          shelfIndex: 0,
          slotX: 0,
          kind: 'document',
          label: 'Specimen Tank #04 Autopsy',
          labelAr: 'تشريح عينة الخزان رقم ٠٤',
          documentData: makeDoc(
            'cab_doc_f2_bio_autopsy',
            2,
            'Biology Containment Cabinet (2F)',
            'خزانة احتواء مختبر الأحياء (الطابق ٢)',
            'Specimen #04 Metabolic Growth Report',
            'تقرير النمو الأيضي للعينة رقم ٠٤',
            'Subject 04 outgrew the cylindrical glass containment vat in 14 days. It tracks footsteps through floorboards and reacts immediately to glass shatters and high-lumen beams.',
            'نما الكائن رقم ٠٤ وتجاوز حجم خزان الاحتواء الزجاجي الأسطواني خلال ١٤ يوماً. يتتبع خطوات الأقدام عبر الألواح الخشبية ويستجيب فوراً لتحطم الزجاج وأشعة المصباح القوية.',
            {
              author: 'Dr. Nabil · Biology Dept.',
              authorAr: 'د. نبيل · قسم الأحياء',
              dateLabel: 'SPECIMEN #04',
              stamp: 'BIOHAZARD',
              clueHighlightEn: 'Crouch across broken glass and cut your beam when hunted.',
              clueHighlightAr: 'انحنِ عند عبور الزجاج المكسور وأطفئ المصباح عند المطاردة.',
              isDisturbing: true,
            }
          ),
        },
      ],
    },
    {
      id: 'cab_f2_spec_prep',
      style: 'medical_glass',
      floor: 2,
      label: '2F Specimen Prep Cold Cabinet',
      labelAr: 'خزانة حفظ العينات المبردة — الطابق ٢',
      zone: 'Specimen Prep (2F)',
      x: -50.42,
      y: 5,
      z: 24.0,
      ry: -Math.PI / 2,
      items: [
        {
          id: 'cab_item_f2_spec_blood',
          shelfIndex: 2,
          slotX: 0,
          kind: 'blood_container',
          label: 'Sealed Whole-Blood Container',
          labelAr: 'عبوة دم كامل معقمة',
        },
        {
          id: 'cab_item_f2_spec_beaker',
          shelfIndex: 1,
          slotX: -0.29,
          kind: 'harmless_prop',
          label: 'Empty Formalin Beaker',
          labelAr: 'كأس فورمالين زجاجي فارغ',
          propBanner: 'An empty glass cylinder smelling faintly of formaldehyde.',
        },
      ],
    },
    {
      id: 'cab_f2_counsel',
      style: 'wood_classroom',
      floor: 2,
      label: '2F Counseling Records Cabinet',
      labelAr: 'خزانة سجلات مكتب الإرشاد — الطابق ٢',
      zone: 'Counseling Office',
      x: 56.42,
      y: 5,
      z: -12.0,
      ry: Math.PI / 2,
      items: [
        {
          id: 'cab_item_f2_counsel_bat',
          shelfIndex: 2,
          slotX: -0.29,
          kind: 'battery',
          label: 'Flashlight Battery Cell',
          labelAr: 'بطارية مصباح يدوي',
        },
        {
          id: 'cab_item_f2_counsel_doc',
          shelfIndex: 1,
          slotX: 0.29,
          kind: 'document',
          label: 'Missing Student Session Transcript',
          labelAr: 'محضر جلسة طالب مفقود',
          documentData: makeDoc(
            'cab_doc_f2_counsel_student',
            2,
            'Counseling Cabinet (2F)',
            'خزانة الإرشاد الطلابي (الطابق ٢)',
            'Counselor Notes · Student Rami F.',
            'ملاحظات المرشد · الطالب رامي ف.',
            'Rami swore he heard his own phone ringing from inside a locked bookcase in the 2F Rare Books room. Three days later, only his cracked eyeglasses turned up outside Locker Hall.',
            'أقسم رامي أنه سمع رنين هاتفه من داخل خزانة كتب مغلقة في قسم الكتب النادرة بالطابق الثاني. بعد ثلاثة أيام، لم يُعثر سوى على نظارته المكسورة خارج ممر الخزائن.',
            {
              author: 'Counselor Layla',
              authorAr: 'المرشدة ليلى',
              stamp: 'CONFIDENTIAL',
              isDisturbing: true,
            }
          ),
        },
      ],
    },
    {
      id: 'cab_f2_facwork',
      style: 'wood_classroom',
      floor: 2,
      label: '2F Faculty Workroom Cabinet',
      labelAr: 'خزانة غرفة عمل المعلمين — الطابق ٢',
      zone: 'Faculty Workroom',
      x: -56.42,
      y: 5,
      z: -12.2,
      ry: -Math.PI / 2,
      items: [
        {
          id: 'cab_item_f2_fac_heal',
          shelfIndex: 2,
          slotX: 0.29,
          kind: 'healing_supply',
          label: 'Faculty First-Aid Gauze',
          labelAr: 'ضمادات طبية للمعلمين',
        },
        {
          id: 'cab_item_f2_fac_photo',
          shelfIndex: 0,
          slotX: -0.29,
          kind: 'harmless_prop',
          label: 'Old Faculty Lab Polaroid',
          labelAr: 'صورة قديمة لمختبر المعلمين',
          photoMeta: {
            id: 'photo_cab_f2_fac',
            title: '2F Bio Containment Inspection',
            caption:
              'Dated polaroid showing the 2F Lab Resonance console powered up before lockdown.',
          },
        },
      ],
    },
    {
      id: 'cab_f2_library',
      style: 'archive_display',
      floor: 2,
      label: '2F Library Archive Display Case',
      labelAr: 'خزانة عرض أرشيف المكتبة — الطابق ٢',
      zone: 'Main Library',
      x: 49.58,
      y: 5,
      z: -23.5,
      ry: -Math.PI / 2,
      items: [
        {
          id: 'cab_item_f2_lib_clue',
          shelfIndex: 2,
          slotX: 0,
          kind: 'clue_slip',
          label: 'Librarian Secret Bookcase Clue',
          labelAr: 'دليل خزانة الكتب السرية',
          documentData: makeDoc(
            'cab_doc_f2_lib_secret',
            2,
            'Main Library Display Case (2F)',
            'خزانة عرض المكتبة الرئيسية (الطابق ٢)',
            'Archivist Reminder: Sliding Bookcase Lock',
            'تذكير أمين المكتبة: قفل الخزانة المنزلقة',
            'The hidden alcove behind Rare Folios slides open once both 2F Secret Library clues are entered at the Library Terminal. Medical supplies and forbidden texts were sealed inside.',
            'تنفتح الحجرة المخفية خلف قسم المخطوطات النادرة فور إدخال دليلي المكتبة السرية في جهاز المكتبة. خُزّنت في الداخل مستلزمات طبية ووثائق محظورة.',
            {
              author: 'Head Librarian',
              authorAr: 'أمين المكتبة الرئيسي',
              stamp: 'ARCHIVE',
              clueHighlightEn: 'Search 2F Rare Books & Library tables for the 2 Secret Library clues.',
              clueHighlightAr: 'ابحث في طاولات المكتبة وقسم الكتب النادرة عن دليلي المكتبة السرية.',
            }
          ),
        },
        {
          id: 'cab_item_f2_lib_books',
          shelfIndex: 1,
          slotX: -0.29,
          kind: 'harmless_prop',
          label: 'Bound Serpent Folklore Volume',
          labelAr: 'مجلد أساطير الثعبان',
          propBanner: 'Leather-bound volume with pages glued together by dried wax.',
        },
      ],
    },
    {
      id: 'cab_f2_r201',
      style: 'wood_classroom',
      floor: 2,
      label: 'Classroom 201 Supply Closet',
      labelAr: 'خزانة الفصل ٢٠١ — الطابق ٢',
      zone: 'Classroom 201',
      x: -14.58,
      y: 5,
      z: 23.0,
      ry: Math.PI / 2,
      items: [
        {
          id: 'cab_item_f2_r201_bat',
          shelfIndex: 1,
          slotX: 0,
          kind: 'battery',
          label: 'Flashlight Battery Cell',
          labelAr: 'بطارية مصباح يدوي',
        },
      ],
    },

    // ---------------- FLOOR 3 (6 Cabinets) ----------------
    {
      id: 'cab_f3_chem',
      style: 'medical_glass',
      floor: 3,
      label: '3F Chemistry 301 Reagent Cabinet',
      labelAr: 'خزانة كواشف الكيمياء ٣٠١ — الطابق ٣',
      zone: 'Chemistry Lab 301',
      x: -21.42,
      y: 10,
      z: 24.5,
      ry: -Math.PI / 2,
      items: [
        {
          id: 'cab_item_f3_chem_blood',
          shelfIndex: 2,
          slotX: -0.29,
          kind: 'blood_container',
          label: 'Cryo-Sealed Blood Container',
          labelAr: 'عبوة دم مبردة ومختومة',
        },
        {
          id: 'cab_item_f3_chem_bat',
          shelfIndex: 1,
          slotX: 0.29,
          kind: 'battery',
          label: 'High-Voltage Battery Cell',
          labelAr: 'بطارية مصباح عالية الجهد',
        },
      ],
    },
    {
      id: 'cab_f3_darkroom',
      style: 'metal_utility',
      floor: 3,
      label: '3F Darkroom Chemical & Med Cabinet',
      labelAr: 'خزانة إسعافات الغرفة المظلمة — الطابق ٣',
      zone: 'Chemical Darkroom (3F)',
      x: -56.42,
      y: 10,
      z: -12.2,
      ry: -Math.PI / 2,
      items: [
        {
          id: 'cab_item_f3_dark_med',
          shelfIndex: 2,
          slotX: 0,
          kind: 'medkit',
          label: 'Emergency First-Aid Kit',
          labelAr: 'حقيبة إسعافات طارئة',
        },
        {
          id: 'cab_item_f3_dark_photo',
          shelfIndex: 1,
          slotX: -0.29,
          kind: 'harmless_prop',
          label: 'Developed Darkroom Evidence Print',
          labelAr: 'صورة محمّضة من الغرفة المظلمة',
          photoMeta: {
            id: 'photo_cab_f3_dark',
            title: 'Darkroom Contact Print #12',
            caption:
              'Red-lit exposure taken inside the 3F Archive moments before the emergency shutter jammed.',
          },
        },
      ],
    },
    {
      id: 'cab_f3_security',
      style: 'metal_utility',
      floor: 3,
      label: '3F Security Tactical Cabinet',
      labelAr: 'خزانة معدات غرفة الأمن — الطابق ٣',
      zone: 'Security Control Room',
      x: 56.42,
      y: 10,
      z: -12.2,
      ry: Math.PI / 2,
      items: [
        {
          id: 'cab_item_f3_sec_bat',
          shelfIndex: 2,
          slotX: -0.29,
          kind: 'battery',
          label: 'Tactical Battery Cell',
          labelAr: 'بطارية مصباح تكتيكية',
        },
        {
          id: 'cab_item_f3_sec_heal',
          shelfIndex: 1,
          slotX: 0.29,
          kind: 'healing_supply',
          label: 'Field Trauma Dressing',
          labelAr: 'ضمادة إصابات ميدانية',
        },
        {
          id: 'cab_item_f3_sec_doc',
          shelfIndex: 0,
          slotX: 0,
          kind: 'document',
          label: 'Final Escape Alarm Protocol',
          labelAr: 'بروتوكول إنذار الهروب النهائي',
          documentData: makeDoc(
            'cab_doc_f3_sec_escape',
            3,
            'Security Tactical Cabinet (3F)',
            'خزانة غرفة الأمن (الطابق ٣)',
            'Emergency Lockdown Override Directive',
            'توجيه طوارئ فك الإغلاق النهائي',
            'Once Keycard III is lifted from the Principal Archive, campus lockdown enters Emergency Purge. You have seconds to sprint down to the 1F South Exit before power dies completely.',
            'بمجرد سحب البطاقة الأمنية الثالثة من أرشيف المدير، يدخل النظام في حالة الاستنفار القصوى. ستتوفر لك ثوانٍ محدودة للنزول والهرب عبر المخرج الجنوبي في الطابق الأول قبل انقطاع الطاقة تماماً.',
            {
              author: 'Chief Security Officer',
              authorAr: 'رئيس الأمن',
              stamp: 'FINAL PHASE',
              clueHighlightEn: 'Plan your descent route back to 1F South Exit before grabbing Keycard III.',
              clueHighlightAr: 'خطط لمسار نزولك إلى مخرج الطابق الأول الجنوبي قبل أخذ البطاقة الثالثة.',
              isDisturbing: true,
            }
          ),
        },
      ],
    },
    {
      id: 'cab_f3_archive',
      style: 'archive_display',
      floor: 3,
      label: "3F Principal's Archive Cabinet",
      labelAr: 'خزانة أرشيف المدير — الطابق ٣',
      zone: "Principal's Archive",
      x: 21.42,
      y: 10,
      z: -24.5,
      ry: Math.PI / 2,
      items: [
        {
          id: 'cab_item_f3_arch_med',
          shelfIndex: 2,
          slotX: 0,
          kind: 'medkit',
          label: 'Archive First-Aid Kit',
          labelAr: 'حقيبة إسعافات الأرشيف',
        },
        {
          id: 'cab_item_f3_arch_doc',
          shelfIndex: 1,
          slotX: 0.29,
          kind: 'document',
          label: "Principal's 1988 Sealed Letter",
          labelAr: 'رسالة المدير المختومة ١٩٨٨',
          documentData: makeDoc(
            'cab_doc_f3_arch_letter',
            3,
            "Principal's Archive Cabinet (3F)",
            'خزانة أرشيف المدير (الطابق ٣)',
            'Sealed Letter to the Board (1988)',
            'رسالة مختومة إلى مجلس الإدارة (١٩٨٨)',
            'We never built Blackwood Academy on empty limestone. The contractors broke into a vaulted cavern beneath the West Boiler wing—and brought one egg up to the Biology Lab.',
            'لم نبنِ مدرسة بلاكوود فوق صخر جيري فارغ. اخترق المقاولون كهفاً مقبباً أسفل جناح الغلايات الغربي—وصعدوا ببيضة واحدة إلى مختبر الأحياء.',
            {
              author: 'Principal Al-Hashimi',
              authorAr: 'المدير الهاشمي',
              dateLabel: 'ARCHIVE 1988',
              stamp: 'SEALED TRUTH',
              isDisturbing: true,
            }
          ),
        },
      ],
    },
    {
      id: 'cab_f3_comp',
      style: 'wood_classroom',
      floor: 3,
      label: '3F Computer Lab 303 Cabinet',
      labelAr: 'خزانة مختبر الحاسوب ٣٠٣ — الطابق ٣',
      zone: 'Computer Lab 303',
      x: 14.58,
      y: 10,
      z: 23.0,
      ry: -Math.PI / 2,
      items: [
        {
          id: 'cab_item_f3_comp_bat',
          shelfIndex: 1,
          slotX: -0.29,
          kind: 'battery',
          label: 'Spare Battery Cell',
          labelAr: 'بطارية مصباح احتياطية',
        },
      ],
    },
    {
      id: 'cab_f3_r307',
      style: 'archive_display',
      floor: 3,
      label: 'Detention 307 Relic Cabinet',
      labelAr: 'خزانة الأثر الملعون بالفصل ٣٠٧ — الطابق ٣',
      zone: 'Detention Classroom 307',
      x: 24.0,
      y: 10,
      z: 4.08,
      ry: Math.PI,
      items: [
        {
          id: 'cab_item_f3_r307_cursed',
          shelfIndex: 1,
          slotX: 0,
          kind: 'cursed_key',
          cursedKeyId: 'cursed_key_2',
          label: 'Cursed Key II · Abyssal Relic',
          labelAr: 'المفتاح الملعون ٢ · الأثر السحيق',
        },
        {
          id: 'cab_item_f3_r307_prop',
          shelfIndex: 0,
          slotX: 0.29,
          kind: 'harmless_prop',
          label: 'Confiscated Detention Ledger',
          labelAr: 'دفتر الاحتجاز المصادر',
          propBanner: 'Faded detention slips stained with old candle wax.',
        },
      ],
    },

    // ---------------- BASEMENT B (2 Cabinets) ----------------
    {
      id: 'cab_b_pump',
      style: 'metal_utility',
      floor: 0,
      label: 'Sub-Level Pump Trauma Cabinet',
      labelAr: 'خزانة طوارئ غرفة المضخات — القبو',
      zone: 'Pump Control Room (B)',
      x: -17.42,
      y: BASEMENT_Y,
      z: 12.0,
      ry: -Math.PI / 2,
      items: [
        {
          id: 'cab_item_b_pump_med',
          shelfIndex: 2,
          slotX: -0.29,
          kind: 'medkit',
          label: 'Sub-Level First-Aid Kit',
          labelAr: 'حقيبة إسعافات القبو',
        },
        {
          id: 'cab_item_b_pump_blood',
          shelfIndex: 1,
          slotX: 0.29,
          kind: 'blood_container',
          label: 'Emergency Blood Container',
          labelAr: 'عبوة دم طوارئ',
        },
      ],
    },
    {
      id: 'cab_b_sump',
      style: 'metal_utility',
      floor: 0,
      label: 'Maintenance Sump Utility Cabinet',
      labelAr: 'خزانة صيانة حوض التصريف — القبو',
      zone: 'Maintenance Sump (B)',
      x: -68.58,
      y: BASEMENT_Y,
      z: 12.0,
      ry: Math.PI / 2,
      items: [
        {
          id: 'cab_item_b_sump_heal',
          shelfIndex: 2,
          slotX: 0,
          kind: 'healing_supply',
          label: 'Waterproof Bandage Pack',
          labelAr: 'ضمادات طبية مقاومة للماء',
        },
        {
          id: 'cab_item_b_sump_bat',
          shelfIndex: 1,
          slotX: 0.29,
          kind: 'battery',
          label: 'Waterproof Flashlight Battery',
          labelAr: 'بطارية مصباح مقاومة للماء',
        },
      ],
    },
  ];
}

export function getCabinetReservedBounds(): ReservedFurnitureBox[] {
  const W = 1.14;
  const D = 0.48;
  const out: ReservedFurnitureBox[] = [];
  for (const spec of buildCabinetSpecsList()) {
    const rotZ = Math.abs(Math.sin(spec.ry)) > 0.5;
    const halfX = (rotZ ? D : W) * 0.5 + 0.08;
    const halfZ = (rotZ ? W : D) * 0.5 + 0.08;
    const fx = Math.sin(spec.ry);
    const fz = Math.cos(spec.ry);
    // Expand front door swing & approach zone (+0.95m forward)
    const minX = spec.x - halfX + (fx < -0.5 ? -0.95 : 0);
    const maxX = spec.x + halfX + (fx > 0.5 ? 0.95 : 0);
    const minZ = spec.z - halfZ + (fz < -0.5 ? -0.95 : 0);
    const maxZ = spec.z + halfZ + (fz > 0.5 ? 0.95 : 0);
    out.push({ floor: spec.floor, minX, maxX, minZ, maxZ });
  }
  return out;
}

export class StorageCabinetsSystem {
  public readonly root = new THREE.Group();
  public readonly cabinets: StorageCabinet[] = [];
  public readonly allItems: CabinetShelfItem[] = [];

  private readonly disposables: Array<{ dispose: () => void }> = [];
  private difficultyMode: DifficultyMode = 'hard';

  private sharedGeos!: {
    batBody: THREE.CylinderGeometry;
    batCap: THREE.CylinderGeometry;
    medCase: THREE.BoxGeometry;
    medCrossH: THREE.BoxGeometry;
    medCrossV: THREE.BoxGeometry;
    bloodBottle: THREE.CylinderGeometry;
    bloodCap: THREE.CylinderGeometry;
    bloodLabel: THREE.BoxGeometry;
    gauzeRoll: THREE.CylinderGeometry;
    vialBody: THREE.CylinderGeometry;
    docFolder: THREE.BoxGeometry;
    docPage: THREE.BoxGeometry;
    slipNote: THREE.BoxGeometry;
    bookStack: THREE.BoxGeometry;
    mugBody: THREE.CylinderGeometry;
    photoFrame: THREE.BoxGeometry;
    beakerBody: THREE.CylinderGeometry;
    cursedPlinth: THREE.BoxGeometry;
    cursedCore: THREE.OctahedronGeometry;
    cursedHalo: THREE.TorusGeometry;
  };

  private sharedMats!: {
    batAmber: THREE.MeshStandardMaterial;
    batDark: THREE.MeshStandardMaterial;
    medWhite: THREE.MeshStandardMaterial;
    medRed: THREE.MeshStandardMaterial;
    bloodGlass: THREE.MeshStandardMaterial;
    bloodCrimson: THREE.MeshStandardMaterial;
    gauzeWhite: THREE.MeshStandardMaterial;
    antisepticAmber: THREE.MeshStandardMaterial;
    docPaper: THREE.MeshStandardMaterial;
    docRedInk: THREE.MeshStandardMaterial;
    slipAmber: THREE.MeshStandardMaterial;
    propCeramic: THREE.MeshStandardMaterial;
    propBook: THREE.MeshStandardMaterial;
    propPhoto: THREE.MeshStandardMaterial;
    propGlass: THREE.MeshStandardMaterial;
    cursedVelvet: THREE.MeshStandardMaterial;
    cursedObsidian: THREE.MeshStandardMaterial;
  };

  constructor(
    private readonly colliders: AABBCollider[],
    private readonly collidersByFloor: Map<FloorId, AABBCollider[]>
  ) {
    this.root.name = 'StorageCabinetsSystem';
    this.initSharedAssets();
    this.buildCabinets();
  }

  private track<T extends { dispose: () => void }>(d: T): T {
    this.disposables.push(d);
    return d;
  }

  public setDifficultyMode(mode: DifficultyMode): void {
    this.difficultyMode = mode;
  }

  private initSharedAssets(): void {
    this.sharedGeos = {
      batBody: this.track(new THREE.CylinderGeometry(0.042, 0.042, 0.14, 12)),
      batCap: this.track(new THREE.CylinderGeometry(0.018, 0.018, 0.02, 10)),
      medCase: this.track(new THREE.BoxGeometry(0.24, 0.12, 0.17)),
      medCrossH: this.track(new THREE.BoxGeometry(0.11, 0.014, 0.032)),
      medCrossV: this.track(new THREE.BoxGeometry(0.032, 0.014, 0.11)),
      bloodBottle: this.track(new THREE.CylinderGeometry(0.048, 0.052, 0.19, 12)),
      bloodCap: this.track(new THREE.CylinderGeometry(0.024, 0.024, 0.035, 10)),
      bloodLabel: this.track(new THREE.BoxGeometry(0.098, 0.08, 0.018)),
      gauzeRoll: this.track(new THREE.CylinderGeometry(0.044, 0.044, 0.09, 12)),
      vialBody: this.track(new THREE.CylinderGeometry(0.026, 0.026, 0.11, 10)),
      docFolder: this.track(new THREE.BoxGeometry(0.22, 0.018, 0.28)),
      docPage: this.track(new THREE.BoxGeometry(0.2, 0.024, 0.26)),
      slipNote: this.track(new THREE.BoxGeometry(0.16, 0.014, 0.19)),
      bookStack: this.track(new THREE.BoxGeometry(0.22, 0.11, 0.17)),
      mugBody: this.track(new THREE.CylinderGeometry(0.042, 0.038, 0.1, 12)),
      photoFrame: this.track(new THREE.BoxGeometry(0.18, 0.012, 0.14)),
      beakerBody: this.track(new THREE.CylinderGeometry(0.045, 0.05, 0.14, 12)),
      cursedPlinth: this.track(new THREE.BoxGeometry(0.24, 0.03, 0.24)),
      cursedCore: this.track(new THREE.OctahedronGeometry(0.1, 0)),
      cursedHalo: this.track(new THREE.TorusGeometry(0.14, 0.014, 8, 18)),
    };

    this.sharedMats = {
      batAmber: this.track(
        new THREE.MeshStandardMaterial({
          color: 0xf59e0b,
          emissive: 0x92400e,
          emissiveIntensity: 0.45,
          roughness: 0.35,
          metalness: 0.45,
        })
      ),
      batDark: this.track(
        new THREE.MeshStandardMaterial({ color: 0x181c24, roughness: 0.45, metalness: 0.7 })
      ),
      medWhite: this.track(
        new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.38, metalness: 0.1 })
      ),
      medRed: this.track(
        new THREE.MeshStandardMaterial({
          color: 0xdc2626,
          emissive: 0x991b1b,
          emissiveIntensity: 0.35,
          roughness: 0.4,
        })
      ),
      bloodGlass: this.track(
        new THREE.MeshStandardMaterial({
          color: 0x450a0a,
          emissive: 0x7f1d1d,
          emissiveIntensity: 0.38,
          roughness: 0.2,
          metalness: 0.15,
        })
      ),
      bloodCrimson: this.track(
        new THREE.MeshStandardMaterial({
          color: 0xb91c1c,
          emissive: 0x991b1b,
          emissiveIntensity: 0.5,
          roughness: 0.3,
        })
      ),
      gauzeWhite: this.track(
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.85 })
      ),
      antisepticAmber: this.track(
        new THREE.MeshStandardMaterial({
          color: 0xd97706,
          emissive: 0x78350f,
          emissiveIntensity: 0.25,
          roughness: 0.25,
        })
      ),
      docPaper: this.track(
        new THREE.MeshStandardMaterial({
          color: 0xe6dbc0,
          emissive: 0x3b311d,
          emissiveIntensity: 0.18,
          roughness: 0.85,
        })
      ),
      docRedInk: this.track(
        new THREE.MeshStandardMaterial({
          color: 0x991b1b,
          roughness: 0.65,
        })
      ),
      slipAmber: this.track(
        new THREE.MeshStandardMaterial({
          color: 0xfef3c7,
          emissive: 0x78350f,
          emissiveIntensity: 0.24,
          roughness: 0.8,
        })
      ),
      propCeramic: this.track(
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.45 })
      ),
      propBook: this.track(
        new THREE.MeshStandardMaterial({ color: 0x3f2e21, roughness: 0.86 })
      ),
      propPhoto: this.track(
        new THREE.MeshStandardMaterial({ color: 0xb4a487, roughness: 0.78 })
      ),
      propGlass: this.track(
        new THREE.MeshStandardMaterial({
          color: 0x94a3b8,
          transparent: true,
          opacity: 0.42,
          roughness: 0.2,
        })
      ),
      cursedVelvet: this.track(
        new THREE.MeshStandardMaterial({
          color: 0x450a0a,
          roughness: 0.9,
        })
      ),
      cursedObsidian: this.track(
        new THREE.MeshStandardMaterial({
          color: 0x1b050a,
          emissive: new THREE.Color(0xdc2626),
          emissiveIntensity: 1.35,
          roughness: 0.28,
          metalness: 0.78,
        })
      ),
    };
  }

  private getCabinetSpecs(): StorageCabinetSpec[] {
    return buildCabinetSpecsList();
  }

  private buildCabinets(): void {
    const woodCarcassMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0x4c3222, roughness: 0.84, metalness: 0.06 })
    );
    const woodDoorMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0x5c3e2a, roughness: 0.78, metalness: 0.08 })
    );
    const metalCarcassMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0x2c3643, roughness: 0.52, metalness: 0.62 })
    );
    const metalDoorMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0x384454, roughness: 0.48, metalness: 0.65 })
    );
    const medCarcassMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0xd8e0ea, roughness: 0.4, metalness: 0.2 })
    );
    const medDoorMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0xe6edf5, roughness: 0.36, metalness: 0.18 })
    );
    const archiveCarcassMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0x2e1f16, roughness: 0.72, metalness: 0.12 })
    );
    const glassMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xa5d8ff,
        transparent: true,
        opacity: 0.28,
        roughness: 0.16,
        metalness: 0.12,
      })
    );
    const interiorMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0x161311, roughness: 0.92 })
    );
    const brassHandleMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0xc2a15a, roughness: 0.35, metalness: 0.82 })
    );
    const steelHandleMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.32, metalness: 0.86 })
    );

    const W = 1.14;
    const H = 1.88;
    const D = 0.48;
    const sideThick = 0.045;
    const shelfThick = 0.032;

    const sideGeo = this.track(new THREE.BoxGeometry(sideThick, H, D));
    const backGeo = this.track(new THREE.BoxGeometry(W - sideThick * 2, H, 0.03));
    const topBotGeo = this.track(new THREE.BoxGeometry(W, 0.06, D));
    const shelfGeo = this.track(new THREE.BoxGeometry(W - sideThick * 2 - 0.01, shelfThick, D - 0.06));
    const fullDoorGeo = this.track(new THREE.BoxGeometry(0.515, H - 0.14, 0.032));
    const handleGeo = this.track(new THREE.BoxGeometry(0.022, 0.18, 0.035));
    const hingeGeo = this.track(new THREE.CylinderGeometry(0.014, 0.014, 0.075, 8));
    // Glass-door frame pieces
    const railTopBotGeo = this.track(new THREE.BoxGeometry(0.515, 0.1, 0.032));
    const stileSideGeo = this.track(new THREE.BoxGeometry(0.075, H - 0.34, 0.032));
    const paneGeo = this.track(new THREE.BoxGeometry(0.365, H - 0.34, 0.012));

    const shelfHeights = [0.06, 0.62, 1.18]; // top surface y of deck, middle shelf, upper shelf

    for (const spec of this.getCabinetSpecs()) {
      const grp = new THREE.Group();
      grp.position.set(spec.x, spec.y, spec.z);
      grp.rotation.y = spec.ry;

      const isMed = spec.style === 'medical_glass';
      const isArchive = spec.style === 'archive_display';
      const isMetal = spec.style === 'metal_utility';

      const carcassMat = isMed
        ? medCarcassMat
        : isArchive
        ? archiveCarcassMat
        : isMetal
        ? metalCarcassMat
        : woodCarcassMat;
      const doorMat = isMed
        ? medDoorMat
        : isArchive
        ? archiveCarcassMat
        : isMetal
        ? metalDoorMat
        : woodDoorMat;
      const hMat = isMetal || isMed ? steelHandleMat : brassHandleMat;

      // Carcass: left wall, right wall, back panel, top crown, bottom plinth
      const leftWall = new THREE.Mesh(sideGeo, carcassMat);
      leftWall.position.set(-W / 2 + sideThick / 2, H / 2, 0);
      const rightWall = new THREE.Mesh(sideGeo, carcassMat);
      rightWall.position.set(W / 2 - sideThick / 2, H / 2, 0);
      const backPanel = new THREE.Mesh(backGeo, interiorMat);
      backPanel.position.set(0, H / 2, -D / 2 + 0.018);
      const topPanel = new THREE.Mesh(topBotGeo, carcassMat);
      topPanel.position.set(0, H - 0.03, 0);
      const botPanel = new THREE.Mesh(topBotGeo, carcassMat);
      botPanel.position.set(0, 0.03, 0);
      grp.add(leftWall, rightWall, backPanel, topPanel, botPanel);

      // Interior shelves (y = 0.62 and 1.18 top surfaces)
      for (const sIdx of [1, 2] as const) {
        const shelf = new THREE.Mesh(shelfGeo, isMed ? medCarcassMat : interiorMat);
        shelf.position.set(0, shelfHeights[sIdx] - shelfThick / 2, 0.01);
        grp.add(shelf);
      }

      // Hinged Left & Right Doors pivoted cleanly at outer front edges
      const leftPivot = new THREE.Group();
      leftPivot.position.set(-0.525, H / 2, D / 2 - 0.016);

      const rightPivot = new THREE.Group();
      rightPivot.position.set(0.525, H / 2, D / 2 - 0.016);

      const populateDoorLeaf = (pivot: THREE.Group, side: -1 | 1) => {
        const xCenter = side === -1 ? 0.262 : -0.262;
        if (isMed || isArchive) {
          const topRail = new THREE.Mesh(railTopBotGeo, doorMat);
          topRail.position.set(xCenter, (H - 0.14) / 2 - 0.05, 0);
          const botRail = new THREE.Mesh(railTopBotGeo, doorMat);
          botRail.position.set(xCenter, -(H - 0.14) / 2 + 0.05, 0);
          const outerStile = new THREE.Mesh(stileSideGeo, doorMat);
          outerStile.position.set(xCenter + (side === -1 ? -0.22 : 0.22), 0, 0);
          const innerStile = new THREE.Mesh(stileSideGeo, doorMat);
          innerStile.position.set(xCenter + (side === -1 ? 0.22 : -0.22), 0, 0);
          const pane = new THREE.Mesh(paneGeo, glassMat);
          pane.position.set(xCenter, 0, 0);
          pivot.add(topRail, botRail, outerStile, innerStile, pane);
        } else {
          const leaf = new THREE.Mesh(fullDoorGeo, doorMat);
          leaf.position.set(xCenter, 0, 0);
          pivot.add(leaf);
        }

        const handle = new THREE.Mesh(handleGeo, hMat);
        handle.position.set(side === -1 ? 0.455 : -0.455, -0.04, 0.028);
        const hingeTop = new THREE.Mesh(hingeGeo, hMat);
        hingeTop.position.set(0, 0.62, 0.012);
        const hingeBot = new THREE.Mesh(hingeGeo, hMat);
        hingeBot.position.set(0, -0.62, 0.012);
        pivot.add(handle, hingeTop, hingeBot);
      };

      populateDoorLeaf(leftPivot, -1);
      populateDoorLeaf(rightPivot, 1);
      grp.add(leftPivot, rightPivot);

      // Compute world front normal & center
      const frontNormal = new THREE.Vector3(0, 0, 1).applyAxisAngle(
        new THREE.Vector3(0, 1, 0),
        spec.ry
      );
      const centerWorld = new THREE.Vector3(spec.x, spec.y + 0.95, spec.z);

      // Build physical shelf items seated flush on top of their interior shelf
      const cabinetItems: CabinetShelfItem[] = [];
      for (const iSpec of spec.items) {
        const shelfTopY = shelfHeights[iSpec.shelfIndex];
        const itemMesh = this.buildItemMesh(iSpec.kind);
        itemMesh.position.set(iSpec.slotX, shelfTopY, 0.03);
        itemMesh.rotation.y = (iSpec.slotX * 0.45) + (iSpec.shelfIndex * 0.12);
        grp.add(itemMesh);

        const worldPos = new THREE.Vector3();
        grp.updateMatrixWorld(true);
        itemMesh.getWorldPosition(worldPos);
        worldPos.y += 0.08;

        const docData: ReadableDocument | null = iSpec.documentData
          ? { ...iSpec.documentData, collected: false }
          : null;

        const itemEntry: CabinetShelfItem = {
          id: iSpec.id,
          cabinetId: spec.id,
          floor: spec.floor,
          kind: iSpec.kind,
          label: iSpec.label,
          labelAr: iSpec.labelAr,
          mesh: itemMesh,
          worldPos,
          collected: false,
          documentData: docData,
          cursedKeyId: iSpec.cursedKeyId,
          photoMeta: iSpec.photoMeta
            ? { ...iSpec.photoMeta, zone: spec.zone }
            : null,
          propBanner: iSpec.propBanner,
        };
        cabinetItems.push(itemEntry);
        this.allItems.push(itemEntry);
      }

      this.root.add(grp);

      // Register world AABB collider
      const halfX = Math.abs(Math.sin(spec.ry)) > 0.5 ? D / 2 + 0.04 : W / 2 + 0.04;
      const halfZ = Math.abs(Math.sin(spec.ry)) > 0.5 ? W / 2 + 0.04 : D / 2 + 0.04;
      const collider: AABBCollider = {
        id: `cab_${spec.id}`,
        minX: spec.x - halfX,
        maxX: spec.x + halfX,
        minY: spec.y,
        maxY: spec.y + H,
        minZ: spec.z - halfZ,
        maxZ: spec.z + halfZ,
        blocksSight: true,
        active: true,
        tag: 'prop',
      };
      this.colliders.push(collider);
      const flList = this.collidersByFloor.get(spec.floor);
      if (flList) flList.push(collider);

      this.cabinets.push({
        id: spec.id,
        style: spec.style,
        floor: spec.floor,
        label: spec.label,
        labelAr: spec.labelAr,
        zone: spec.zone,
        root: grp,
        leftDoorPivot: leftPivot,
        rightDoorPivot: rightPivot,
        frontNormal,
        centerWorld,
        isOpen: false,
        openAmount: 0,
        targetOpen: 0,
        items: cabinetItems,
        collider,
      });
    }
  }

  private buildItemMesh(kind: CabinetItemKind): THREE.Group {
    const g = new THREE.Group();
    if (kind === 'battery') {
      const cellA = new THREE.Mesh(this.sharedGeos.batBody, this.sharedMats.batAmber);
      cellA.position.set(-0.046, 0.07, 0);
      const capA = new THREE.Mesh(this.sharedGeos.batCap, this.sharedMats.batDark);
      capA.position.set(-0.046, 0.148, 0);

      const cellB = new THREE.Mesh(this.sharedGeos.batBody, this.sharedMats.batDark);
      cellB.position.set(0.046, 0.07, 0.01);
      const capB = new THREE.Mesh(this.sharedGeos.batCap, this.sharedMats.batAmber);
      capB.position.set(0.046, 0.148, 0.01);
      g.add(cellA, capA, cellB, capB);
    } else if (kind === 'medkit') {
      const box = new THREE.Mesh(this.sharedGeos.medCase, this.sharedMats.medWhite);
      box.position.y = 0.06;
      const ch = new THREE.Mesh(this.sharedGeos.medCrossH, this.sharedMats.medRed);
      ch.position.y = 0.125;
      const cv = new THREE.Mesh(this.sharedGeos.medCrossV, this.sharedMats.medRed);
      cv.position.y = 0.125;
      g.add(box, ch, cv);
    } else if (kind === 'blood_container') {
      const bottle = new THREE.Mesh(this.sharedGeos.bloodBottle, this.sharedMats.bloodGlass);
      bottle.position.y = 0.095;
      const cap = new THREE.Mesh(this.sharedGeos.bloodCap, this.sharedMats.medWhite);
      cap.position.y = 0.205;
      const lbl = new THREE.Mesh(this.sharedGeos.bloodLabel, this.sharedMats.medWhite);
      lbl.position.set(0, 0.095, 0.048);
      const stripe = new THREE.Mesh(this.sharedGeos.medCrossH, this.sharedMats.bloodCrimson);
      stripe.scale.set(0.65, 0.7, 0.5);
      stripe.position.set(0, 0.105, 0.058);
      g.add(bottle, cap, lbl, stripe);
    } else if (kind === 'healing_supply') {
      const gauze = new THREE.Mesh(this.sharedGeos.gauzeRoll, this.sharedMats.gauzeWhite);
      gauze.position.set(-0.042, 0.045, 0);
      const vial = new THREE.Mesh(this.sharedGeos.vialBody, this.sharedMats.antisepticAmber);
      vial.position.set(0.052, 0.055, 0.01);
      const cap = new THREE.Mesh(this.sharedGeos.batCap, this.sharedMats.medWhite);
      cap.position.set(0.052, 0.118, 0.01);
      g.add(gauze, vial, cap);
    } else if (kind === 'document' || kind === 'puzzle_item') {
      const folder = new THREE.Mesh(this.sharedGeos.docFolder, this.sharedMats.docPaper);
      folder.position.y = 0.01;
      const page = new THREE.Mesh(this.sharedGeos.docPage, this.sharedMats.docPaper);
      page.position.set(0.01, 0.025, -0.005);
      page.rotation.y = 0.08;
      const seal = new THREE.Mesh(this.sharedGeos.medCrossH, this.sharedMats.docRedInk);
      seal.scale.set(0.4, 0.6, 0.8);
      seal.position.set(0.04, 0.04, 0.06);
      g.add(folder, page, seal);
    } else if (kind === 'clue_slip') {
      const slip = new THREE.Mesh(this.sharedGeos.slipNote, this.sharedMats.slipAmber);
      slip.position.y = 0.008;
      g.add(slip);
    } else if (kind === 'cursed_key') {
      const plinth = new THREE.Mesh(this.sharedGeos.cursedPlinth, this.sharedMats.cursedVelvet);
      plinth.position.y = 0.015;
      const core = new THREE.Mesh(this.sharedGeos.cursedCore, this.sharedMats.cursedObsidian);
      core.position.y = 0.13;
      const halo = new THREE.Mesh(this.sharedGeos.cursedHalo, this.sharedMats.bloodCrimson);
      halo.rotation.x = Math.PI * 0.5;
      halo.position.y = 0.04;
      g.add(plinth, core, halo);
    } else {
      // Harmless prop (random silhouette based on item variety)
      const mug = new THREE.Mesh(this.sharedGeos.mugBody, this.sharedMats.propCeramic);
      mug.position.set(-0.04, 0.05, 0);
      const stack = new THREE.Mesh(this.sharedGeos.bookStack, this.sharedMats.propBook);
      stack.position.set(0.04, 0.055, -0.02);
      g.add(mug, stack);
    }
    return g;
  }

  public reset(): void {
    for (const cab of this.cabinets) {
      cab.isOpen = false;
      cab.openAmount = 0;
      cab.targetOpen = 0;
      cab.leftDoorPivot.rotation.y = 0;
      cab.rightDoorPivot.rotation.y = 0;
      for (const item of cab.items) {
        item.collected = false;
        item.mesh.visible = true;
        if (item.documentData) {
          item.documentData.collected = false;
        }
      }
    }
  }

  public update(dt: number): void {
    for (let i = 0; i < this.cabinets.length; i++) {
      const cab = this.cabinets[i];
      if (Math.abs(cab.openAmount - cab.targetOpen) > 0.001) {
        cab.openAmount = THREE.MathUtils.damp(cab.openAmount, cab.targetOpen, 8.2, dt);
        const swing = cab.openAmount * 1.66; // Doors swing realistically outward ~95 degrees
        cab.leftDoorPivot.rotation.y = -swing;
        cab.rightDoorPivot.rotation.y = swing;
      }
    }
  }

  public findTargetCabinet(eyePos: THREE.Vector3, lookDir: THREE.Vector3): CabinetPromptResult | null {
    // 1) Check individual shelf items inside OPEN cabinets first so player can inspect/pick specific items
    let bestItem: CabinetShelfItem | null = null;
    let bestItemCab: StorageCabinet | null = null;
    let bestItemScore = Infinity;

    for (let i = 0; i < this.cabinets.length; i++) {
      const cab = this.cabinets[i];
      if (!cab.isOpen || cab.openAmount < 0.45) continue;
      if (Math.abs(eyePos.y - cab.centerWorld.y) > 2.2) continue;

      for (let j = 0; j < cab.items.length; j++) {
        const item = cab.items[j];
        if (item.collected) continue;
        const dist = eyePos.distanceTo(item.worldPos);
        if (dist > 2.75) continue;

        _toItem.copy(item.worldPos).sub(eyePos).normalize();
        const dot = _toItem.dot(lookDir);
        if (dot < 0.85) continue;

        const score = dist * (1 + (1 - dot) * 7.5);
        if (score < bestItemScore) {
          bestItemScore = score;
          bestItem = item;
          bestItemCab = cab;
        }
      }
    }

    if (bestItem && bestItemCab) {
      const verb =
        bestItem.kind === 'document' || bestItem.kind === 'clue_slip'
          ? 'Read'
          : bestItem.kind === 'harmless_prop'
          ? 'Inspect'
          : 'Take';
      return {
        cabinet: bestItemCab,
        item: bestItem,
        kind: 'cabinet_item',
        promptText: `Press E · ${verb} ${bestItem.label}`,
      };
    }

    // 2) Otherwise check cabinet doors
    let bestCab: StorageCabinet | null = null;
    let bestCabScore = Infinity;

    for (let i = 0; i < this.cabinets.length; i++) {
      const cab = this.cabinets[i];
      if (Math.abs(eyePos.y - cab.centerWorld.y) > 2.15) continue;
      const dist = eyePos.distanceTo(cab.centerWorld);
      if (dist > 2.85) continue;

      // Require player to be on the front-facing side of the cabinet (not behind wall)
      _tmpVec.copy(eyePos).sub(cab.centerWorld).setY(0).normalize();
      if (_tmpVec.dot(cab.frontNormal) < -0.1) continue;

      _toItem.copy(cab.centerWorld).sub(eyePos).normalize();
      const dot = _toItem.dot(lookDir);
      if (dot < 0.72) continue;

      const score = dist * (1 + (1 - dot) * 4.5);
      if (score < bestCabScore) {
        bestCabScore = score;
        bestCab = cab;
      }
    }

    if (bestCab) {
      const action = bestCab.isOpen ? 'Close' : 'Open';
      return {
        cabinet: bestCab,
        item: null,
        kind: bestCab.isOpen ? 'cabinet_close' : 'cabinet_open',
        promptText: `Press E · ${action} ${bestCab.label}`,
      };
    }

    return null;
  }

  public interact(
    target: CabinetPromptResult,
    audio: HorrorAudio
  ): CabinetInteractOutcome {
    const { cabinet, item } = target;
    const isMetal = cabinet.style === 'metal_utility' || cabinet.style === 'medical_glass';

    if (item && !item.collected) {
      item.collected = true;
      item.mesh.visible = false;

      if (item.kind === 'battery') {
        audio.playItemPickup('battery', item.worldPos);
        return {
          handled: true,
          collectedKind: 'battery',
          collectedLabel: item.label,
        };
      }
      if (item.kind === 'medkit') {
        audio.playItemPickup('medkit', item.worldPos);
        return {
          handled: true,
          collectedKind: 'medkit',
          collectedLabel: item.label,
        };
      }
      if (item.kind === 'blood_container') {
        audio.playItemPickup('blood', item.worldPos);
        return {
          handled: true,
          collectedKind: 'blood_container',
          collectedLabel: item.label,
        };
      }
      if (item.kind === 'healing_supply') {
        audio.playItemPickup('healing', item.worldPos);
        return {
          handled: true,
          collectedKind: 'healing_supply',
          collectedLabel: item.label,
        };
      }
      if (item.kind === 'cursed_key') {
        audio.playCursedKeyChant(item.worldPos);
        return {
          handled: true,
          collectedKind: 'cursed_key',
          collectedLabel: item.label,
          cursedKeyId: item.cursedKeyId,
          statusBanner: `${item.label} taken — A DARK PRESENCE STIRS!`,
        };
      }
      if ((item.kind === 'document' || item.kind === 'clue_slip' || item.kind === 'puzzle_item') && item.documentData) {
        item.documentData.collected = true;
        audio.playItemPickup('document', item.worldPos);
        return {
          handled: true,
          collectedKind: item.kind,
          collectedLabel: item.label,
          openedDocument: item.documentData,
          statusBanner: `Document Found: ${item.documentData.title}`,
        };
      }

      // Harmless prop or old photograph
      audio.playItemPickup('prop', item.worldPos);
      if (item.photoMeta) {
        return {
          handled: true,
          collectedKind: 'harmless_prop',
          collectedLabel: item.label,
          discoveredPhoto: {
            id: item.photoMeta.id,
            title: item.photoMeta.title,
            caption: item.photoMeta.caption,
            floor: item.floor,
            zone: item.photoMeta.zone,
          },
          statusBanner: `Saved "${item.photoMeta.title}" to Smartphone Gallery.`,
        };
      }
      return {
        handled: true,
        collectedKind: 'harmless_prop',
        collectedLabel: item.label,
        statusBanner: item.propBanner ?? `Inspected ${item.label} — nothing else inside.`,
      };
    }

    // Toggle cabinet open/close
    cabinet.isOpen = !cabinet.isOpen;
    cabinet.targetOpen = cabinet.isOpen ? 1 : 0;
    audio.playCabinetDoor(cabinet.isOpen, isMetal, cabinet.centerWorld);

    const remaining = cabinet.items.filter((it) => !it.collected).length;
    return {
      handled: true,
      opened: cabinet.isOpen,
      closed: !cabinet.isOpen,
      statusBanner: cabinet.isOpen
        ? remaining > 0
          ? `${cabinet.label} opened (${remaining} item${remaining === 1 ? '' : 's'} on shelves).`
          : `${cabinet.label} opened — empty shelves.`
        : undefined,
    };
  }

  public getCollectedDocuments(): ReadableDocument[] {
    const out: ReadableDocument[] = [];
    for (const item of this.allItems) {
      if (item.documentData && item.documentData.collected) {
        out.push(item.documentData);
      }
    }
    return out;
  }

  public getOpenedCount(): number {
    let n = 0;
    for (const c of this.cabinets) {
      if (c.isOpen) n++;
    }
    return n;
  }

  public getCollectedItemCount(): number {
    let n = 0;
    for (const it of this.allItems) {
      if (it.collected) n++;
    }
    return n;
  }

  public exportSaveState(): StorageCabinetSaveState {
    return {
      openedIds: this.cabinets.filter((c) => c.isOpen).map((c) => c.id),
      collectedItemIds: this.allItems.filter((it) => it.collected).map((it) => it.id),
    };
  }

  public importSaveState(state: StorageCabinetSaveState | null): void {
    if (!state) return;
    const openSet = new Set(state.openedIds ?? []);
    const colSet = new Set(state.collectedItemIds ?? []);

    for (const cab of this.cabinets) {
      if (openSet.has(cab.id)) {
        cab.isOpen = true;
        cab.openAmount = 1;
        cab.targetOpen = 1;
        cab.leftDoorPivot.rotation.y = -1.66;
        cab.rightDoorPivot.rotation.y = 1.66;
      }
      for (const item of cab.items) {
        if (colSet.has(item.id)) {
          item.collected = true;
          item.mesh.visible = false;
          if (item.documentData) {
            item.documentData.collected = true;
          }
        }
      }
    }
  }

  public dispose(): void {
    this.disposables.forEach((d) => d.dispose());
  }
}
