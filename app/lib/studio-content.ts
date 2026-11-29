import { TRIAL_DAYS } from './subscription';

export type LocalText = readonly [fr: string, darija: string];
export const local = (text: LocalText, ar: boolean) => text[ar ? 1 : 0];

export const studioNavigation = [
  { id: 'fonctionnalites', label: ['Nos univers', 'خدماتنا'] },
  { id: 'cartes-digitales', label: ['Cartes digitales', 'الكارطات الرقمية'] },
  { id: 'realisations', label: ['Galerie', 'گاليري'] },
  { id: 'contact', label: ['Contact', 'التواصل'] },
] satisfies { id: string; label: LocalText }[];

export const STUDIO_WHATSAPP = '212661446664';

export function studioWhatsApp(ar: boolean, subject?: string) {
  return (
    'https://wa.me/' +
    STUDIO_WHATSAPP +
    (subject
      ? '?text=' +
        encodeURIComponent(
          ar
            ? 'سلام SoraLink، بغيت نعرف التفاصيل والثمن ديال هاد الخدمة: ' + subject + '.'
            : 'Bonjour SoraLink, je souhaite avoir des informations et un tarif pour : ' +
                subject +
                '.',
        )
      : '')
  );
}

const image = (name: string, width: number, height: number) => ({
  src: '/landing/studio/' + name + '.webp',
  width,
  height,
});

export const studioMedia = {
  hero: image('hero', 1500, 1000),
  digital: image('digital', 1100, 825),
  businessCards: image('cartes', 410, 615),
  flyers: image('flyers', 410, 615),
  posters: image('affiches', 410, 615),
  stickers: image('stickers', 410, 615),
  packaging: image('packaging', 410, 615),
  largePrint: image('grand-format', 410, 615),
  photography: image('photo', 768, 1024),
  objects: image('objets', 768, 1024),
};

export const studioWorlds = [
  {
    key: 'digital',
    title: ['SoraLink Digital', 'SoraLink الرقمية'],
    description: [
      'Cartes digitales, cartes NFC et présence professionnelle en ligne.',
      'كارطات رقمية، كارطات NFC وحضور مهني فالإنترنت.',
    ],
    href: '#cartes-digitales',
    media: studioMedia.digital,
  },
  {
    key: 'print',
    title: ['SoraPrint', 'SoraPrint'],
    description: [
      'Cartes de visite, flyers, grands formats et supports publicitaires.',
      'كارطات الزيارة، فلايرات، طباعة كبيرة ولوازم الإشهار.',
    ],
    href: '#impression',
    media: studioMedia.businessCards,
  },
  {
    key: 'photo',
    title: ['Photographie', 'التصاور'],
    description: [
      'Tirages, agrandissements, cadres et restauration de photos.',
      'طباعة وتكبير التصاور، الكادرات وإصلاح التصاور القديمة.',
    ],
    href: '#photographie',
    media: studioMedia.photography,
  },
  {
    key: 'objects',
    title: ['Personnalisation', 'التخصيص'],
    description: [
      'Mugs, textiles, cadeaux sur mesure et objets promotionnels.',
      'كيسان، حوايج، هدايا ولوازم إشهارية على القياس.',
    ],
    href: '#personnalisation',
    media: studioMedia.objects,
  },
] satisfies {
  key: string;
  title: LocalText;
  description: LocalText;
  href: string;
  media: (typeof studioMedia)[keyof typeof studioMedia];
}[];

export type StudioProduct = {
  id: string;
  title: LocalText;
  description: LocalText;
  media: (typeof studioMedia)[keyof typeof studioMedia];
};

export const printProducts: StudioProduct[] = [
  {
    id: 'cartes',
    title: ['Cartes de visite', 'كارطات الزيارة'],
    description: [
      'Du papier, un format et une finition choisis pour votre identité visuelle.',
      'كنختارو معاك الورق والقياس والفينيش اللي مناسبين للهوية ديالك.',
    ],
    media: studioMedia.businessCards,
  },
  {
    id: 'flyers',
    title: ['Flyers et dépliants', 'فلايرات ومطويات'],
    description: [
      'Présentez une offre, un événement ou un catalogue dans un format facile à distribuer.',
      'قدّم العرض، المناسبة ولا الكاتالوگ ديالك فورق ساهل فالتوزيع.',
    ],
    media: studioMedia.flyers,
  },
  {
    id: 'affiches',
    title: ['Affiches', 'الأفيشات'],
    description: [
      'Des visuels pour une vitrine, un événement ou un point de vente.',
      'تصاميم للواجهة، للمناسبات ولا للمحل ديالك.',
    ],
    media: studioMedia.posters,
  },
  {
    id: 'stickers',
    title: ['Stickers et étiquettes', 'ستيكرات وإيتيكيتات'],
    description: [
      'Habillez vos produits, vos colis ou vos cadeaux avec des étiquettes à votre image.',
      'زيّن المنتجات، الطرود ولا الهدايا ديالك بإيتيكيتات بتصميمك.',
    ],
    media: studioMedia.stickers,
  },
  {
    id: 'packaging',
    title: ['Packaging', 'التغليف'],
    description: [
      'Boîtes, inserts et finitions imprimées pour soigner la présentation de vos produits.',
      'علب، بطاقات داخلية ولمسات مطبوعة باش تقدّم المنتجات ديالك مزيان.',
    ],
    media: studioMedia.packaging,
  },
  {
    id: 'grand-format',
    title: ['Impression grand format', 'الطباعة فالقياسات الكبيرة'],
    description: [
      'Des impressions adaptées à votre espace, à la visibilité souhaitée et au support.',
      'طباعة مناسبة للبلاصة ديالك، للمادة المستعملة وللمسافة اللي غادي تبان منها.',
    ],
    media: studioMedia.largePrint,
  },
];

export const photoServices: LocalText[] = [
  ['Tirages et agrandissements', 'طباعة وتكبير التصاور'],
  ['Cadres photo personnalisés', 'كادرات تصاور على القياس'],
  ['Restauration de photos', 'إصلاح التصاور القديمة'],
];

export const objectServices: LocalText[] = [
  ['Mugs personnalisés', 'كيسان بالتصميم ديالك'],
  ['T-shirts et textiles imprimés', 'تيشورتات وحوايج مطبوعة'],
  ['Cadeaux personnalisés', 'هدايا مخصّصة'],
  ['Objets promotionnels', 'لوازم الإشهار'],
];

export const studioGallery = {
  all: ['Tout', 'الكل'],
  digital: ['Digital', 'رقمي'],
  print: ['Impression', 'الطباعة'],
  photo: ['Photo', 'التصاور'],
  objects: ['Objets', 'الهدايا'],
} satisfies Record<string, LocalText>;

export const galleryImages = [
  { category: 'print', title: printProducts[4].title, media: studioMedia.packaging },
  {
    category: 'photo',
    title: ['Tirages et cadres', 'التصاور والكادرات'],
    media: studioMedia.photography,
  },
  {
    category: 'objects',
    title: ['Objets et textiles', 'هدايا وحوايج'],
    media: studioMedia.objects,
  },
  {
    category: 'digital',
    title: ['Carte NFC et carte digitale', 'كارط NFC وكارط رقمية'],
    media: studioMedia.digital,
  },
  { category: 'print', title: printProducts[3].title, media: studioMedia.stickers },
  { category: 'print', title: printProducts[1].title, media: studioMedia.flyers },
] satisfies {
  category: keyof typeof studioGallery;
  title: LocalText;
  media: StudioProduct['media'];
}[];

export const studioFAQ = [
  [
    ['Faut-il installer une application ?', 'واش خاص شي تطبيق؟'],
    [
      'Non. Votre client approche la carte d’un téléphone compatible NFC ou scanne son QR code.',
      'لا. الزبون كيقرّب الكارط لتلفون متوافق مع NFC ولا كيمسح رمز QR.',
    ],
  ],
  [
    ['Puis-je modifier ma page ?', 'واش نقدر نبدّل الصفحة ديالي؟'],
    [
      'Oui, avec les packs 2 à 4 pendant votre abonnement. Le lien reste identique. Le pack 1 ouvre directement l’action choisie à la commande.',
      'إيه، فالباقات 2 حتى 4 خلال الاشتراك، والرابط كيبقى هو هو. الباقة 1 كتحل مباشرة الإجراء اللي اخترتي فالطلب.',
    ],
  ],
  [
    ['Comment commander ?', 'كيفاش نطلب؟'],
    [
      'Indiquez le produit, la quantité et le délai souhaités sur WhatsApp. Nous confirmons le visuel, le tarif et les modalités de livraison.',
      'قول لينا فواتساب شنو بغيتي، شحال من قطعة وفاش محتاجها. كنأكدو معاك التصميم والثمن والتوصيل.',
    ],
  ],
  [
    ['Que comprend le renouvellement ?', 'شنو كيشمل التجديد؟'],
    [
      'Les packs 2 à 4 se renouvellent à 149 DH/an, avec toutes les fonctions de votre pack, l’hébergement et les modifications. Aucun prélèvement automatique. Le pack 1 est sans abonnement.',
      'الباقات 2 حتى 4 كتتجدد بـ149 درهم فالعام، بجميع الوظائف والاستضافة والتعديلات. بلا اقتطاع تلقائي. الباقة 1 بلا اشتراك.',
    ],
  ],
] satisfies [LocalText, LocalText][];

export const studioCopy = {
  project: ['Un projet sur mesure', 'مشروع على القياس'],
  locationKicker: ['Studio créatif à Oujda', 'ستوديو إبداعي فوجدة'],
  headlineStart: ['Le digital', 'الرقمي'],
  headlineAccent: ['rencontre', 'كيتلاقى مع'],
  headlineEnd: ['la création.', 'الإبداع.'],
  heroDescription: [
    'Cartes digitales, impression, photographie et objets personnalisés.',
    'كارطات رقمية، طباعة، تصاور وهدايا مخصّصة.',
  ],
  discover: ['Découvrir nos créations', 'اكتشف خدمتنا'],
  order: ['Commander sur WhatsApp', 'طلب فواتساب'],
  heroAlt: [
    'Carte NFC SoraLink, smartphone, cartes imprimées, mug personnalisé et dépliant.',
    'كارط NFC ديال SoraLink، تلفون، كارطات مطبوعة، كاس مخصّص ومطوية.',
  ],
  explore: ['Découvrir notre approche', 'تعرّف على الطريقة ديالنا'],
  worldsLabel: ['Nos univers', 'خدماتنا'],
  worldsTitle: ['De l’écran à la matière.', 'من الشاشة للحوايج اللي كتلمسها.'],
  worldsIntro: [
    'Quatre façons de donner forme à vos projets, pour votre activité ou pour offrir.',
    'أربع طرق باش تعطيو الشكل لمشاريعكم، للخدمة ولا للهدية.',
  ],
  digitalAlt: [
    'Une carte NFC noire et une carte digitale sur smartphone.',
    'كارط NFC كحلة وكارط رقمية فالتلفون.',
  ],
  digitalLabel: ['SoraLink Digital', 'SoraLink الرقمية'],
  digitalTitle: ['Votre identité à portée de main.', 'الهوية المهنية ديالك ديما معاك.'],
  digitalBody: [
    'Réunissez vos coordonnées et vos liens sur une page personnalisée. Partagez-la par lien, code QR ou carte NFC.',
    'جمع معلومات التواصل والروابط ديالك فصفحة مخصّصة. شاركها برابط، كود QR ولا كارط NFC.',
  ],
  signup: ['Créer ma carte gratuitement', 'صايب الكارط ديالك فابور'],
  seeNfc: ['Découvrir les cartes NFC', 'اكتشف كارطات NFC'],
  trial: [`Essai gratuit de ${TRIAL_DAYS} jours.`, `تجربة فابور لمدة ${TRIAL_DAYS} يوم.`],
  seeDemo: ['Voir un exemple de carte', 'شوف مثال ديال الكارط'],
  printTitle: ['Impression et communication.', 'الطباعة والإشهار.'],
  printBody: [
    'Choisissez un support pour votre marque, votre vitrine ou votre événement.',
    'اختار اللي مناسب للماركة ديالك، للواجهة ولا للمناسبة ديالك.',
  ],
  atelierLabel: ['Photographie et personnalisation', 'التصاور والهدايا المخصّصة'],
  photoAlt: [
    'Tirages et cadres photo mis en scène sur un plan de travail.',
    'تصاور مطبوعة وكادرات فوق طابلة.',
  ],
  photoLabel: ['Photographie', 'التصاور'],
  photoTitle: ['Des photos qui durent.', 'تصاور كتبقى.'],
  objectsAlt: [
    'Mug, textile et accessoires personnalisés dans des tons crème et orange.',
    'كاس، حوايج ولوازم مخصّصة بالكريمي والبرتقالي.',
  ],
  objectsLabel: ['Personnalisation', 'التخصيص'],
  objectsTitle: ['Des objets à votre image.', 'حوايج بالتصميم ديالك.'],
  approachLabel: ['Notre approche créative', 'الطريقة ديالنا فالإبداع'],
  approachTitle: [
    'Vos idées prennent forme, du premier visuel au dernier détail.',
    'الأفكار ديالكم كتاخذ الشكل، من أول تصميم حتى لآخر تفصيلة.',
  ],
  approachBody: [
    'Nous utilisons l’intelligence artificielle pour explorer des pistes graphiques, créer des visuels et restaurer des photos. Le studio affine les compositions et prépare les fichiers pour l’impression ou la personnalisation.',
    'كنستعملو الذكاء الاصطناعي باش نجرّبو أفكار فالتصميم، نصايبو الصور ونصلحو التصاور القديمة. فالستوديو كنضبطو التصميم ونوجدو الملفات للطباعة ولا للتخصيص.',
  ],
  creativeService: ['Création graphique et préparation de visuels', 'التصميم وتجهيز الصور'],
  discussIdea: ['Parler de votre idée', 'نهضرو على فكرتك'],
  offersLabel: ['Offres digitales', 'العروض الرقمية'],
  offersTitle: ['Cartes et options.', 'الكارطات والاختيارات.'],
  moreExamples: ['Voir les exemples de cartes', 'شوف أمثلة ديال الكارطات'],
  faqLabel: ['Questions fréquentes', 'الأسئلة اللي كتعاود'],
  location: ['Oujda, Maroc', 'وجدة، المغرب'],
  contactTitle: ['Parlons de votre projet.', 'نهضرو على المشروع ديالك.'],
  contactBody: [
    'Un imprimé, un cadeau, une carte digitale ou un projet sur mesure ? Dites-nous ce que vous imaginez.',
    'طباعة، هدية، كارط رقمية ولا مشروع على القياس؟ قول لينا شنو فبالك.',
  ],
  contactWhatsApp: ['Parlons de votre projet sur WhatsApp', 'نهضرو على مشروعك فواتساب'],
  contactDigital: ['Accéder aux cartes digitales', 'شوف الكارطات الرقمية'],
} satisfies Record<string, LocalText>;

export const galleryCopy = {
  close: ['Fermer', 'سدّ'],
  quote: ['Demander un devis sur WhatsApp', 'سولنا على الثمن فواتساب'],
  label: ['La galerie', 'الگاليري'],
  title: ['Nos univers en images.', 'أفكار كتاخذ شكلها.'],
  description: [
    'Visuels de démonstration des produits et finitions.',
    'نماذج توضيحية للمنتجات والتشطيبات.',
  ],
  filter: ['Filtrer les images', 'صنّف الصور'],
  previous: ['Image précédente', 'الصورة اللي قبل'],
  next: ['Image suivante', 'الصورة اللي من بعد'],
} satisfies Record<string, LocalText>;
