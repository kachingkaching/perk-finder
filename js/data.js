/* What the app knows about the world before you tell it anything.

   Two vocabularies do the work of search. CATEGORIES gives each kind of
   spending a list of the words someone would actually type at a till — in
   English and in Chinese, because half the shop signs in Hong Kong are. MERCHANT
   HINTS goes the other way: name a shop and it tells you what kind of shop it
   is, so a perk tagged only "Hung Fook Tong" still answers "herbal tea".

   Neither list needs to be complete. Anything missing can be typed into a
   perk's own keywords, and the AI fallback covers the rest. */

export const SOURCE_TYPES = [
  { id: 'card', label: 'Credit card', icon: '💳' },
  { id: 'platform', label: 'Payment app', icon: '📱' },
  { id: 'physical', label: 'Physical coupon', icon: '🎟️' },
  { id: 'membership', label: 'Membership', icon: '🪪' }
];

/* `label` is how the form asks about one; `plural` is how a filter chip names a
   group of them, in the words someone would actually use. */
export const KINDS = [
  { id: 'earn', label: 'Earns miles or points', plural: 'Miles & points', icon: '✈️' },
  { id: 'discount', label: 'Money off', plural: 'Discounts', icon: '🏷️' },
  { id: 'voucher', label: 'A voucher I paid for', plural: 'Cash coupons', icon: '🎫' },
  { id: 'cashback', label: 'Cashback', plural: 'Cashback', icon: '💰' },
  { id: 'bogo', label: 'Buy one get one', plural: 'Two for one', icon: '👯' },
  { id: 'other', label: 'Something else', plural: 'Other', icon: '🏷️' }
];

export const CATEGORIES = [
  { id: 'transport', label: 'Transport', terms: ['bus', 'minibus', 'mtr', 'subway', 'metro', 'train', 'tram', 'ferry', 'taxi', 'octopus', 'commute', 'fare', 'ride', 'transit', '巴士', '小巴', '港鐵', '地鐵', '電車', '渡輪', '的士', '八達通', '車費', '交通'] },
  { id: 'dining', label: 'Restaurants', terms: ['restaurant', 'dining', 'dinner', 'lunch', 'eat', 'food', 'meal', 'yum cha', 'dim sum', 'hotpot', 'sushi', '餐廳', '食飯', '午餐', '晚餐', '飲茶', '點心', '火鍋', '壽司'] },
  { id: 'fast-food', label: 'Fast food', terms: ['fast food', 'burger', 'mcdonalds', 'kfc', 'takeaway', '快餐', '漢堡'] },
  { id: 'cafe', label: 'Coffee & cafés', terms: ['coffee', 'cafe', 'café', 'latte', 'espresso', 'starbucks', '咖啡', '咖啡店'] },
  { id: 'bubble-tea', label: 'Bubble tea', terms: ['bubble tea', 'boba', 'milk tea', 'pearl tea', '珍珠奶茶', '奶茶', '手搖'] },
  { id: 'herbal-tea', label: 'Herbal tea & Chinese soup', terms: ['herbal tea', 'herbal', 'chinese tea', 'turtle jelly', 'soup', 'tonic', '涼茶', '龜苓膏', '糖水', '湯', '中式'] },
  { id: 'dessert', label: 'Dessert & bakery', terms: ['dessert', 'bakery', 'cake', 'bread', 'ice cream', 'pastry', '甜品', '麵包', '蛋糕', '雪糕'] },
  { id: 'delivery', label: 'Food delivery', terms: ['delivery', 'deliveroo', 'foodpanda', 'keeta', 'takeout', '外賣', '送餐'] },
  { id: 'groceries', label: 'Supermarket', terms: ['supermarket', 'groceries', 'grocery', 'wellcome', 'parknshop', 'market', '超級市場', '超市', '買餸', '街市'] },
  { id: 'convenience', label: 'Convenience store', terms: ['convenience', '7-eleven', '7 eleven', 'seven eleven', 'circle k', '便利店'] },
  { id: 'pharmacy', label: 'Pharmacy & health', terms: ['pharmacy', 'drugstore', 'watsons', 'mannings', 'medicine', 'supplement', 'vitamins', '藥房', '藥妝', '保健'] },
  { id: 'beauty', label: 'Beauty & skincare', terms: ['skincare', 'beauty', 'cosmetics', 'makeup', 'sasa', 'salon', 'facial', '護膚', '化妝', '美容'] },
  { id: 'clothing', label: 'Clothing & fashion', terms: ['clothes', 'clothing', 'fashion', 'shoes', 'uniqlo', 'apparel', 'bag', '服裝', '衫', '鞋'] },
  { id: 'department', label: 'Department stores', terms: ['department store', 'mall', 'sogo', 'yata', 'aeon', '百貨', '商場'] },
  { id: 'electronics', label: 'Electronics', terms: ['electronics', 'phone', 'laptop', 'computer', 'apple store', 'gadget', '電器', '電子產品'] },
  { id: 'online', label: 'Online shopping', terms: ['online', 'ecommerce', 'e-commerce', 'taobao', 'amazon', 'hktvmall', 'website', '網購', '網上'] },
  { id: 'travel', label: 'Travel', terms: ['travel', 'flight', 'flights', 'airline', 'hotel', 'airbnb', 'booking', 'holiday', 'trip', 'airport', '旅行', '機票', '酒店', '飛機'] },
  { id: 'entertainment', label: 'Cinema & entertainment', terms: ['cinema', 'movie', 'film', 'concert', 'karaoke', 'ticket', 'show', '電影', '戲院', '演唱會', 'ktv'] },
  { id: 'fitness', label: 'Fitness & sport', terms: ['gym', 'fitness', 'yoga', 'sport', 'swimming', 'class', '健身', '瑜伽', '運動'] },
  { id: 'fuel', label: 'Fuel & parking', terms: ['petrol', 'gas station', 'fuel', 'parking', 'car park', 'shell', 'caltex', '入油', '油站', '泊車', '停車場'] },
  { id: 'utilities', label: 'Bills & utilities', terms: ['bill', 'bills', 'utilities', 'electricity', 'water', 'phone bill', 'broadband', 'insurance', '賬單', '電費', '水費', '保險'] },
  { id: 'books', label: 'Books & stationery', terms: ['book', 'books', 'bookstore', 'stationery', '書', '書店', '文具'] },
  { id: 'home', label: 'Home & furniture', terms: ['furniture', 'ikea', 'homeware', 'household', '傢俬', '家品'] },
  { id: 'anything', label: 'Anything', terms: ['anything', 'everything', 'all spending', 'general', '任何', '所有'] }
];

export const CATEGORY_LABEL = Object.fromEntries(CATEGORIES.map(c => [c.id, c.label]));

/* Kept apart from CATEGORIES so the term lists above stay readable. Only used
   for browsing — nothing in search depends on them. */
export const CATEGORY_ICON = {
  transport: '🚌',
  dining: '🍽️',
  'fast-food': '🍔',
  cafe: '☕',
  'bubble-tea': '🧋',
  'herbal-tea': '🍵',
  dessert: '🍰',
  delivery: '🛵',
  groceries: '🛒',
  convenience: '🏪',
  pharmacy: '💊',
  beauty: '💄',
  clothing: '👕',
  department: '🏬',
  electronics: '🔌',
  online: '📦',
  travel: '✈️',
  entertainment: '🎬',
  fitness: '🏋️',
  fuel: '⛽',
  utilities: '🧾',
  books: '📚',
  home: '🛋️',
  anything: '✨'
};

/* Name a shop, get the kind of shop it is. Only needed for places whose name
   does not say what they sell — which in practice is most of them. */
export const MERCHANT_HINTS = {
  'hung fook tong': ['herbal-tea'],
  '鴻福堂': ['herbal-tea'],
  'hoi tin tong': ['herbal-tea'],
  '海天堂': ['herbal-tea'],
  'watsons': ['pharmacy', 'beauty'],
  '屈臣氏': ['pharmacy', 'beauty'],
  'mannings': ['pharmacy', 'beauty'],
  '萬寧': ['pharmacy', 'beauty'],
  'sasa': ['beauty'],
  '莎莎': ['beauty'],
  'wellcome': ['groceries'],
  '惠康': ['groceries'],
  'parknshop': ['groceries'],
  '百佳': ['groceries'],
  'city super': ['groceries'],
  'aeon': ['groceries', 'department'],
  'donki': ['groceries', 'department'],
  'don don donki': ['groceries', 'department'],
  '7-eleven': ['convenience'],
  'circle k': ['convenience'],
  'ok便利店': ['convenience'],
  'starbucks': ['cafe'],
  '星巴克': ['cafe'],
  'pacific coffee': ['cafe'],
  '% arabica': ['cafe'],
  'mcdonalds': ['fast-food', 'dining'],
  "mcdonald's": ['fast-food', 'dining'],
  '麥當勞': ['fast-food', 'dining'],
  'kfc': ['fast-food', 'dining'],
  'cafe de coral': ['fast-food', 'dining'],
  '大家樂': ['fast-food', 'dining'],
  'fairwood': ['fast-food', 'dining'],
  '大快活': ['fast-food', 'dining'],
  'maxims': ['dining', 'dessert'],
  '美心': ['dining', 'dessert'],
  'yoshinoya': ['fast-food', 'dining'],
  '吉野家': ['fast-food', 'dining'],
  'foodpanda': ['delivery', 'dining'],
  'deliveroo': ['delivery', 'dining'],
  'keeta': ['delivery', 'dining'],
  'uber eats': ['delivery', 'dining'],
  'gong cha': ['bubble-tea'],
  '貢茶': ['bubble-tea'],
  'chagee': ['bubble-tea'],
  '霸王茶姬': ['bubble-tea'],
  'heytea': ['bubble-tea'],
  '喜茶': ['bubble-tea'],
  'mixue': ['bubble-tea', 'dessert'],
  '蜜雪冰城': ['bubble-tea', 'dessert'],
  'sogo': ['department'],
  '崇光': ['department'],
  'yata': ['department'],
  '一田': ['department'],
  'uniqlo': ['clothing'],
  'muji': ['clothing', 'home'],
  '無印良品': ['clothing', 'home'],
  'zara': ['clothing'],
  'ikea': ['home'],
  'hktvmall': ['online', 'groceries'],
  'taobao': ['online'],
  '淘寶': ['online'],
  'amazon': ['online'],
  'fortress': ['electronics'],
  '豐澤': ['electronics'],
  'broadway': ['electronics'],
  '百老滙': ['electronics'],
  'apple store': ['electronics'],
  'cathay pacific': ['travel'],
  '國泰': ['travel'],
  'hk express': ['travel'],
  'agoda': ['travel', 'online'],
  'klook': ['travel', 'entertainment'],
  'trip.com': ['travel', 'online'],
  'mtr': ['transport'],
  '港鐵': ['transport'],
  'kmb': ['transport'],
  '九巴': ['transport'],
  'citybus': ['transport'],
  '城巴': ['transport'],
  'octopus': ['transport'],
  '八達通': ['transport'],
  'shell': ['fuel'],
  'caltex': ['fuel'],
  'esso': ['fuel'],
  'golden harvest': ['entertainment'],
  'broadway circuit': ['entertainment'],
  'mcl': ['entertainment'],
  'pure fitness': ['fitness'],
  'physical': ['fitness'],
  'eslite': ['books'],
  '誠品': ['books']
};

/* ---------- merchant logos ----------

   Logos are fetched from Google's favicon service, which needs a domain rather
   than a name. Only merchants listed here get one; anything else falls back to
   the source icon, which is why a missing entry costs nothing.

   They are shown straight from the network as <img>, never cached: none of the
   logo services send CORS headers, so the page is allowed to *display* the
   image but not to read it, and therefore cannot store it. Logos are a nicety
   that appears online and is quietly absent offline — never the thing a tile
   depends on. Chinese aliases are not listed; the English name beside them
   carries the logo. */

const MERCHANT_DOMAIN = {
  // cafés and light meals
  'starbucks coffee': 'starbucks.com.hk', starbucks: 'starbucks.com.hk',
  'pacific coffee': 'pacificcoffee.com', '% arabica': 'arabica.coffee',
  'blue bottle coffee': 'bluebottlecoffee.com', 'pret a manger': 'pret.com',
  'lady m': 'ladym.com.hk', 'green common': 'greencommon.com', noc: 'nococoffee.com',
  "ten ren's tea": 'tenren.com.hk', 'chun shui tang': 'chunshuitang.com.tw',
  'tea wg salon & boutique': 'twgtea.com', 'habitū': 'habitu.com.hk', 'café habitu': 'habitu.com.hk',
  'basao tea': 'basaotea.com', 'cupping room coffee roasters': 'cupping-room.com',
  'urban coffee roaster': 'urbancoffee.hk',
  // transport
  kmb: 'kmb.hk', lwb: 'lwb.hk', citybus: 'citybus.com.hk', 'first bus': 'citybus.com.hk',
  mtr: 'mtr.com.hk', 'hk tramways': 'hktramways.com',
  caltex: 'caltex.com', esso: 'esso.com.hk', shell: 'shell.com.hk',
  petrochina: 'petrochina.com.hk', sinopec: 'sinopec.com', 'tesla supercharger': 'tesla.com',
  // cross-border and travel
  'china travel service (hong kong)': 'ctshk.com', 'kwoon chung bus': 'kwoonchung.com',
  '12306 china railway': '12306.cn', 'eternal east tours': 'eebus.com', 'gobybus.hk': 'gobybus.hk',
  airsim: 'airsim.com.hk', 'cotai water jet': 'cotaiwaterjet.com', kkday: 'kkday.com',
  klook: 'klook.com', turbojet: 'turbojet.com.hk', avis: 'avis.com', hertz: 'hertz.com',
  'tocoo car rental': 'tocoo.jp', 'toyota rent a car': 'toyota.com',
  // everyday Hong Kong
  'hung fook tong': 'hungfooktong.com', 'hoi tin tong': 'hoitintong.com',
  wellcome: 'wellcome.com.hk', parknshop: 'parknshop.com', 'city super': 'citysuper.com.hk',
  watsons: 'watsons.com.hk', mannings: 'mannings.com.hk', sasa: 'sasa.com',
  '7-eleven': '7-eleven.com.hk', 'circle k': 'circlek.hk',
  mcdonalds: 'mcdonalds.com.hk', "mcdonald's": 'mcdonalds.com.hk', kfc: 'kfc.com.hk',
  'cafe de coral': 'cafedecoral.com', fairwood: 'fairwood.com.hk', maxims: 'maxims.com.hk',
  yoshinoya: 'yoshinoya.com.hk',
  foodpanda: 'foodpanda.hk', deliveroo: 'deliveroo.hk', keeta: 'keeta.com',
  'gong cha': 'gong-cha.com.hk', chagee: 'chagee.com', heytea: 'heytea.com', mixue: 'mxbc.com',
  hktvmall: 'hktvmall.com', taobao: 'taobao.com', amazon: 'amazon.com',
  fortress: 'fortress.com.hk', broadway: 'broadway.com.hk', 'apple store': 'apple.com',
  'cathay pacific': 'cathaypacific.com', 'hk express': 'hkexpress.com',
  agoda: 'agoda.com', 'trip.com': 'trip.com',
  sogo: 'sogo.com.hk', yata: 'yata.hk', aeon: 'aeonstores.com.hk',
  'don don donki': 'dondondonki.com', donki: 'dondondonki.com',
  uniqlo: 'uniqlo.com', muji: 'muji.com', zara: 'zara.com', ikea: 'ikea.com.hk',
  eslite: 'eslite.com', 'golden harvest': 'goldenharvest.com',
  'broadway circuit': 'cinema.com.hk', 'pure fitness': 'pure-fitness.com',
  'ocean park': 'oceanpark.com.hk'
};

/* An empty string means "no logo for this one", which callers treat as normal. */
export function logoFor(merchant) {
  const domain = MERCHANT_DOMAIN[String(merchant || '').toLowerCase().trim()];
  return domain ? `https://www.google.com/s2/favicons?domain=${domain}&sz=128` : '';
}

/* The first merchant on a perk that has a logo at all. */
export function perkLogo(perk) {
  for (const merchant of perk.merchants || []) {
    const url = logoFor(merchant);
    if (url) return url;
  }
  return '';
}

/* Seeded on first run so search has something to find before you have added
   anything. Both are real; edit or delete them like any other perk. */
export const SEED_PERKS = [
  {
    source: { type: 'card', name: 'HSBC EveryMile' },
    title: '1 Asia Mile per HK$2',
    kind: 'earn',
    merchants: [],
    categories: ['transport'],
    keywords: ['bus', 'minibus', 'mtr', 'octopus', 'taxi', 'ferry', 'commute'],
    value: '1 Asia Mile / HK$2',
    conditions: 'Pay with the EveryMile card. Local transport is a bonus category.',
    notes: 'Example perk — edit or delete it.'
  },
  {
    source: { type: 'platform', name: 'Alipay HK' },
    title: 'HK$50 Hung Fook Tong voucher for HK$30',
    kind: 'voucher',
    merchants: ['Hung Fook Tong', '鴻福堂'],
    categories: ['herbal-tea'],
    keywords: ['herbal tea', 'turtle jelly', 'soup', '涼茶'],
    value: 'HK$20 off — 40%',
    cost: 30,
    faceValue: 50,
    conditions: 'Buy the voucher in the Alipay HK app first, then pay with Alipay in store.',
    notes: 'Example perk — edit or delete it.'
  }
];
