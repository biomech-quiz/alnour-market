/* بيانات النور ماركت — نموذج تجريبي.
   الأسعار مأخوذة من أسعار التجزئة في مصر (كارفور مصر) بتاريخ 31 ديسمبر 2026. */

const STORE = {
  name: 'النور ماركت',
  latin: 'AL NOUR MARKET',
  city: 'العريش',
  phone: '201000000000',          /* رقم تجريبي — مش رقم حقيقي */
  phoneDisplay: '0100 0000 0000',
  deliveryFee: 15,
  freeOver: 300,
  currency: 'ج.م'
};

const CATEGORIES = [
  { id: 'fresh',   name: 'طازج',        note: 'خضار وبيض',        img: 'img/tomatoes.jpg' },
  { id: 'dairy',   name: 'ألبان وأجبان', note: 'لبن وجبنة',        img: 'img/milk.jpg' },
  { id: 'grocery', name: 'بقالة',       note: 'أرز وزيت وشاي',    img: 'img/rice-1.jpg' },
  { id: 'drinks',  name: 'مشروبات',     note: 'مياه وعصاير',      img: 'img/water.jpg' },
  { id: 'snacks',  name: 'سناكس',       note: 'رقائق وتمر',       img: 'img/chips.jpg' }
];

const PRODUCTS = [
  {
    id: 'milk', name: 'لبن كامل الدسم 1 لتر', cat: 'dairy', price: 53.5,
    unit: '1 لتر', img: 'img/milk.jpg', badge: 'الأكثر مبيعًا',
    desc: 'لبن كامل الدسم طويل الأجل، مناسب للشرب والطبخ والحلويات. علبة 1 لتر مقفولة بإحكام وبتتحفظ في التلاجة بعد الفتح.'
  },
  {
    id: 'cheese', name: 'جبنة بيضاء 500 جم', cat: 'dairy', price: 93.5,
    unit: '500 جم', img: 'img/cheese.jpg',
    desc: 'جبنة بيضاء طرية بطعم متوازن وملوحة خفيفة، تتقدم على الفطار مع الطماطم والخيار.'
  },
  {
    id: 'eggs', name: 'بيض أبيض 30 بيضة', cat: 'fresh', price: 154.99,
    unit: '30 بيضة', img: 'img/eggs.jpg', badge: 'الأكثر مبيعًا',
    desc: 'بيض أبيض طازج في علبة كرتونية محمية، بيتجدد عندنا كل يوم الصبح.'
  },
  {
    id: 'tomatoes', name: 'طماطم بلدي 1 كجم', cat: 'fresh', price: 11.25,
    unit: '1 كجم', img: 'img/tomatoes.jpg', badge: 'طازة النهاردة',
    desc: 'طماطم بلدي مقطوفة الصبح، حمراء ومتماسكة، مناسبة للسلطة والطبخ.'
  },
  {
    id: 'rice-1', name: 'أرز مصري 1 كجم', cat: 'grocery', price: 35.99,
    unit: '1 كجم', img: 'img/rice-1.jpg',
    desc: 'أرز مصري أبيض حبة قصيرة، بيتسوى سريع وبيطلع مفلفل من غير ما يلزق.'
  },
  {
    id: 'rice-5', name: 'أرز مصري 5 كجم', cat: 'grocery', price: 209.99,
    unit: '5 كجم', img: 'img/rice-5.jpg', badge: 'أوفر',
    desc: 'عبوة اقتصادية 5 كجم، أوفر للبيوت الكبيرة وللمطاعم الصغيرة.'
  },
  {
    id: 'oil-1', name: 'زيت دوار الشمس 1 لتر', cat: 'grocery', price: 123.5,
    unit: '1 لتر', img: 'img/oil-1.jpg',
    desc: 'زيت دوار الشمس نقي، مناسب للقلي والطبخ اليومي.'
  },
  {
    id: 'oil-5', name: 'زيت دوار الشمس 5 لتر', cat: 'grocery', price: 596.99,
    unit: '5 لتر', img: 'img/oil-5.jpg', badge: 'أوفر',
    desc: 'عبوة عائلية 5 لتر، أوفر للاستهلاك اليومي وللمطاعم.'
  },
  {
    id: 'tea', name: 'شاي أسود 250 جم', cat: 'grocery', price: 51.99,
    unit: '250 جم', img: 'img/tea.jpg',
    desc: 'شاي أسود ناعم بلون غامق وطعم قوي، مناسب للكوب المصري التقليدي.'
  },
  {
    id: 'tea-bags', name: 'شاي فتلة 100 فتلة', cat: 'grocery', price: 118.5,
    unit: '100 فتلة', img: 'img/tea-bags.jpg',
    desc: 'أكياس شاي سهلة الاستخدام، كل فتلة بتعمل كوب كامل من غير ما تحتاج مصفاة.'
  },
  {
    id: 'dates', name: 'تمر مجدول 500 جم', cat: 'snacks', price: 455.99,
    unit: '500 جم', img: 'img/dates.jpg',
    desc: 'تمر مجدول طري وحلو، في علبة خشب بيتحفظ فيها. مثالي مع القهوة أو كسناك صحي.'
  },
  {
    id: 'water', name: 'مياه معدنية 1.5 لتر', cat: 'drinks', price: 9.5,
    unit: '1.5 لتر', img: 'img/water.jpg',
    desc: 'مياه معدنية طبيعية، عبوة 1.5 لتر بتقفل بإحكام، مناسبة للبيت والشغل.'
  },
  {
    id: 'chips', name: 'رقائق بطاطس بالملح 70 جم', cat: 'snacks', price: 9.99,
    unit: '70 جم', img: 'img/chips.jpg',
    desc: 'رقائق بطاطس مقرمشة بالملح، الكيس المناسب مع الساندوتش أو قدام التليفزيون.'
  }
];

function productById(id) {
  return PRODUCTS.find(function (p) { return p.id === id; }) || null;
}

function categoryName(id) {
  var c = CATEGORIES.find(function (x) { return x.id === id; });
  return c ? c.name : '';
}

function productsByCategory(id) {
  if (!id || id === 'all') return PRODUCTS.slice();
  return PRODUCTS.filter(function (p) { return p.cat === id; });
}

function offers() {
  return PRODUCTS.filter(function (p) { return typeof p.was === 'number'; });
}

function money(n) {
  var v = Number(n);
  var d = (v % 1 === 0) ? 0 : 2;
  return v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
}

/* نسخة متاحة للوحة التحكم (تحميل أولي للمنتجات) */
if (typeof window !== 'undefined') { window.PRODUCTS_SEED = PRODUCTS; }
