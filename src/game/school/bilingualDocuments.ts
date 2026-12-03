import {
  ClueEntry,
  FloorId,
  LoreDocumentEntry,
  PuzzleSymbolId,
  ReadableDocument,
} from '../types';

export interface BilingualLoreTranslation {
  locationLabelAr: string;
  titleAr: string;
  bodyAr: string;
  author?: string;
  authorAr?: string;
  dateLabel?: string;
  stamp?: string;
  codeClueAr?: string;
}

export interface DrawerDocumentSpec {
  id: string;
  floorHint?: FloorId;
  locationLabel: string;
  locationLabelAr: string;
  title: string;
  titleAr: string;
  author: string;
  authorAr: string;
  dateLabel: string;
  stamp: string;
  bodyEn: string;
  bodyAr: string;
  clueHighlightEn?: string;
  clueHighlightAr?: string;
  isDisturbing?: boolean;
}

export const CLUE_LOCATION_AR: Record<string, string> = {
  '1F Reception Desk': 'مكتب الاستقبال — الطابق الأول',
  "1F Nurse's Infirmary": 'العيادة المدرسية — الطابق الأول',
  '2F Classroom 201': 'الفصل الدراسي ٢٠١ — الطابق الثاني',
  '2F Study Seminar 2A': 'قاعة الندوات 2A — الطابق الثاني',
  '1F Indoor Courtyard Pedestal': 'قاعدة الفناء الداخلي — الطابق الأول',
  '2F Main Library Ledger': 'سجل المكتبة الرئيسية — الطابق الثاني',
  '3F Chemistry Lab 301': 'مختبر الكيمياء ٣٠١ — الطابق الثالث',
  '3F Security Control Room': 'غرفة المراقبة الأمنية — الطابق الثالث',
  '2F Rare Books Annex': 'ملحق الكتب النادرة — الطابق الثاني',
  '2F Counseling Office': 'مكتب الإرشاد الطلابي — الطابق الثاني',
  '2F Specimen Prep A': 'غرفة تحضير العينات أ — الطابق الثاني',
  '2F Biology Lab Bench': 'منضدة مختبر الأحياء — الطابق الثاني',
  '1F Boiler Storage Desk': 'مكتب مخزن الغلايات — الطابق الأول',
  'Basement Maintenance Sump': 'حوض الصيانة السفلي — القبو',
};

export const SYMBOL_AR: Record<PuzzleSymbolId, string> = {
  serpent: 'الأفعى',
  eye: 'العين',
  moon: 'الهلال',
  skull: 'الجمجمة',
  crown: 'التاج',
};

export const LAB_TONE_AR: Record<'alpha' | 'beta' | 'gamma' | 'delta', string> = {
  alpha: 'ألفا (١٨ هرتز)',
  beta: 'بيتا (٣٤ هرتز)',
  gamma: 'جاما (٥٢ هرتز)',
  delta: 'دلتا (٧٩ هرتز)',
};

export function translateBioClueToArabic(
  idx: number,
  bioPin: string,
  pinLen: number,
  isNightmare: boolean
): { titleAr: string; bodyAr: string } {
  const num = idx + 1;
  switch (idx) {
    case 0:
      return {
        titleAr: `دليل رمز المختبر الحيوي ${num}/٤`,
        bodyAr: `مذكرة المختبر رقم ١: «الرقم الأول من رمز الاحتواء الحيوي هو ${bioPin[0]}. يُمنع تماماً كتابة الأرقام الـ${pinLen} كاملة في ورقة واحدة.»`,
      };
    case 1:
      return {
        titleAr: `دليل رمز المختبر الحيوي ${num}/٤`,
        bodyAr: `السجل الطبي رقم ٢: «الرقم الثاني للوحة قفص العينة هو ${bioPin[1]}. تجاهل بطاقات الدخول غير المختومة في الإدارة أو الكافتيريا فهي أفخاخ.»`,
      };
    case 2:
      return {
        titleAr: `دليل رمز المختبر الحيوي ${num}/٤`,
        bodyAr: `ملاحظة السبورة رقم ٣: «الرقم الثالث لتجاوز القفل الحيوي هو ${bioPin[2]}. تذكّر دائماً أن تغلق أبواب الفصول خلفك.»`,
      };
    default:
      return {
        titleAr: `دليل رمز المختبر الحيوي ${num}/٤`,
        bodyAr: isNightmare
          ? `تجاوز الكابوس رقم ٤: «الرقمان الأخيران في رمز الاحتواء هما ${bioPin[3]} و ${bioPin[4]}. الرمز الكامل هو: ${bioPin}.»`
          : `إيصال المختبر رقم ٤: «الرقم الرابع والأخير هو ${bioPin[3]}. أدخل الرمز الكامل ${bioPin} في جهاز مختبر الأحياء بالطابق الثاني.»`,
      };
  }
}

export function translateArchiveClueToArabic(
  idx: number,
  archSeq: readonly PuzzleSymbolId[],
  isNightmare: boolean
): { titleAr: string; bodyAr: string } {
  const num = idx + 1;
  switch (idx) {
    case 0:
      return {
        titleAr: `دليل ختم الأرشيف ${num}/٤`,
        bodyAr: `نقش الفناء الداخلي (الرمز الأول): يبدأ الختم برمز ${SYMBOL_AR[archSeq[0]]}.`,
      };
    case 1:
      return {
        titleAr: `دليل ختم الأرشيف ${num}/٤`,
        bodyAr: `سجل أمين الأرشيف (الرمز الثاني): العلامة الثانية المنقوشة على خزانة المدير هي ${SYMBOL_AR[archSeq[1]]}.`,
      };
    case 2:
      return {
        titleAr: `دليل ختم الأرشيف ${num}/٤`,
        bodyAr: `خدوش مختبر الكيمياء (الرمز الثالث): الشعار الثالث في تسلسل الأرشيف هو ${SYMBOL_AR[archSeq[2]]}.`,
      };
    default:
      return {
        titleAr: `دليل ختم الأرشيف ${num}/٤`,
        bodyAr: isNightmare
          ? `مذكرة الأمن (الرمزان ٤–٥): أتمم ختم الأرشيف برمز ${SYMBOL_AR[archSeq[3]]} ثم ${SYMBOL_AR[archSeq[4]]}.`
          : `مذكرة الأمن (الرمز الرابع): الرمز الأخير لختم الأرشيف هو ${SYMBOL_AR[archSeq[3]]}.`,
      };
  }
}

export function translateLibraryClueToArabic(
  idx: number,
  libSeq: readonly PuzzleSymbolId[]
): { titleAr: string; bodyAr: string } {
  const num = idx + 1;
  const firstHalf = libSeq
    .slice(0, 2)
    .map((s) => SYMBOL_AR[s])
    .join(' ← ');
  const secondHalf = libSeq
    .slice(2)
    .map((s) => SYMBOL_AR[s])
    .join(' ← ');
  if (idx === 0) {
    return {
      titleAr: `دليل المكتبة السرية ${num}/٢`,
      bodyAr: `قصاصة المخطوطات النادرة ١/٢: «خلف الرف الخشبي المزيّف، أدر الرموز بهذا الترتيب أولاً: ${firstHalf}.»`,
    };
  }
  return {
    titleAr: `دليل المكتبة السرية ${num}/٢`,
    bodyAr: `ورقة المرشد الممزقة ٢/٢: «أكمل شيفرة خزانة الكتب السرية برموز: ${secondHalf}.»`,
  };
}

export function translateLabResonanceClueToArabic(
  idx: number,
  labSeq: ReadonlyArray<'alpha' | 'beta' | 'gamma' | 'delta'>
): { titleAr: string; bodyAr: string } {
  const num = idx + 1;
  if (idx === 0) {
    return {
      titleAr: `دليل الرنين الحيوي ${num}/٢`,
      bodyAr: `سجل تحضير العينات ١/٢: «اضبط ترددات الاحتواء بالترتيب: ١. ${LAB_TONE_AR[labSeq[0]]}، ٢. ${LAB_TONE_AR[labSeq[1]]}.»`,
    };
  }
  return {
    titleAr: `دليل الرنين الحيوي ${num}/٢`,
    bodyAr: `ملاحظة راسم الذبذبات ٢/٢: «أنهِ إغلاق الرنين الحيوي بالترددين: ٣. ${LAB_TONE_AR[labSeq[2]]}، ٤. ${LAB_TONE_AR[labSeq[3]]}.»`,
  };
}

export function translateBasementClueToArabic(
  idx: number,
  vaultPin: string
): { titleAr: string; bodyAr: string } {
  const num = idx + 1;
  const half = vaultPin.slice(0, 2);
  const rest = vaultPin.slice(2);
  if (idx === 0) {
    return {
      titleAr: `دليل قبو المنشأ ${num}/٢`,
      bodyAr: `سجل رئيس عمال الغلايات ١/٢: «يبدأ رمز إغلاق الطابق السفلي بالأرقام ${half}__ — السلالم أسفل غرفة الغلايات تقود إلى حوض الصرف.»`,
    };
  }
  return {
    titleAr: `دليل قبو المنشأ ${num}/٢`,
    bodyAr: `بطاقة الحوض المغمور ٢/٢: «الأرقام المتبقية لقبو المنشأ: __${rest}. الرمز الكامل: ${vaultPin}. إياك أن توقظ ما يلتف في الأسفل.»`,
  };
}

export const LORE_TRANSLATIONS_AR: Record<string, BilingualLoreTranslation> = {
  lore_b_origin_1: {
    locationLabelAr: 'نفق الغلايات السفلي — القبو',
    titleAr: 'سجل الحفر لعام ١٩٨٧',
    bodyAr:
      'أثناء حفر قبو الغلايات السفلي انشقت حفرة كلسية عميقة تحت الصالة الرياضية. زحف منها مخلوق بارد ومغطى بالحراشف قبل أن يجف الإسمنت.',
    author: 'Chief Engineer H. Vance',
    authorAr: 'كبير المهندسين هـ. فانس',
    dateLabel: 'NOV 1987',
    stamp: 'BASEMENT ARCHIVE',
  },
  lore_b_vault_1: {
    locationLabelAr: 'قبو المنشأ المختوم — القبو',
    titleAr: 'ميثاق التأسيس · المعروض صفر',
    bodyAr:
      'لم تُبنَ أكاديمية بلاكوود للتعليم قط — أجنحتها الثلاثة تشكّل ختم احتواء فوق قبو الأفعى. كل بطاقة أمنية تُسحب تُضعف الحاجز أكثر.',
    author: 'Board of Founders',
    authorAr: 'مجلس المؤسسين',
    dateLabel: 'OCT 1954',
    stamp: 'SEALED PACT',
  },
  lore_b_pump_1: {
    locationLabelAr: 'غرفة التحكم بالمضخات — القبو',
    titleAr: 'حادثة الحوض الليلي',
    bodyAr:
      'يتحول لون الماء في حوض الصرف إلى الأحمر كلما سلخ جلده أسفل غرفة الغلايات. لا تنزل إلى هنا أبداً دون مصباح يعمل.',
    author: 'Night Custodian Malik',
    authorAr: 'الحارس الليلي مالك',
    dateLabel: 'MAR 1998',
    stamp: 'MAINTENANCE LOG',
  },
  lore_lib_secret_1: {
    locationLabelAr: 'مقدس الخزانة السرية — الطابق الثاني',
    titleAr: 'سِفر أفعى بلاكوود',
    bodyAr:
      'تُقلّد بكاء الطلاب والظلال عند بيوت الدرج، وتتعلم كل اختصار في الممرات لتقطع الطريق على فرائسها المتجهة نحو مخرج الجنوب.',
    author: 'Archivist S. Al-Mansoor',
    authorAr: 'أمينة الأرشيف س. المنصور',
    dateLabel: '1979',
    stamp: 'RESTRICTED FOLIO',
  },
  lore_lib_secret_2: {
    locationLabelAr: 'خزنة المخطوطات النادرة — الطابق الثاني',
    titleAr: 'ملحق المخطط المعماري',
    bodyAr:
      'خلف رفوف المكتبة يقبع سجل طقوس عام ١٩٥٤. أرهف السمع دائماً نحو السلالم؛ فهي تصطاد عمودياً عبر جميع الطوابق.',
    author: 'Architect E. Mercer',
    authorAr: 'المهندس المعماري إ. ميرسر',
    dateLabel: 'JUN 1954',
    stamp: 'BLUEPRINT ANNEX',
  },
  lore_lab_vault_1: {
    locationLabelAr: 'خزنة احتواء العينات — الطابق الثاني',
    titleAr: 'مشروع الأفعى · التشريح الرابع',
    bodyAr:
      'فشلت تجارب السم. تنمو العينة بسرعة مخيفة في الظلام، وتستشعر اهتزازات الركض عبر البلاط الخرساني، وتنقض بهجمات خاطفة مفاجئة.',
    author: 'Dr. R. Kestrel',
    authorAr: 'د. ر. كيستريل',
    dateLabel: 'FEB 2003',
    stamp: 'BIO-CONTAINMENT',
  },
  lore_lab_bio_2: {
    locationLabelAr: 'غرفة التبريد الحيوي — الطابق الثاني',
    titleAr: 'تحذير احتواء راسم الذبذبات',
    bodyAr:
      'تُربك الشرارات الكهرومغناطيسية حفرها الحرارية للحظات، لكن الأعطال عالية الجهد على أرضية مختبر الطابق الثاني تصعق كل من يخطو فوقها دون حذر.',
    author: 'Lab Tech Nadia H.',
    authorAr: 'فنية المختبر نادية ح.',
    dateLabel: 'FEB 2003',
    stamp: 'HIGH VOLTAGE',
  },
  lore_sec_log_1: {
    locationLabelAr: 'غرفة المراقبة الأمنية — الطابق الثالث',
    titleAr: 'شريط المراقبة الليلي رقم ١٤',
    bodyAr:
      '٠٢:١٤ صباحاً — رصدت الكاميرا ٠٣ المخلوق يزحف مسرعاً بمحاذاة شرفة الصالة نحو السلالم. استخدم إنذار التمويه لإبعاده عن طريق خروجك.',
    author: 'Officer J. Darby',
    authorAr: 'الضابط ج. داربي',
    dateLabel: '02:14 AM',
    stamp: 'CCTV TAPE #14',
  },
  lore_class_101: {
    locationLabelAr: 'الفصل الدراسي ١٠١ — الطابق الأول',
    titleAr: 'هامش سبورة الاحتجاز',
    bodyAr:
      'تتحرك المقاعد حين لا يجلس عليها أحد. إذا أُغلق باب خلفك فجأة داخل الغرفة ١٠١ أو ٢٠٣ أو ٣٠٧، افحص المقبض فوراً.',
    author: 'Unknown Student',
    authorAr: 'طالب مجهول',
    dateLabel: 'DETENTION',
    stamp: 'CLASSROOM NOTE',
  },
  lore_class_307: {
    locationLabelAr: 'فصل الاحتجاز ٣٠٧ — الطابق الثالث',
    titleAr: 'دفتر الطالب المفقود',
    bodyAr:
      'في الممر الشمالي العلوي تتكرر الأبواب كحلقة لا نهائية. ابحث عن علامة العدّ البيضاء المتوهجة لكسر الوهم.',
    author: 'Tariq M. (Missing)',
    authorAr: 'طارق م. (مفقود)',
    dateLabel: 'LAST ENTRY',
    stamp: 'MISSING STUDENT',
  },
};

/**
 * 12 Searchable-Drawer Bilingual Documents discovered inside desks, filing cabinets,
 * faculty offices, library tables, bio-labs, infirmary, and basement storage.
 */
export const DRAWER_DOCUMENT_SPECS: DrawerDocumentSpec[] = [
  {
    id: 'drawer_doc_missing_layla',
    locationLabel: 'Desk Drawer · Classroom',
    locationLabelAr: 'درج مكتب · فصل دراسي',
    title: "Layla's Folded Diary Page",
    titleAr: 'صفحة من مذكرات ليلى المطوية',
    author: 'Layla Hassan, Grade 11',
    authorAr: 'ليلى حسن — الصف الحادي عشر',
    dateLabel: 'OCT 14',
    stamp: 'PERSONAL NOTE',
    bodyEn:
      'If anyone finds this inside my desk: do not stay in the hallway when the lights flicker crimson. Crawl under a desk or step inside a locker and cut your flashlight. It listens for footsteps and catches movement in the dark, yet whenever we stared straight into its eyes through the dust, it hesitated for a heartbeat.',
    bodyAr:
      'إذا عثر أحد على هذه الورقة داخل مكتبي: لا تبقَ في الممر عندما تومض الأضواء باللون القرمزي. ازحف تحت مكتب أو اختبئ داخل خزانة وأطفئ مصباحك فوراً. إنه ينصت لوقع الأقدام ويلتقط الحركة في الظلام، ومع ذلك كلما حدّقنا مباشرة في عينيه وسط الغبار كان يتردد للحظة.',
    clueHighlightEn: 'Look straight at the serpent to stall its charge, then break line of sight or hide.',
    clueHighlightAr: 'التحديق المباشر في الأفعى يبطئ اندفاعها مؤقتاً، ثم ابتعد أو اختبئ فوراً.',
  },
  {
    id: 'drawer_doc_missing_tariq',
    locationLabel: 'Student Desk Drawer',
    locationLabelAr: 'درج طاولة طالب',
    title: 'Torn Note From Missing Student Tariq',
    titleAr: 'رسالة ممزقة من الطالب المفقود طارق',
    author: 'Tariq Mansoor',
    authorAr: 'طارق منصور',
    dateLabel: 'OCT 17',
    stamp: 'MISSING PERSON',
    bodyEn:
      'The three security keycards are locked behind three wings: 1F Gymnasium, 2F Biology Lab, and 3F Principal Archive. Watch out—someone planted decoy cards in Admin and Cafeteria that shriek when touched and summon the beast straight to your floor.',
    bodyAr:
      'البطاقات الأمنية الثلاث محفوظة في ثلاثة أجنحة: الصالة الرياضية في الطابق الأول، ومختبر الأحياء في الطابق الثاني، وأرشيف المدير في الطابق الثالث. احذر—لقد وضع أحدهم بطاقات مزيّفة في الإدارة والكافتيريا تُطلق إنذاراً صاخباً يستدعي الوحش إلى طابقك فوراً.',
    clueHighlightEn: 'Real keycards sit in 1F Gym, 2F Bio Lab (sealed), and 3F Principal Archive (sealed).',
    clueHighlightAr: 'البطاقات الحقيقية موجودة في الصالة الرياضية (١)، ومختبر الأحياء (٢)، وأرشيف المدير (٣).',
  },
  {
    id: 'drawer_doc_lab_ophidian',
    locationLabel: 'Biology Lab Drawer',
    locationLabelAr: 'درج مختبر الأحياء',
    title: 'Lab Incident Brief: Specimen B-09',
    titleAr: 'تقرير حادثة المختبر: العينة B-09',
    author: 'Dr. R. Kestrel',
    authorAr: 'د. ر. كيستريل',
    dateLabel: 'FEB 2003',
    stamp: 'CLASSIFIED LAB',
    bodyEn:
      'Specimen B-09 molted three times this week inside the abandoned laboratory wing. Its auditory pits can triangulate sprinting echoes across stairwells, and broken glass or spilled puddles amplify noise drastically. Crouch when passing cracked glass shards.',
    bodyAr:
      'سلخت العينة B-09 جلدها ثلاث مرات هذا الأسبوع داخل جناح المختبر المهجور. تستطيع حسّاساتها السمعية تحديد صدى الركض عبر بيوت الدرج، كما أن الزجاج المكسور وبرك الماء تضاعف الضجيج بشكل خطير. انحنِ عند المرور فوق شظايا الزجاج.',
    clueHighlightEn: 'Crouch [C] over glass shards and paper piles to avoid alerting the serpent.',
    clueHighlightAr: 'استخدم الانحناء [C] فوق شظايا الزجاج وأكوام الورق لتفادي تنبيه الأفعى.',
  },
  {
    id: 'drawer_doc_experiment_7b',
    locationLabel: 'Specimen Prep Drawer',
    locationLabelAr: 'درج تحضير العينات',
    title: 'Experiment 7-B: Subterranean Resonance',
    titleAr: 'التجربة 7-B: الرنين تحت الأرضي',
    author: 'Blackwood Science Dept.',
    authorAr: 'قسم العلوم — أكاديمية بلاكوود',
    dateLabel: 'JAN 2003',
    stamp: 'EXPERIMENT LOG',
    bodyEn:
      'Acoustic lockout terminals in the 2F Bio Lab require calibrating Alpha, Beta, Gamma, and Delta tones in exact sequence. If an entry fails, the surge vents a loud metallic pulse into the corridor. Always verify both handwritten Prep and Oscilloscope slips before submitting.',
    bodyAr:
      'تتطلب أجهزة الإغلاق الصوتي في مختبر الأحياء بالطابق الثاني معايرة نغمات ألفا وبيتا وجاما ودلتا بالترتيب الدقيق. إذا أخطأت في الإدخال، سيطلق النظام نبضة معدنية عالية تجذب المخلوق. تحقّق دائماً من ورقتي التحضير وراسم الذبذبات قبل التأكيد.',
  },
  {
    id: 'drawer_doc_caretaker_basement',
    locationLabel: 'Faculty Office Drawer',
    locationLabelAr: 'درج مكتب هيئة التدريس',
    title: "Caretaker's Basement Warning",
    titleAr: 'تحذير الحارس بشأن القبو السفلي',
    author: 'Malik Darwish, Maintenance',
    authorAr: 'مالك درويش — قسم الصيانة',
    dateLabel: 'NOV 1999',
    stamp: 'DANGER ZONE',
    bodyEn:
      'Do not enter the Boiler stairwell unless your flashlight battery is above half charge. Down in the Sub-Level Sump the air is thick with damp mist, pipes groan like ribs, and the Sealed Origin Vault hides behind a 1987 numeric keypad lock.',
    bodyAr:
      'لا تنزل درج الغلايات ما لم يكن شحن بطارية مصباحك فوق النصف. في حوض الطابق السفلي يشتد الضباب الرطب، وتئنّ الأنابيب كالأضلاع، ويختبئ قبو المنشأ المختوم خلف قفل رقمي يعود إلى عام ١٩٨٧.',
    clueHighlightEn: 'Basement access stairs lie inside 1F Boiler Room (Far West).',
    clueHighlightAr: 'يقع درج النزول إلى القبو داخل غرفة الغلايات في أقصى غرب الطابق الأول.',
  },
  {
    id: 'drawer_doc_library_secret',
    locationLabel: 'Library Desk Drawer',
    locationLabelAr: 'درج مكتب المكتبة',
    title: 'Librarian Margin Note: False Oak Bookcase',
    titleAr: 'هامش أمين المكتبة: خزانة البلوط المزيّفة',
    author: 'Salma Al-Mansoor',
    authorAr: 'سلمى المنصور',
    dateLabel: 'SEP 1988',
    stamp: 'LIBRARY SECRET',
    bodyEn:
      'The heavy oak bookcase along the back wall of the 2F Library is mounted on brass rollers. Aligning the four Restricted Stacks crests at the lectern retracts it into a hidden sanctum containing emergency medical supplies and ancient blueprints.',
    bodyAr:
      'خزانة البلوط الثقيلة في الجدار الخلفي لمكتبة الطابق الثاني مثبّتة على بكرات نحاسية. عند مطابقة الشعارات الأربعة في منصة الكتب النادرة تنزلق الخزانة لتكشف غرفة سرية تضم إمدادات طبية ومخططات قديمة.',
  },
  {
    id: 'drawer_doc_security_protocol',
    locationLabel: 'Admin / Security Drawer',
    locationLabelAr: 'درج الإدارة / الأمن',
    title: 'Night Watch CCTV & Decoy Manual',
    titleAr: 'دليل المراقبة الليلية وإنذار التمويه',
    author: 'Security Chief Darby',
    authorAr: 'رئيس الأمن داربي',
    dateLabel: '2004',
    stamp: 'SECURITY MEMO',
    bodyEn:
      'From the 3F Security Control Room you can cycle live camera feeds across all floors, purge magnetic door jams, trigger an emergency corridor light surge, or fire a remote Decoy Alarm to pull the serpent away from the 1F South Exit.',
    bodyAr:
      'من غرفة المراقبة الأمنية في الطابق الثالث يمكنك استعراض الكاميرات الحية لجميع الطوابق، وإلغاء تعطل الأبواب المغناطيسية، وتشغيل دفعة إضاءة طارئة للممرات، أو إطلاق إنذار تمويه عن بُعد لسحب الأفعى بعيداً عن مخرج الجنوب في الطابق الأول.',
  },
  {
    id: 'drawer_doc_infirmary_notes',
    locationLabel: 'Infirmary Cabinet Drawer',
    locationLabelAr: 'درج خزانة العيادة',
    title: 'Infirmary Triage & Venom Report',
    titleAr: 'تقرير الفرز الطبي وأثر السم',
    author: 'Nurse H. Moreau',
    authorAr: 'الممرضة هـ. مورو',
    dateLabel: 'OCT 19',
    stamp: 'MEDICAL FILE',
    bodyEn:
      'A grazing ambush bite drains vitality and leaves survivors limping through the halls. Carry field medkits in reserve and use one immediately [H] before a second strike proves fatal. Spare batteries and bandages were stored inside classroom and office drawers.',
    bodyAr:
      'العضّة الخاطفة في الكمائن تستنزف طاقتك وتترك الناجي يترنح أثناء السير. احتفظ بحقيبة إسعافات أولية احتياطية واستخدمها فوراً [H] قبل أن تصبح الضربة الثانية قاتلة. تم تخزين بطاريات وضمادات إضافية داخل أدراج الفصول والمكاتب.',
  },
  {
    id: 'drawer_doc_dean_confession',
    locationLabel: "Dean's Office Drawer",
    locationLabelAr: 'درج مكتب العميد',
    title: "Principal's Sealed Ledger Extract",
    titleAr: 'مقتطف من دفتر العميد المختوم',
    author: 'Principal A. Blackwood',
    authorAr: 'مدير الأكاديمية أ. بلاكوود',
    dateLabel: 'DEC 1991',
    stamp: 'CONFIDENTIAL',
    bodyEn:
      'When the third keycard is removed from my 3F Archive, the containment wards fail completely. The creature enters its final hunt and the South Exit magnetic lock triggers a hard lockdown timer. Plan your exit path before touching the third card.',
    bodyAr:
      'عند نزع البطاقة الأمنية الثالثة من أرشيفي في الطابق الثالث، تنهار أختام الاحتواء تماماً. يدخل المخلوق مرحلة المطاردة النهائية ويبدأ العدّ التنازلي لإغلاق مخرج الجنوب. خطّط لمسار هروبك قبل لمس البطاقة الثالثة.',
  },
  {
    id: 'drawer_doc_endless_hall_warning',
    locationLabel: 'Upper Hallway Desk Drawer',
    locationLabelAr: 'درج مكتب الممر العلوي',
    title: 'Spatial Distortion Notice — 3F North Wing',
    titleAr: 'تنبيه التشوه المكاني — الجناح الشمالي ٣',
    author: 'Counselor R. Nadir',
    authorAr: 'المرشد ر. نادر',
    dateLabel: 'UNDATED',
    stamp: 'ANOMALY REPORT',
    bodyEn:
      'Students report the upper corridor stretching endlessly behind them as whispers mimic footsteps. Do not panic and sprint blindly into the jaws behind you—search the looping walls for a glowing chalk sigil to break the spatial trap.',
    bodyAr:
      'أبلغ الطلاب عن امتداد الممر العلوي إلى ما لا نهاية بينما تلاحقهم همسات تحاكي وقع الأقدام. لا تهلع وتركض عشوائياً نحو ما ينتظرك خلفك—ابحث على الجدران المتكررة عن رمز الطباشير المتوهج لكسر الفخ المكاني.',
  },
  {
    id: 'drawer_doc_cursed_relics',
    locationLabel: 'Archive Side Drawer',
    locationLabelAr: 'درج جانبي بالأرشيف',
    title: 'Marginalia on the Crimson Relics',
    titleAr: 'هوامش حول الآثار القرمزية الملعونة',
    author: 'Unknown Archivist',
    authorAr: 'ناسخ مجهول',
    dateLabel: '1962',
    stamp: 'OCCULT WARNING',
    bodyEn:
      'Two cursed relics still rest in darkened corners of the school. Taking one shatters temporary magnetic door jams across the building, but awakens an immediate surge of rage in the serpent. Touch them only if trapped behind sealed corridors.',
    bodyAr:
      'لا يزال أثران ملعونان في زوايا المدرسة المظلمة. التقاط أحدهما يحرر الأبواب المغلقة مؤقتاً في المبنى، لكنه يوقظ موجة غضب فورية لدى الأفعى. لا تلمسهما إلا إذا حوصرت خلف ممرات مغلقة.',
  },
  {
    id: 'drawer_doc_horror_whisper',
    locationLabel: 'Warped Wooden Drawer',
    locationLabelAr: 'درج خشبي ملتوي',
    title: 'Scratched Note: It Knows This Drawer',
    titleAr: 'ورقة مخدوشة: إنه يعرف هذا الدرج',
    author: 'Fresh Ink',
    authorAr: 'حبر حديث',
    dateLabel: 'TONIGHT',
    stamp: 'WARNING',
    isDisturbing: true,
    bodyEn:
      'You pulled this drawer open too loudly. Do not turn around slowly—listen to the vents above your head. Something cold has been watching your flashlight beam from the ceiling grate since you entered this room.',
    bodyAr:
      'لقد فتحت هذا الدرج بصوتٍ عالٍ جداً. لا تلتفت ببطء—استمع إلى فتحات التهوية فوق رأسك. هناك شيء بارد يراقب شعاع مصباحك من خلف شبكة السقف منذ لحظة دخولك هذه الغرفة.',
    clueHighlightEn: 'Listen closely — your footsteps or the rattling drawer may have carried down the hall.',
    clueHighlightAr: 'أنصت جيداً — ربما وصل صوت الدرج إلى الممر المجاور.',
  },
];

export function clueEntryToReadable(clue: ClueEntry): ReadableDocument {
  const locAr = clue.locationLabelAr ?? CLUE_LOCATION_AR[clue.locationLabel] ?? clue.locationLabel;
  return {
    id: clue.id,
    sourceKind: 'clue_note',
    floor: clue.floor,
    locationLabel: clue.locationLabel,
    locationLabelAr: locAr,
    title: clue.title,
    titleAr: clue.titleAr ?? clue.title,
    stamp: 'INVESTIGATION CLUE',
    bodyEn: clue.body,
    bodyAr: clue.bodyAr ?? clue.body,
    collected: true,
  };
}

export function loreEntryToReadable(doc: LoreDocumentEntry): ReadableDocument {
  const tr = LORE_TRANSLATIONS_AR[doc.id];
  return {
    id: doc.id,
    sourceKind: 'lore_doc',
    floor: doc.floor,
    locationLabel: doc.locationLabel,
    locationLabelAr: doc.locationLabelAr ?? tr?.locationLabelAr ?? doc.locationLabel,
    title: doc.title,
    titleAr: doc.titleAr ?? tr?.titleAr ?? doc.title,
    author: tr?.author,
    authorAr: tr?.authorAr,
    dateLabel: tr?.dateLabel,
    stamp: tr?.stamp ?? 'ARCHIVE FILE',
    bodyEn: doc.body,
    bodyAr: doc.bodyAr ?? tr?.bodyAr ?? doc.body,
    clueHighlightEn: doc.codeClue,
    clueHighlightAr: doc.codeClueAr ?? tr?.codeClueAr,
    collected: doc.collected,
  };
}
