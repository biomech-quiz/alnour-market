# النور ماركت — حالة المشروع (مرجع للمحادثة الجاية)

موقع ديمو لمحل بقالة في العريش: واجهة عربية RTL + لوحة تحكم كاملة.
الموقع: https://biomech-quiz.github.io/alnour-market/
الريبو: https://github.com/biomech-quiz/alnour-market (public، Pages من main)

## Firebase
- المشروع: **al-nour-market** (Spark، billing مقفول) تحت ziad2025015@gmail.com.
- Firestore: قاعدة `(default)` في eur3. Auth: Email/Password، حساب مسؤول واحد.
- مسؤول اللوحة: `admin@alnour-market.demo` — uid **MwsDPqW5HjhGjPPvwtBn4GTrTB43** (نفس الرقم مكتوب في قواعد الأمان وفي js/admin.js كـ ADMIN_UID).
- الباسورد في الـ vault: "Al Nour Market admin (Firebase)".
- Web config في `js/fb.js` (apiKey / authDomain / appId).

## مجموعات Firestore وأشكال المستندات
- `products/{id}` — `{id, name, cat, price, unit, img, badge, desc, order, stock, lowStock, offer}`.
  `cat` ∈ fresh | dairy | grocery | drinks | snacks. `offer` = `{type:'percent'|'fixed', value}` أو null.
  `stock` رقم أو غير موجود (= مش متحدد). `lowStock` افتراضي 5.
- `orders/{autoId}` — `{no, createdAt (serverTimestamp), customer:{name,phone,area,address,notes}, slot:{id,label}, slotDay:'YYYY-MM-DD', payment:'cod', items:[{id,name,unit,qty,price,img}], subtotal, fee, discount, promoCode, total, status}`.
  الحالة: new → preparing → delivering → delivered، أو canceled. بعدها المسؤول بيضيف: `statusHistory:[{status,at,reason}]`, `cancelReason`, `stockApplied`, `stockAppliedAt`, `stockRestored`, `stockRestoredAt`.
- `settings/site` — `{deliveryFee, freeOver, slots:[{id,label,time,capacity}], areas:[{name,fee}]}`.
- `slots/{slotId}` — `{id,label,time,capacity}` — نسخة لكل ميعاد عشان القواعد تقرا السعة.
- `slotload/{slotId__YYYY-MM-DD}` — `{slot, day, n}` — عدّاد الحجز لكل ميعاد في اليوم.
- `promos/{CODE}` — `{code, type:'percent'|'fixed', value, minSubtotal, startsAt, endsAt, active}`.

## قواعد الأمان
في Firebase Console → Firestore → Rules (مفيش ملف قواعد في الريبو؛ آخر نسخة منشورة هي المرجع، وملخصها في آخر NOTES).
- المنتجات والإعدادات والمواعيد والأكواد: الكتابة للمسؤول فقط، القراءة عامة (والأكواد تُقرأ بالكود فقط get مش list).
- الطلبات: إنشاء لأي زائر بشرط الشكل والحساب (`total = subtotal + fee − discount`) وحالة `new` ومن غير حقول المخزون، ولو فيه كود خصم لازم يطابق مستند الكود (نشط، داخل المدة، فوق الحد، والخصم = معادلة الكود)، ولازم عدّاد الميعاد يزيد واحد في نفس العملية.
- قراءة/تعديل/حذف الطلبات وقوائم الأكواد: للمسؤول فقط.
- `slotload`: قراءة عامة، إنشاء بـ n=1، وتحديث بـ n = n+1 بشرط عدم تخطي سعة `slots/{slotId}`.

## الملفات ومين بيملك كل شاشة
- `index.html` + `js/pages.js` (الغلاف) + `js/shell.js` (الهيدر/السلة/الكروت/التوست) + `css/tendra.css` — الواجهة.
- `shop.html` (نفس pages.js) · `product.html` (صفحة المنتج) · `cart.html` · `checkout.html` + `js/checkout.js` + `css/checkout.css` · `order.html` + `js/order.js`.
- `js/catalog.js` — بيقرا المنتجات والإعدادات من Firestore REST وبيحدّث `PRODUCTS`/`STORE`، وبيحوّل سعر المنتج للسعر بعد الخصم (`price` + `listPrice`).
- `js/data.js` — بيانات محلية احتياطية (أسعار كارفور مصر، 31 ديسمبر 2026) + `STORE` (رقم الفرع، رسوم التوصيل).
- `js/orders.js` — نسخة محلية من الطلب في المتصفح (احتياطي لو الشبكة قعدت).
- `admin.html` + `js/admin.js` + `css/admin.css` — اللوحة: الطلبات (مباشر) · المنتجات والمخزون · المبيعات · الفلوس · العملاء · العروض · التوصيل.
- `js/fb.js` — تهيئة Firebase وتصدير الدوال. **مهم:** أي ملف بيستورده لازم يكتب `./fb.js?v=N` وترفع N لما fb.js يتغير، وإلا المتصفح بيفضل على النسخة القديمة.

## النشر
1. أنشئ classic PAT بصلاحية `repo` من github.com/settings/tokens/new?scopes=repo، واتأكد إن الـ checkbox متعلم.
2. اكتب التوكن في `/tmp/ghtok.txt` في صندوق الأدوات، وبعدين `tools workspace put --path /tmp/ghtok.txt`.
3. `cd /workspace/alnour && python3 /tmp/push_files.py <files...>` (Contents API، بيقرا الـ sha ويعمل commit لكل ملف).
4. GitHub Pages بيبني لكل commit، والبناءات بتتصفّ (serialized) — ادفع ملفات قليلة في المرة، واستنى البناء الأخير قبل ما تتحقق.
5. **ارفع رقم `?v=` في HTML** لأي CSS/JS اتغير (المتصفح بيكاش بالرابط)، وبعدها اتأكد من الملف على الموقع الحقيقي مش من الريبو.
6. امسح التوكن من settings/tokens بعد الدفع.

## الفجوات الباقية
1. **أسعار سطور الطلب مش متحقق منها في القواعد** — قواعد Firestore مش بتلف على ليستة أصناف، فالحماية الحالية: الحساب صحيح + الكود سليم. التحقق الكامل لكل سطر محتاج Cloud Function (المشروع Spark من غير billing).
2. مساحة كلام المسؤول في اللوحة مش متأكد إنها متظبطة على 390 (اتأكدت على 1280 بس).

## حاجات اتعملت واتأكدت (1 يناير 2027)
- طلب حقيقي ظهر في اللوحة من غير تحديث (onSnapshot + توست + بادج + نغمة).
- تأكيد الطلب خصم المخزون في transaction (milk 18→16 …)، والإلغاء بيرجّعه (dates 2→3) وبيسجل السبب.
- كود NOUR10 اتحقق منه على السيرفر وطبّق خصم 37 ج.م على 377.98.
- سعة الميعاد: لما السعة بقت 1، أول طلب اتسجل والعدّاد بقى 1، والتاني اترفض برسالة واضحة من غير ما يتسجل أي طلب أو يتغير العدّاد.

## الموبايل (390 و 360) — اتصلح واتأكد
- جداول المبيعات والفلوس كانت بتزحّط الصفحة كلها (scrollWidth 417 عند 390). الحل: `.tbl-wrap` بيسكرول جوه الكارت، والصفحة ثابتة.
- تاب التوصيل كان الأوسع (587 عند 390). الفورم بقى عمود واحد، وصف الميعاد بقى grid على سطرين (اسم الميعاد + السعة + حذف / وبعدهم وقت البداية والنهاية).
- ستيكر المخزون في المنتجات كان محشور في عمود الأزرار. بقى ليه صف grid خاص `.pr-stock`: − / الرقم / + على سطر، وتعديل وحذف تحته.
- شريط التابات نفسه بيسكرول أفقي جوه نفسه (`#admin-tabs` overflow-x:auto، المحتوى 587 والعرض الظاهر 330 عند 360) — الصفحة نفسها ما بتسكرولش.
- القياس بعد الإصلاح: كل التابات السبعة `scrollWidth == عرض الشاشة` عند 390×844 وعند 360×780.
- اللي اتشاف بالعين عند 360: الطلبات والمنتجات بس. الباقي اتقاس بس.
