import { AspectRatioKey, AspectRatioSpec, Language, StudioPreset } from '@/types/studio';

export const ASPECT_RATIOS: Record<AspectRatioKey, AspectRatioSpec> = {
  '1:1': {
    key: '1:1',
    width: 1080,
    height: 1080,
    labelAr: '1:1 مربع',
    labelEn: '1:1 Square',
    platformAr: 'منشور إنستغرام ومتاجر',
    platformEn: 'Instagram Post & Catalog',
  },
  '9:16': {
    key: '9:16',
    width: 1080,
    height: 1920,
    labelAr: '9:16 طولي',
    labelEn: '9:16 Story',
    platformAr: 'ريلز وتيك توك وستوري',
    platformEn: 'Reels, TikTok & Story',
  },
  '4:5': {
    key: '4:5',
    width: 1080,
    height: 1350,
    labelAr: '4:5 إعلاني',
    labelEn: '4:5 Portrait Ad',
    platformAr: 'إعلان ممول عالي التحويل',
    platformEn: 'High-Converting Feed Ad',
  },
};

export const STUDIO_PRESETS: StudioPreset[] = [
  {
    id: 'marble-gold',
    titleAr: 'رخام فاخر وإضاءة ذهبية',
    titleEn: 'Luxury Marble & Gold Light',
    subtitleAr: 'رخام كرارا مصقول مع انعكاس شمس دافئ',
    subtitleEn: 'Polished veined marble with warm golden caustics',
    tagAr: 'عطور وتجميل',
    tagEn: 'Perfume & Beauty',
    swatchColors: ['#2C261D', '#C9A44C', '#EFE9DC'],
    aiScenePrompt:
      'Placed on an opulent cream-and-gold veined Carrara marble pedestal, bathed in warm golden-hour window light rays, subtle champagne bokeh background, high-end commercial perfume and cosmetics studio photography, sharp focus, realistic contact shadows.',
  },
  {
    id: 'minimal-podium',
    titleAr: 'منصة عرض عصرية نظيفة',
    titleEn: 'Minimalist Architectural Podium',
    subtitleAr: 'منصة هندسية ناعمة بإضاءة سوفت بوكس متوازنة',
    subtitleEn: 'Clean sculptural plaster podium with diffused softbox light',
    tagAr: 'أزياء وإلكترونيات',
    tagEn: 'Fashion & Tech',
    swatchColors: ['#1F2024', '#8F939C', '#E4E2DD'],
    aiScenePrompt:
      'Standing on a sleek matte architectural stone podium with minimalist geometric arches in soft warm-grey tones, balanced diffused commercial softbox lighting, crisp shadows, clean contemporary editorial campaign style.',
  },
  {
    id: 'dark-luxury',
    titleAr: 'إضاءة درامية داكنة',
    titleEn: 'Dark Obsidian Dramatic',
    subtitleAr: 'قاعدة حجر بركاني أسود مع إضاءة حواف ذهبية',
    subtitleEn: 'Volcanic black slate base with golden rim spotlight',
    tagAr: 'ساعات وعطور فاخرة',
    tagEn: 'Luxury & Prestige',
    swatchColors: ['#09090B', '#23201B', '#D4AF37'],
    aiScenePrompt:
      'Resting on a dark wet volcanic obsidian stone surface, dramatic chiaroscuro studio spotlight from above with warm amber rim lighting outlining the product silhouette, deep moody dark background, ultra-luxury commercial campaign.',
  },
  {
    id: 'botanical-wood',
    titleAr: 'طاولة طبيعية وأوراق شجر',
    titleEn: 'Warm Wood & Botanical',
    subtitleAr: 'خشب جوز دافئ مع ظلال أوراق طبيعية ناعمة',
    subtitleEn: 'Rich walnut wood surface with dappled botanical leaf shadows',
    tagAr: 'حلويات ومطاعم',
    tagEn: 'Sweets & Culinary',
    swatchColors: ['#2B1D14', '#5A6B47', '#D8B98A'],
    aiScenePrompt:
      'Artfully arranged on a warm handcrafted walnut wood tabletop surrounded by subtle fresh Mediterranean olive and botanical leaves, soft natural morning sunlight casting organic leaf shadows, appetizing gourmet commercial photography.',
  },
  {
    id: 'custom',
    titleAr: 'مشهد مخصص بوصفك',
    titleEn: 'Custom Scene Prompt',
    subtitleAr: 'اكتب أي بيئة أو إضاءة أو خلفية تتخيلها',
    subtitleEn: 'Describe any bespoke studio backdrop or mood',
    tagAr: 'إبداع حر',
    tagEn: 'Bespoke AI',
    swatchColors: ['#181622', '#C9A44C', '#7C6A46'],
    aiScenePrompt: '',
  },
];

export const UI_COPY = {
  ar: {
    brandDefaultName: 'استوديو المنتجات الذكي',
    brandDefaultSub: 'Pocket AI Product Studio',
    demoBadgeActive: 'معاينة مخصصة للعميل',
    trojanBtn: 'تخصيص لمتجر عميل',
    apiKeyBtn: 'مفتاح Gemini',
    apiKeyConnected: 'Gemini مفعّل',
    langSwitch: 'EN',
    engineLocalTitle: 'استوديو محلي فوري',
    engineLocalBadge: 'مجاناً 100% بدون مفتاح',
    engineGeminiTitle: 'توليد Gemini AI',
    engineGeminiBadge: 'مشاهد واقعية متقدمة',
    uploadTitle: 'ارفع صورة المنتج الخام',
    uploadSubtitle:
      'التقط صورة بكاميرا الهاتف أو اخترها من المعرض لتحويلها إلى إعلان استوديو فاخر خلال ثوانٍ',
    btnGallery: 'اختيار من المعرض',
    btnCamera: 'التقاط بالكاميرا',
    btnChangePhoto: 'تغيير الصورة',
    step1Label: '١. مقاس الإعلان',
    step2Label: '٢. مشهد الاستوديو',
    step3Label: '٣. المعالجة والتصدير',
    customPromptLabel:
      'صف مشهد الاستوديو المطلوب (مثال: على رمال ذهبية عند الغروب مع قطرات ماء)',
    customPromptPlaceholder:
      'اكتب وصف الخلفية والإضاءة والجو العام للمنتج...',
    generateBtn: 'توليد الصورة الإعلانية',
    regenerateBtn: 'إعادة التوليد بالمشهد المختار',
    processingTitle: 'جاري تجهيز المشهد الإعلاني...',
    beforeLabel: 'الأصلية',
    afterLabel: 'الاستوديو',
    sliderHint: 'اسحب للمقارنة بين الأصل والنتيجة',
    downloadPng: 'تحميل PNG عالي الدقة',
    shareQuick: 'مشاركة سريعة للعميل',
    shareSuccess: 'تم تجهيز الصورة للمشاركة',
    fallbackNotice:
      'تم استخدام العزل المحلي الذكي السريع (بدون إنترنت/نموذج) مع ضبط إضاءة الاستوديو.',
    errorNoImage: 'يرجى رفع أو التقاط صورة للمنتج أولاً.',
    errorNoCustomPrompt:
      'يرجى كتابة وصف المشهد المخصص أو اختيار أحد القوالب الجاهزة.',
    errorNoApiKey:
      'للتوليد المتقدم عبر Gemini، أدخل مفتاح API المجاني أو استخدم وضع الاستوديو المحلي الفوري.',
    trojanTitle: 'وضع التخصيص التجاري (Trojan Demo)',
    trojanDesc:
      'خصّص الواجهة والعلامة المائية باسم وشعار متجر العميل المستهدف لإرسال عينة إعلانية تبهره وتغلق الصفقة فوراً.',
    trojanEnableLabel: 'تفعيل هوية متجر العميل',
    trojanStoreNameLabel: 'اسم المتجر أو العلامة التجارية',
    trojanStoreNamePlaceholder: 'مثال: عطور النخبة الملكية',
    trojanTaglineLabel: 'وصف مختصر أو حساب المتجر (اختياري)',
    trojanTaglinePlaceholder: 'مثال: @elite.perfumes • صنعاء',
    trojanLogoLabel: 'شعار المتجر (PNG / JPG / SVG)',
    trojanUploadLogo: 'رفع شعار المتجر',
    trojanRemoveLogo: 'حذف الشعار',
    trojanPositionLabel: 'موقع العلامة المائية على الصورة',
    posBottomStart: 'أسفل اليمين',
    posBottomEnd: 'أسفل اليسار',
    posTopEnd: 'أعلى اليسار',
    trojanSaveBtn: 'تطبيق الهوية على الاستوديو',
    trojanResetBtn: 'استعادة الهوية الافتراضية',
    apiModalTitle: 'إعداد مفتاح Gemini API (BYOK)',
    apiModalDesc:
      'يُحفظ مفتاحك محلياً داخل متصفح هاتفك فقط (localStorage) ولا يُرسل لأي خادم خارجي. يمكنك الحصول على مفتاح مجاني من Google AI Studio.',
    apiKeyInputLabel: 'مفتاح Gemini API Key',
    apiKeyPlaceholder: 'AIzaSy...',
    apiSaveBtn: 'حفظ وتفعيل Gemini AI',
    apiClearBtn: 'مسح المفتاح',
    apiGetKeyLink: 'احصل على مفتاح مجاني من Google AI Studio',
    closeBtn: 'إغلاق',
  },
  en: {
    brandDefaultName: 'Pocket AI Product Studio',
    brandDefaultSub: 'Luxury Commercial Ad Generator',
    demoBadgeActive: 'Client Whitelabel Preview',
    trojanBtn: 'Client Whitelabel',
    apiKeyBtn: 'Gemini Key',
    apiKeyConnected: 'Gemini Active',
    langSwitch: 'عربي',
    engineLocalTitle: 'Instant Local Studio',
    engineLocalBadge: '100% Free • No API Key',
    engineGeminiTitle: 'Gemini AI Studio',
    engineGeminiBadge: 'Generative Scene Relighting',
    uploadTitle: 'Upload Raw Product Photo',
    uploadSubtitle:
      'Snap with your phone camera or pick from gallery to transform into a luxury studio ad in seconds',
    btnGallery: 'Choose Photo',
    btnCamera: 'Use Camera',
    btnChangePhoto: 'Replace Photo',
    step1Label: '1. Ad Aspect Ratio',
    step2Label: '2. Studio Scene Preset',
    step3Label: '3. Render & Export',
    customPromptLabel: 'Describe your bespoke studio backdrop & lighting',
    customPromptPlaceholder:
      'e.g., Floating over golden desert dunes at sunset with subtle water droplets...',
    generateBtn: 'Generate Studio Ad',
    regenerateBtn: 'Re-Render Selected Scene',
    processingTitle: 'Crafting Your Studio Visual...',
    beforeLabel: 'Before',
    afterLabel: 'Studio Ad',
    sliderHint: 'Drag slider to compare raw vs. studio',
    downloadPng: 'Download High-Res PNG',
    shareQuick: 'Quick Share to Client',
    shareSuccess: 'Ad ready to share',
    fallbackNotice:
      'Rendered using fast offline smart matting & studio lighting.',
    errorNoImage: 'Please upload or capture a product photo first.',
    errorNoCustomPrompt:
      'Please enter a custom scene description or pick a preset.',
    errorNoApiKey:
      'Enter your free Gemini API key in settings, or switch to Instant Local Studio mode.',
    trojanTitle: 'Client Whitelabel (Trojan Demo)',
    trojanDesc:
      'Brand the studio header and ad watermark with your prospect store’s name and logo to send tailored demo visuals that close B2B deals.',
    trojanEnableLabel: 'Enable Client Store Branding',
    trojanStoreNameLabel: 'Target Store / Brand Name',
    trojanStoreNamePlaceholder: 'e.g., Maison Al-Nukhbah Parfums',
    trojanTaglineLabel: 'Subtitle or Social Handle (Optional)',
    trojanTaglinePlaceholder: 'e.g., @maison.nukhbah',
    trojanLogoLabel: 'Store Logo (PNG / JPG / SVG)',
    trojanUploadLogo: 'Upload Store Logo',
    trojanRemoveLogo: 'Remove Logo',
    trojanPositionLabel: 'Watermark Corner Position',
    posBottomStart: 'Bottom Left',
    posBottomEnd: 'Bottom Right',
    posTopEnd: 'Top Right',
    trojanSaveBtn: 'Apply Client Branding',
    trojanResetBtn: 'Reset Default Studio',
    apiModalTitle: 'Gemini API Key (BYOK)',
    apiModalDesc:
      'Your key is stored strictly in your browser’s localStorage and never touches any third-party server. Create a free key in Google AI Studio.',
    apiKeyInputLabel: 'Gemini API Key',
    apiKeyPlaceholder: 'AIzaSy...',
    apiSaveBtn: 'Save & Enable Gemini AI',
    apiClearBtn: 'Remove Key',
    apiGetKeyLink: 'Get a free API key from Google AI Studio',
    closeBtn: 'Close',
  },
} as const;

export function getDirectionalBadgeLabel(
  position: 'bottom-start' | 'bottom-end' | 'top-end',
  lang: Language
): string {
  const copy = UI_COPY[lang];
  if (position === 'bottom-start') return copy.posBottomStart;
  if (position === 'bottom-end') return copy.posBottomEnd;
  return copy.posTopEnd;
}
