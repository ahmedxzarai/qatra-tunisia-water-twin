# QATRA — Note de présentation pour institutions

### Un jumeau numérique de l'eau en Tunisie, au service de meilleures décisions

*Version française, puis version arabe ci-dessous.*

---

## Pourquoi QATRA existe

L'eau est une richesse. Chaque goutte bien comprise devient une meilleure
décision : la bonne culture au bon endroit, une fuite réparée à temps, une
école qui connaît sa consommation, une commune qui investit là où l'impact
est le plus grand.

QATRA transforme des données publiques et agrégées en outils simples et
interactifs, en **français, arabe et anglais**. L'objectif n'est pas
d'inquiéter, mais de donner à chacun — agriculteur, famille, école, commune,
hôtel, étudiant — les moyens de comprendre, de comparer et d'agir avec
confiance.

## Ce que QATRA offre, par public

| Public | Outils |
| --- | --- |
| **Agriculteurs** | Choix de culture selon la région et l'eau disponible (budget hebdomadaire, classement d'adéquation) ; conseil d'irrigation par culture, sol, région et méthode |
| **Familles** | Économies à la maison, détection de fuite (compteur ou gouttes), récupération d'eau de pluie et taille de citerne, estimation de facture à partir du tarif saisi par l'utilisateur |
| **Écoles** | Audit d'eau scolaire : consommation par élève, robinets qui fuient, objectif annuel et économies possibles — un outil que de vraies écoles peuvent utiliser avec leurs propres chiffres |
| **Communes** | Plan communal : gains d'une réduction des fuites et de l'efficacité, exprimés en m³ et en équivalent-habitants ; classement de priorité des régions selon le scénario choisi |
| **Hôtels et tourisme** | Consommation par nuitée et objectif par client, économies annuelles en m³ |
| **Étudiants et grand public** | Explorateur de scénarios pluie / demande / efficacité, avec des indices régionaux clairement étiquetés comme illustratifs |

## Données et licences

- **FAO AQUASTAT** (CC-BY-4.0) : contexte national — ressources renouvelables,
  prélèvements par secteur, moyennes de long terme.
- **Communiqué de la Banque mondiale** (2026-09-22) : cadrage public récent
  des priorités de l'eau en Tunisie.
- **Déclaration de la Direction générale des barrages** (23 déc. 2026, sur
  Mosaïque FM, rapportée par Espace Manager) : barrages à 42,3 %
  (989,63 millions de m³) ; Nord ≈50 %, Cap Bon 57 %, Centre 9,3 %.
  Chiffre daté, jamais présenté comme en direct.
- **Open-Meteo** (CC BY 4.0) : prévision pluie/température à 7 jours pour
  la « décision du jour » de la porte Agriculteur.
- **geoBoundaries / OpenStreetMap** (ODbL 1.0) : limites réelles des
  24 gouvernorats, simplifiées pour la carte.
- Coefficients de culture de style FAO-56, arrondis à des fins pédagogiques.
- Détail complet et attributions : [DATA_SOURCES.md](DATA_SOURCES.md) et
  [METHODOLOGY.md](METHODOLOGY.md).

## Honnêteté : ce que QATRA est — et n'est pas

- Un outil **éducatif et d'aide à la décision**, construit sur des données
  publiques agrégées. Les indices régionaux sont des indices relatifs
  **illustratifs**, pas des statistiques officielles par gouvernorat.
- Pas une prévision officielle, pas un système opérationnel, et pas un
  substitut aux bulletins et orientations des autorités tunisiennes de l'eau.
- Aucune donnée personnelle, aucun détail d'infrastructure sensible.
- Le tarif dans l'estimateur de facture est **saisi par l'utilisateur**
  depuis sa propre facture ; QATRA ne publie aucun tarif officiel.
- Toutes les formules sont publiques et testées (97 tests automatisés) :
  chacun peut vérifier, discuter et améliorer les hypothèses.

## Déploiement : simple et gratuit

QATRA est un site statique et un petit modèle Python, en ligne sur
Cloudflare Pages (https://qatra-tn.pages.dev/), sans serveur, sans base de
données, sans clé d'API et sans coût d'hébergement. Le code est sous
licence MIT : réutilisable, adaptable et traduisible librement.

## Usages possibles

Cette note présente l'outil ; elle ne formule aucune demande formelle.
Des usages possibles, si une institution le souhaite : un retour sur
l'utilité des outils pour ses publics (écoles, communes, agriculteurs),
un pilote avec quelques écoles utilisant l'audit d'eau scolaire, ou une
relecture des traductions française et arabe.

L'objectif reste simple : valoriser l'eau, éclairer les choix, et aider
chaque Tunisien à décider mieux, goutte après goutte.

---

© Ahmed Zarai — voir [LICENSE.txt](../LICENSE.txt)

<br>

---

# قطرة — مذكّرة تقديم

### توأم رقمي لمياه تونس، في خدمة قرارات أفضل

---

## لماذا وُجدت «قطرة»؟

الماء ثروة. وكلّ قطرة نفهمها جيّدًا تتحوّل إلى قرار أفضل: المحصول المناسب
في المكان المناسب، تسرّب يُصلَح في وقته، مدرسة تعرف استهلاكها، بلدية
تستثمر حيث يكون الأثر أكبر.

تحوّل «قطرة» البيانات العمومية المجمّعة إلى أدوات بسيطة وتفاعلية،
**بالفرنسية والعربية والإنجليزية**. الهدف ليس التخويف، بل تمكين الجميع —
الفلاح والعائلة والمدرسة والبلدية والنزل والطالب — من الفهم والمقارنة
والتصرّف بثقة.

## ما تقدّمه «قطرة» لكلّ جمهور

| الجمهور | الأدوات |
| --- | --- |
| **الفلاحون** | اختيار المحصول حسب الجهة والماء المتوفّر (ميزانية أسبوعية وترتيب للملاءمة)؛ نصائح ريّ حسب المحصول والتربة والجهة والطريقة |
| **العائلات** | الاقتصاد في المنزل، كشف التسرّب (بالعدّاد أو بعدّ القطرات)، تجميع مياه الأمطار وحجم الخزّان المناسب، تقدير الفاتورة انطلاقًا من التعريفة التي يُدخلها المستعمل بنفسه |
| **المدارس** | تدقيق مائي مدرسي: الاستهلاك لكلّ تلميذ، الحنفيات التي تقطر، هدف سنوي ووفورات ممكنة — أداة تستطيع مدارس حقيقية استعمالها بأرقامها الخاصة |
| **البلديات** | مخطّط بلدي: مكاسب تقليص التسرّبات وتحسين النجاعة، بالمتر المكعّب وبما يعادله من السكّان؛ ترتيب أولويات الجهات حسب السيناريو المختار |
| **النزل والسياحة** | الاستهلاك لكلّ ليلة وهدف لكلّ حريف، والوفورات السنوية بالمتر المكعّب |
| **الطلبة والعموم** | مستكشف سيناريوهات المطر والطلب والنجاعة، مع مؤشّرات جهوية موسومة بوضوح بأنّها توضيحية |

## البيانات والتراخيص

- **منظمة الأغذية والزراعة — AQUASTAT** (CC-BY-4.0): السياق الوطني —
  الموارد المتجدّدة، السحوبات حسب القطاع، والمعدّلات طويلة المدى.
- **بلاغ البنك الدولي** (2026-09-22): الإطار العمومي الحديث لأولويات
  المياه في تونس.
- **تصريح الإدارة العامة للسدود** (23 ديسمبر 2026، في موزاييك، نقلتو
  Espace Manager): السدود 42.3% (989.63 مليون م³)؛ الشمال ≈50%، الوطن
  القبلي 57%، الوسط 9.3%. رقم مؤرّخ، ما يتقدّمش أبداً كأنو مباشر.
- **Open-Meteo** (رخصة CC BY 4.0): توقّع مطر وحرارة 7 أيّام لـ«قرار
  اليوم» في باب الفلاح.
- **geoBoundaries / OpenStreetMap** (رخصة ODbL 1.0): حدود الولايات الـ24
  الحقيقية، مبسّطة للخريطة.
- معاملات محصول على نمط FAO-56، مقرّبة لأغراض تعليمية.
- التفاصيل الكاملة والإسنادات: [DATA_SOURCES.md](DATA_SOURCES.md) و
  [METHODOLOGY.md](METHODOLOGY.md).

## الصراحة: ما هي «قطرة» — وما ليست هي

- أداة **تعليمية ومساعدة على القرار**، مبنية على بيانات عمومية مجمّعة.
  المؤشّرات الجهوية مؤشّرات نسبية **توضيحية**، وليست إحصائيات رسمية حسب
  الولاية.
- ليست توقّعًا رسميًا ولا منظومة تشغيلية، ولا تعوّض نشرات وتوجيهات
  السلطات التونسية المكلّفة بالمياه.
- لا بيانات شخصية ولا تفاصيل حسّاسة عن البنية التحتية.
- التعريفة في مقدّر الفاتورة **يُدخلها المستعمل** من فاتورته الخاصة؛
  «قطرة» لا تنشر أيّ تعريفة رسمية.
- كلّ الصيغ منشورة ومختبَرة (97 اختبارًا آليًا): يمكن للجميع التحقّق منها
  ومناقشتها وتحسين فرضياتها.

## النشر: بسيط ومجاني

«قطرة» موقع ثابت ونموذج Python صغير، منشور على Cloudflare Pages
(https://qatra-tn.pages.dev/)، دون خادم ودون قاعدة بيانات ودون مفتاح API
ودون كلفة استضافة. الشيفرة برخصة MIT: قابلة لإعادة الاستعمال والتكييف
والترجمة بحرّية.

## استعمالات ممكنة

هذه المذكّرة تقدّم الأداة؛ ما هي حتى طلب رسمي. استعمالات ممكنة، كان
مؤسّسة تحبّ: رأي في فائدة الأدوات لجمهورها (المدارس والبلديات والفلاحون)،
تجربة أولى مع بعض المدارس تستعمل التدقيق المائي المدرسي، وإلا مراجعة
الترجمتين الفرنسية والعربية.

الهدف يبقى ساهل: تثمين الماء، وإنارة الاختيارات، ومساعدة كلّ تونسي على
قرار أفضل، قطرة بعد قطرة.

---

© Ahmed Zarai — انظر [LICENSE.txt](../LICENSE.txt)
