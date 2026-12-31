"use strict";
/* QATRA platform v2 — practical tools for farmers, households,
   municipalities, schools and hotels. Why it exists: water is valuable,
   and good numbers help people make better decisions with it.
   Own i18n (EN/FR/AR), data-p18n attributes, mirrors the Python formulas.
   Loads after app.js; listens to the same language buttons and #en/#fr/#ar. */
(function () {

  /* ---------- Pure calculations (exact formula mirrors) ---------- */
  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

  /* Farmer+ crop choice: need = 35*kc*climate/0.90, climate = 1.30 - supply/200 */
  function cropRows(region, crops, budgetMm, areaHa) {
    var climate = 1.30 - region.supplyIndex / 200;
    return crops.map(function (crop) {
      var need = 35 * crop.kc * climate / 0.90;
      var suitability = clamp(
        100 - 3 * Math.max(0, need - budgetMm) - 5 * crop.kc +
        (region.supplyIndex - 50) * 0.1, 0, 100);
      return {
        crop: crop, need: need, m3Week: need * areaHa * 10,
        suitability: suitability,
        verdict: need <= budgetMm ? "fits" : need <= 1.25 * budgetMm ? "tight" : "over"
      };
    }).sort(function (a, b) {
      return b.suitability - a.suitability || a.need - b.need;
    });
  }

  /* Rainwater: m3/year = area*rain/1000*coeff; tank = min(m3, daily*30/1000), min 0.5 */
  function rainHarvest(areaM2, rainfallMm, coeff, dailyNeedL) {
    var m3Year = areaM2 * rainfallMm / 1000 * coeff;
    return {
      m3Year: m3Year,
      daysSupply: dailyNeedL > 0 ? m3Year * 1000 / dailyNeedL : 0,
      tankM3: Math.max(0.5, Math.min(m3Year, dailyNeedL * 30 / 1000))
    };
  }

  /* Household leak: meter L/day = (end-start)*1000*24/hours; drip = drips*0.36 */
  function leakCheck(startM3, endM3, hours, dripsPerMin) {
    var invalid = endM3 < startM3;
    var meterLDay = (!invalid && hours > 0) ? (endM3 - startM3) * 1000 * 24 / hours : 0;
    var dripLDay = dripsPerMin * 0.36;
    var totalLDay = meterLDay > 0 ? meterLDay : dripLDay;
    return {
      invalid: invalid, meterLDay: meterLDay, dripLDay: dripLDay,
      totalLDay: totalLDay,
      monthlyM3: totalLDay * 30 / 1000, yearlyM3: totalLDay * 365 / 1000,
      severity: totalLDay < 1 ? "none" : totalLDay < 10 ? "small" :
        totalLDay < 50 ? "serious" : "major"
    };
  }

  /* Bill estimator: tariff is user-entered from their own bill, never official. */
  function billEstimate(monthlyM3, tariffTnd, savingPct, people) {
    var savedM3 = monthlyM3 * savingPct / 100;
    return {
      savedM3: savedM3,
      moneyMonth: savedM3 * tariffTnd, moneyYear: savedM3 * tariffTnd * 12,
      litresPersonDay: people > 0 ? monthlyM3 * 1000 / 30 / people : 0,
      litresPersonDayAfter: people > 0 ? (monthlyM3 - savedM3) * 1000 / 30 / people : 0
    };
  }

  /* Municipality baseline risk — same weights as the scenario model. */
  function baselineRisk(r) {
    return 0.30 * (100 - r.supplyIndex) + 0.20 * r.demandIndex +
      0.20 * r.groundwaterStress + 0.15 * (100 - r.reserveIndex) +
      0.10 * r.populationPressure + 0.05 * r.agricultureShare;
  }
  function riskBand(risk) {
    return risk >= 75 ? "veryHigh" : risk >= 55 ? "high" :
      risk >= 35 ? "moderate" : "low";
  }

  /* Intervention planner. */
  function intervention(population, supplyM3, leakPct, leakReductionPct, efficiencyPct) {
    var leakSaved = supplyM3 * (leakPct / 100) * (leakReductionPct / 100);
    var delivered = supplyM3 * (1 - leakPct / 100);
    var effSaved = delivered * (efficiencyPct / 100);
    var total = leakSaved + effSaved;
    var peopleEq = total * 1000 / (100 * 365);
    return {
      leakSaved: leakSaved, delivered: delivered, effSaved: effSaved,
      total: total, pctOfSupply: supplyM3 > 0 ? total / supplyM3 * 100 : 0,
      peopleEquivalent: peopleEq,
      popSharePct: population > 0 ? peopleEq / population * 100 : 0
    };
  }

  /* School audit: now = (students*litres + taps*30)*days/1000 (30 L/day per tap). */
  function schoolAudit(students, days, litresNow, litresTarget, leakingTaps) {
    var now = (students * litresNow + leakingTaps * 30) * days / 1000;
    var target = students * litresTarget * days / 1000;
    var saved = now - target;
    return {
      nowM3: now, targetM3: target, savedM3: saved,
      savingPct: now > 0 ? saved / now * 100 : 0,
      tapsM3: leakingTaps * 30 * days / 1000
    };
  }

  /* Hotel: guest-nights = rooms*365*occupancy*guests per room. */
  function hotelUse(rooms, occupancyPct, guestsPerRoom, litresNow, litresTarget) {
    var guestNights = rooms * 365 * (occupancyPct / 100) * guestsPerRoom;
    var nowM3 = guestNights * litresNow / 1000;
    var targetM3 = guestNights * litresTarget / 1000;
    var savedM3 = nowM3 - targetM3;
    return {
      guestNights: guestNights, nowM3: nowM3, targetM3: targetM3,
      savedM3: savedM3, savingPct: nowM3 > 0 ? savedM3 / nowM3 * 100 : 0
    };
  }

  var CALC = {
    clamp: clamp, cropRows: cropRows, rainHarvest: rainHarvest,
    leakCheck: leakCheck, billEstimate: billEstimate,
    baselineRisk: baselineRisk, riskBand: riskBand,
    intervention: intervention, schoolAudit: schoolAudit, hotelUse: hotelUse
  };

  /* ---------- i18n ---------- */
  var I18N = {
    en: {
      navLabel: "Jump to a section", navHome: "Home", navTwin: "The Twin", navMethod: "Method",
      menuEyebrow: "The menu", menuTitle: "Choose your door",
      menuSub: "One platform, seven doors. Take only what you need.",
      menuTwinSub: "Map, scenario and water use — move the rain, watch Tunisia answer.",
      menuFarmerSub: "Crop choice, rainwater and irrigation for your land.",
      menuHouseholdSub: "Find the leak, shrink the bill, save every day.",
      menuMuniSub: "Where first, and what a fix is worth.",
      menuSchoolSub: "A school that knows its water.",
      menuHotelSub: "Litres per guest-night, honestly.",
      menuMethodSub: "Sources, formula and honest scope.",
      guideLabel: "Simply", tryExample: "Try an example",
      guideTwin: "This is Tunisia's water in one picture. Move the rain lever and watch which regions feel it first.",
      guideFarmer: "You have land? Tell us your region and its size, and we tell you what to plant with the water you have, and how much to water each week.",
      guideHousehold: "Think there is a leak at home? We help you find it, and count what it costs you every month.",
      guideMuni: "You run a town or a network? See where to fix first, and how much water a repair brings back to people.",
      guideSchool: "Your school, counted honestly: how much water each student uses, and what a simple target saves in a year.",
      guideHotel: "How many litres does one guest-night really use? Know the number, then lower it without touching comfort.",
      guideMethod: "Where the numbers come from, the formula behind them, and what QATRA does not claim.",
      navFarmer: "Farmer+", navHousehold: "Household+",
      navMuni: "Municipality", navSchool: "School", navHotel: "Hotel",
      farmerEyebrow: "Farmer+", farmerTitle: "Choose the crop your water can carry",
      farmerSub: "Water spent well is income protected. Compare six crops against the water you really have, then let the rain you already receive do more work.",
      cropTitle: "Crop choice", cropSub: "Ranked by suitability for your region and your weekly water budget.",
      fRegion: "Region", fAvailability: "Water availability", fArea: "Area (hectares)",
      availLow: "Low", availMedium: "Medium", availHigh: "High",
      recommended: "Recommended first choice: {crop} — {need} mm/week, suitability {score}/100.",
      mmWeek: "mm/week", m3Week: "m³/week", suitability: "suitability",
      verdictFits: "Fits your budget", verdictTight: "Tight — plan carefully", verdictOver: "Needs more than budget",
      cropNote: "Need = 35 × Kc × climate ÷ 0.90 (drip), climate = 1.30 − supply index ÷ 200. Regional indices are illustrative scenario inputs.",
      rainTitle: "Rainwater harvesting", rainSub: "A roof is already a small reservoir. Size what it can give you, and the tank that makes it useful.",
      rainArea: "Catchment area (m²)", rainfall: "Rainfall (mm / year)", surface: "Surface", dailyNeed: "Daily need (litres)",
      surfRoof: "Roof", surfPaved: "Paved yard", surfLand: "Open land",
      rainM3Year: "Harvested (m³ / year)", rainDays: "Days of supply / year", tankSize: "Suggested tank (m³)",
      rainNote: "Rainfall starts from your selected region's typical value — edit it with your own gauge. Tank holds about 30 days of need, at least 0.5 m³.",
      hhEyebrow: "Household+", hhTitle: "Find the leak, then shrink the bill",
      hhSub: "Every litre you keep is a litre you do not pay for twice. A two-reading meter check and an honest bill estimate turn good intentions into a plan.",
      leakTitle: "Leak check", leakSub: "Read the meter, wait a few hours without using water, read it again. Or simply count a tap's drips.",
      meterStart: "Meter at start (m³)", meterEnd: "Meter at end (m³)", hoursBetween: "Hours between readings", dripsPerMin: "Drips per minute (a tap)",
      meterRate: "Meter (L / day)", dripRate: "Drip estimate (L / day)", leakTotal: "Leak total (L / day)",
      leakMonth: "Per month (m³)", leakYear: "Per year (m³)",
      leakError: "The end reading is lower than the start — check the two numbers and try again.",
      sevNone: "No leak showing", sevSmall: "Small leak", sevSerious: "Worth fixing soon", sevMajor: "Fix this week — big return",
      sevNoneAdvice: "Good news: nothing measurable is escaping. Recheck after any plumbing work, and enjoy water that all goes to good use.",
      sevSmallAdvice: "A small fix — a washer, a toilet valve — usually returns this water to you. Cheap part, satisfying result.",
      sevSeriousAdvice: "This is real water and real money each month. A plumber's visit will likely pay for itself quickly.",
      sevMajorAdvice: "Fixing this is one of the best investments in the home: it returns water and money every single day afterwards.",
      billTitle: "Bill estimator", billSub: "See what a saving target is worth in cubic metres, dinars, and litres per person.",
      billM3: "Monthly use (m³)", tariff: "Your tariff from your bill (TND / m³) — not official",
      peopleHome: "People in the home", savingPct: "Saving target",
      savedM3: "Saved (m³ / month)", moneyMonth: "Money saved / month (TND)", moneyYear: "Money saved / year (TND)",
      litresPersonDay: "Litres / person / day", afterSaving: "After saving (L / person / day)",
      billCheckTitle: "Saving plan",
      bc1: "Fix leaks the week they start — the leak check above tells you what they cost.",
      bc2: "Shorter showers and a low-flow shower head: comfort stays, litres drop.",
      bc3: "Full laundry and dishwasher loads; eco programme when you have one.",
      bc4: "A filled basin for washing up and vegetables instead of a running tap.",
      bc5: "Garden in the evening or by drip, with mulch to hold the moisture in.",
      muniEyebrow: "Municipality", muniTitle: "Where first, and what a fix is worth",
      muniSub: "Good decisions start from a shared picture. Rank the regions by baseline risk, then price an intervention in water returned to people.",
      rankingTitle: "Priority ranking — baseline risk",
      rankingSub: "Higher score = invest here first, where each dinar returns the most water. Same transparent weights as the scenario above.",
      rankCol: "#", regionCol: "Region", riskCol: "Risk / 100", bandCol: "Band",
      bandLow: "Low", bandModerate: "Moderate", bandHigh: "High", bandVeryHigh: "Very high",
      rankingNote: "Risk = 0.30·scarcity + 0.20·demand + 0.20·groundwater + 0.15·reserve deficit + 0.10·population + 0.05·agriculture. Regional indices are illustrative, for comparing priorities — not official statistics.",
      plannerTitle: "Intervention planner", plannerSub: "Repairing leaks and using delivered water better: two gains that add up.",
      mPopulation: "Population served", mSupply: "Supply (m³ / year)", mLeakPct: "Network leak (%)",
      mLeakReduction: "Leak reduction (%)", mEfficiency: "Efficiency gain on delivered water (%)",
      leakSaved: "Saved from leaks (m³ / year)", delivered: "Delivered after leaks (m³ / year)",
      effSaved: "Saved by efficiency (m³ / year)", totalSaved: "Total saved (m³ / year)",
      pctSupply: "Share of supply saved", peopleEq: "People-equivalent (100 L / day)", popShare: "Of population served",
      summaryTitle: "Summary to share", printBtn: "Print / export summary", copyBtn: "Copy text summary",
      copied: "Copied — paste it into a report, email or message.", copyFailed: "Copy did not work here — select the summary text and copy it manually.",
      sumTitle: "QATRA — Municipality summary",
      sumTop: "First priorities (baseline risk): {list}.",
      sumInputs: "Population served {pop}; supply {supply} m³/year; network leak {leak}%, reduced by {reduction}%; efficiency gain {eff}% on delivered water.",
      sumResults: "Water returned: {total} m³/year ({pct}% of supply) — {leakSaved} m³ from leak repair + {effSaved} m³ from efficiency. That serves about {people} people at 100 L/day.",
      sumNote: "Regional indices are illustrative scenario inputs; the value is in comparing options openly.",
      schoolEyebrow: "School", schoolTitle: "A school that knows its water",
      schoolSub: "Students who measure their school's water learn maths, science and citizenship in one gesture — and the school keeps the savings.",
      auditTitle: "School water audit", auditSub: "Count students, days and leaking taps; set a target per student; watch the year change.",
      students: "Students", schoolDays: "School days / year",
      litresStudentNow: "Litres / student / day now", litresStudentTarget: "Target litres / student / day",
      leakingTaps: "Leaking taps (count)",
      schoolM3Now: "Use now (m³ / year)", schoolM3Target: "Use at target (m³ / year)",
      schoolSaved: "Saved (m³ / year)", savingPctLabel: "Saving", tapShare: "Leaking taps (m³ / year)",
      auditNote: "Each leaking tap is counted at 30 L/day. Fixing taps is usually the fastest, cheapest first win — students can verify it with the meter.",
      schoolCheckTitle: "Saving plan for the school",
      sc1: "Repair every leaking tap and toilet valve, then re-read the meter together.",
      sc2: "Tap aerators and push-button taps in washrooms: same handwashing, fewer litres.",
      sc3: "A student water team reads the meter weekly and posts the chart by the entrance.",
      sc4: "Water the garden early or by drip; mulch the beds the students plant.",
      sc5: "Rain barrel from a roof downpipe for the garden and courtyard cleaning.",
      sc6: "Celebrate the saving publicly — what gets measured and praised gets repeated.",
      schoolAdvice: "Start with the taps, prove the saving on the meter, then let the students lead the next step.",
      hotelEyebrow: "Hotel / business", hotelTitle: "Litres per guest-night, honestly",
      hotelSub: "Guests remember comfort, not litres. Knowing your litres per guest-night lets you protect both the experience and the margin.",
      hotelFormTitle: "Your property", rooms: "Rooms", occupancy: "Occupancy (%)",
      guestsPerRoom: "Guests per occupied room", litresNow: "Litres / guest / night now",
      litresTarget: "Target litres / guest / night",
      guestNights: "Guest-nights / year", m3Now: "Use now (m³ / year)", m3Target: "Use at target (m³ / year)",
      m3Saved: "Saved (m³ / year)",
      hotelNote: "Guest-nights = rooms × 365 × occupancy × guests per room. Track litres per guest-night monthly; it is the fairest efficiency number in hospitality.",
      hotelCheckTitle: "Saving plan",
      hc1: "Low-flow shower heads and tap aerators — comfort first, tested in a few rooms.",
      hc2: "Dual-flush or well-adjusted cisterns; fix running toilets the same day.",
      hc3: "Towel and linen reuse programme, explained warmly to guests.",
      hc4: "Pool cover at night and backwash only when needed.",
      hc5: "Drip irrigation and mulch in gardens; water before sunrise.",
      hc6: "Sub-meter laundry and kitchen, and review litres per guest-night each month."
    },
    fr: {
      navLabel: "Aller à une section", navHome: "Accueil", navTwin: "Le jumeau", navMethod: "Méthode",
      menuEyebrow: "Le menu", menuTitle: "Choisissez votre porte",
      menuSub: "Une plateforme, sept portes. Prenez seulement ce qu'il vous faut.",
      menuTwinSub: "Carte, scénario et usages — déplacez la pluie, la Tunisie répond.",
      menuFarmerSub: "Choix de culture, eau de pluie et irrigation pour votre terre.",
      menuHouseholdSub: "Trouvez la fuite, réduisez la facture, économisez chaque jour.",
      menuMuniSub: "Là où commencer, et ce que vaut une réparation.",
      menuSchoolSub: "Une école qui connaît son eau.",
      menuHotelSub: "Litres par nuitée, honnêtement.",
      menuMethodSub: "Sources, formule et portée honnête.",
      guideLabel: "En simple", tryExample: "Essayer un exemple",
      guideTwin: "Voici l'eau de la Tunisie en une image. Déplacez le levier de la pluie et regardez quelles régions le ressentent en premier.",
      guideFarmer: "Vous avez une terre ? Dites-nous votre région et sa taille, et nous vous disons quoi planter avec l'eau que vous avez, et combien arroser chaque semaine.",
      guideHousehold: "Vous pensez qu'il y a une fuite à la maison ? Nous vous aidons à la trouver, et à compter ce qu'elle vous coûte chaque mois.",
      guideMuni: "Vous gérez une ville ou un réseau ? Voyez où réparer en premier, et combien d'eau une réparation rend aux habitants.",
      guideSchool: "Votre école, comptée honnêtement : combien d'eau utilise chaque élève, et ce qu'un objectif simple économise en un an.",
      guideHotel: "Combien de litres utilise vraiment une nuitée ? Connaissez le chiffre, puis baissez-le sans toucher au confort.",
      guideMethod: "D'où viennent les chiffres, la formule derrière, et ce que QATRA ne prétend pas.",
      navFarmer: "Agriculteur+", navHousehold: "Foyer+",
      navMuni: "Municipalité", navSchool: "École", navHotel: "Hôtel",
      farmerEyebrow: "Agriculteur+", farmerTitle: "Choisissez la culture que votre eau peut porter",
      farmerSub: "Une eau bien dépensée, c'est un revenu protégé. Comparez six cultures à l'eau que vous avez vraiment, puis laissez la pluie déjà reçue travailler davantage.",
      cropTitle: "Choix de culture", cropSub: "Classées par adéquation à votre région et à votre budget d'eau hebdomadaire.",
      fRegion: "Région", fAvailability: "Eau disponible", fArea: "Surface (hectares)",
      availLow: "Faible", availMedium: "Moyenne", availHigh: "Élevée",
      recommended: "Premier choix recommandé : {crop} — {need} mm/semaine, adéquation {score}/100.",
      mmWeek: "mm/semaine", m3Week: "m³/semaine", suitability: "adéquation",
      verdictFits: "Dans votre budget", verdictTight: "Juste — à planifier", verdictOver: "Demande plus que le budget",
      cropNote: "Besoin = 35 × Kc × climat ÷ 0,90 (goutte-à-goutte), climat = 1,30 − indice d'offre ÷ 200. Les indices régionaux sont des entrées de scénario illustratives.",
      rainTitle: "Récupération d'eau de pluie", rainSub: "Un toit est déjà un petit réservoir. Dimensionnez ce qu'il peut vous donner, et la citerne qui le rend utile.",
      rainArea: "Surface de captage (m²)", rainfall: "Pluie (mm / an)", surface: "Surface", dailyNeed: "Besoin quotidien (litres)",
      surfRoof: "Toit", surfPaved: "Cour pavée", surfLand: "Terrain ouvert",
      rainM3Year: "Récolté (m³ / an)", rainDays: "Jours d'approvisionnement / an", tankSize: "Citerne suggérée (m³)",
      rainNote: "La pluie part de la valeur typique de votre région choisie — ajustez-la avec votre propre pluviomètre. La citerne couvre environ 30 jours de besoin, au moins 0,5 m³.",
      hhEyebrow: "Foyer+", hhTitle: "Trouvez la fuite, puis réduisez la facture",
      hhSub: "Chaque litre gardé est un litre que vous ne payez pas deux fois. Un contrôle au compteur en deux lectures et une estimation honnête transforment les bonnes intentions en plan.",
      leakTitle: "Contrôle de fuite", leakSub: "Lisez le compteur, attendez quelques heures sans utiliser d'eau, relisez-le. Ou comptez simplement les gouttes d'un robinet.",
      meterStart: "Compteur au départ (m³)", meterEnd: "Compteur à l'arrivée (m³)", hoursBetween: "Heures entre les lectures", dripsPerMin: "Gouttes par minute (un robinet)",
      meterRate: "Compteur (L / jour)", dripRate: "Estimation gouttes (L / jour)", leakTotal: "Fuite totale (L / jour)",
      leakMonth: "Par mois (m³)", leakYear: "Par an (m³)",
      leakError: "La lecture finale est inférieure à celle du départ — vérifiez les deux nombres et réessayez.",
      sevNone: "Aucune fuite visible", sevSmall: "Petite fuite", sevSerious: "À réparer bientôt", sevMajor: "À réparer cette semaine — gros retour",
      sevNoneAdvice: "Bonne nouvelle : rien de mesurable ne s'échappe. Revérifiez après tout travail de plomberie, et profitez d'une eau entièrement bien utilisée.",
      sevSmallAdvice: "Une petite réparation — un joint, un mécanisme de chasse — vous rend en général cette eau. Pièce bon marché, résultat satisfaisant.",
      sevSeriousAdvice: "C'est de l'eau réelle et de l'argent réel chaque mois. La visite d'un plombier se remboursera sans doute vite.",
      sevMajorAdvice: "Réparer cela est l'un des meilleurs investissements de la maison : cela rend de l'eau et de l'argent chaque jour ensuite.",
      billTitle: "Estimateur de facture", billSub: "Voyez ce que vaut un objectif d'économie en mètres cubes, en dinars et en litres par personne.",
      billM3: "Consommation mensuelle (m³)", tariff: "Votre tarif, lu sur votre facture (TND / m³) — non officiel",
      peopleHome: "Personnes au foyer", savingPct: "Objectif d'économie",
      savedM3: "Économisé (m³ / mois)", moneyMonth: "Argent économisé / mois (TND)", moneyYear: "Argent économisé / an (TND)",
      litresPersonDay: "Litres / personne / jour", afterSaving: "Après économie (L / personne / jour)",
      billCheckTitle: "Plan d'économie",
      bc1: "Réparez les fuites la semaine où elles commencent — le contrôle ci-dessus dit ce qu'elles coûtent.",
      bc2: "Douches plus courtes et pommeau économe : le confort reste, les litres baissent.",
      bc3: "Lessives et lave-vaisselle pleins ; programme éco quand vous en avez un.",
      bc4: "Une bassine remplie pour la vaisselle et les légumes plutôt qu'un robinet ouvert.",
      bc5: "Jardin le soir ou au goutte-à-goutte, avec paillage pour garder l'humidité.",
      muniEyebrow: "Municipalité", muniTitle: "Où commencer, et ce que vaut une réparation",
      muniSub: "Les bonnes décisions partent d'une image partagée. Classez les régions par risque de base, puis chiffrez une intervention en eau rendue aux habitants.",
      rankingTitle: "Classement des priorités — risque de base",
      rankingSub: "Score plus élevé = investir ici d'abord, là où chaque dinar rend le plus d'eau. Mêmes poids transparents que le scénario ci-dessus.",
      rankCol: "#", regionCol: "Région", riskCol: "Risque / 100", bandCol: "Niveau",
      bandLow: "Faible", bandModerate: "Modéré", bandHigh: "Élevé", bandVeryHigh: "Très élevé",
      rankingNote: "Risque = 0,30·rareté + 0,20·demande + 0,20·nappe + 0,15·déficit de réserve + 0,10·population + 0,05·agriculture. Les indices régionaux sont illustratifs, pour comparer les priorités — pas des statistiques officielles.",
      plannerTitle: "Planificateur d'intervention", plannerSub: "Réparer les fuites et mieux utiliser l'eau livrée : deux gains qui s'additionnent.",
      mPopulation: "Population desservie", mSupply: "Approvisionnement (m³ / an)", mLeakPct: "Fuites du réseau (%)",
      mLeakReduction: "Réduction des fuites (%)", mEfficiency: "Gain d'efficience sur l'eau livrée (%)",
      leakSaved: "Économisé sur les fuites (m³ / an)", delivered: "Livré après fuites (m³ / an)",
      effSaved: "Économisé par l'efficience (m³ / an)", totalSaved: "Total économisé (m³ / an)",
      pctSupply: "Part de l'approvisionnement économisée", peopleEq: "Équivalent-personnes (100 L / jour)", popShare: "De la population desservie",
      summaryTitle: "Résumé à partager", printBtn: "Imprimer / exporter le résumé", copyBtn: "Copier le résumé texte",
      copied: "Copié — collez-le dans un rapport, un e-mail ou un message.", copyFailed: "La copie n'a pas fonctionné ici — sélectionnez le texte du résumé et copiez-le manuellement.",
      sumTitle: "QATRA — Résumé municipalité",
      sumTop: "Premières priorités (risque de base) : {list}.",
      sumInputs: "Population desservie {pop} ; approvisionnement {supply} m³/an ; fuites du réseau {leak} %, réduites de {reduction} % ; gain d'efficience {eff} % sur l'eau livrée.",
      sumResults: "Eau rendue : {total} m³/an ({pct} % de l'approvisionnement) — {leakSaved} m³ par la réparation des fuites + {effSaved} m³ par l'efficience. Cela dessert environ {people} personnes à 100 L/jour.",
      sumNote: "Les indices régionaux sont des entrées de scénario illustratives ; la valeur est de comparer les options ouvertement.",
      schoolEyebrow: "École", schoolTitle: "Une école qui connaît son eau",
      schoolSub: "Des élèves qui mesurent l'eau de leur école apprennent les maths, les sciences et la citoyenneté en un geste — et l'école garde les économies.",
      auditTitle: "Audit d'eau de l'école", auditSub: "Comptez élèves, jours et robinets qui fuient ; fixez un objectif par élève ; regardez l'année changer.",
      students: "Élèves", schoolDays: "Jours d'école / an",
      litresStudentNow: "Litres / élève / jour aujourd'hui", litresStudentTarget: "Objectif litres / élève / jour",
      leakingTaps: "Robinets qui fuient (nombre)",
      schoolM3Now: "Usage actuel (m³ / an)", schoolM3Target: "Usage à l'objectif (m³ / an)",
      schoolSaved: "Économisé (m³ / an)", savingPctLabel: "Économie", tapShare: "Robinets qui fuient (m³ / an)",
      auditNote: "Chaque robinet qui fuit est compté à 30 L/jour. Réparer les robinets est en général la première victoire, la plus rapide et la moins chère — les élèves peuvent la vérifier au compteur.",
      schoolCheckTitle: "Plan d'économie pour l'école",
      sc1: "Réparez chaque robinet et mécanisme de chasse qui fuit, puis relisez le compteur ensemble.",
      sc2: "Aérateurs et robinets poussoirs aux sanitaires : même lavage des mains, moins de litres.",
      sc3: "Une équipe d'élèves lit le compteur chaque semaine et affiche le graphique à l'entrée.",
      sc4: "Arrosez le jardin tôt ou au goutte-à-goutte ; paillez les planches plantées par les élèves.",
      sc5: "Un récupérateur d'eau de pluie sur une descente de toit pour le jardin et la cour.",
      sc6: "Célébrez l'économie publiquement — ce qui est mesuré et salué se répète.",
      schoolAdvice: "Commencez par les robinets, prouvez l'économie au compteur, puis laissez les élèves mener l'étape suivante.",
      hotelEyebrow: "Hôtel / entreprise", hotelTitle: "Litres par nuitée, honnêtement",
      hotelSub: "Les clients retiennent le confort, pas les litres. Connaître vos litres par nuitée protège à la fois l'expérience et la marge.",
      hotelFormTitle: "Votre établissement", rooms: "Chambres", occupancy: "Occupation (%)",
      guestsPerRoom: "Clients par chambre occupée", litresNow: "Litres / client / nuit aujourd'hui",
      litresTarget: "Objectif litres / client / nuit",
      guestNights: "Nuitées / an", m3Now: "Usage actuel (m³ / an)", m3Target: "Usage à l'objectif (m³ / an)",
      m3Saved: "Économisé (m³ / an)",
      hotelNote: "Nuitées = chambres × 365 × occupation × clients par chambre. Suivez les litres par nuitée chaque mois ; c'est le chiffre d'efficience le plus juste en hôtellerie.",
      hotelCheckTitle: "Plan d'économie",
      hc1: "Pommeaux de douche économes et aérateurs — confort d'abord, testés dans quelques chambres.",
      hc2: "Chasses double commande ou bien réglées ; toilettes qui coulent réparées le jour même.",
      hc3: "Programme de réutilisation des serviettes et du linge, expliqué chaleureusement aux clients.",
      hc4: "Couverture de piscine la nuit et contre-lavage seulement quand il le faut.",
      hc5: "Goutte-à-goutte et paillage dans les jardins ; arrosage avant le lever du soleil.",
      hc6: "Sous-compteurs pour la buanderie et la cuisine, et revue mensuelle des litres par nuitée."
    },
    ar: {
      navLabel: "امشي لقسم", navHome: "الواجهة", navTwin: "التوأم", navMethod: "المنهجية",
      menuEyebrow: "المنيو", menuTitle: "اختار بابك",
      menuSub: "منصّة وحدة، سبعة بيبان. خوذ كان اللي تحتاجو.",
      menuTwinSub: "الخريطة والسيناريو والاستعمالات — حرّك المطر وشوف تونس تجاوب.",
      menuFarmerSub: "اختيار المحصول وماء المطر والريّ لأرضك.",
      menuHouseholdSub: "القى التسرّب، نقص الفاتورة، ووفّر كل نهار.",
      menuMuniSub: "منين نبداو، وشنية قيمة الإصلاح.",
      menuSchoolSub: "مدرسة تعرف ماها.",
      menuHotelSub: "لترات لكل ليلة ضيف، بصدق.",
      menuMethodSub: "المصادر والمعادلة والنطاق بصدق.",
      guideLabel: "ببساطة", tryExample: "جرّب مثال",
      guideTwin: "هذي ماء تونس في تصويرة وحدة. حرّك رافعة المطر وشوف أناهي الجهات تحسّ بيها قبل.",
      guideFarmer: "عندك أرض؟ قولنا جهتك ومساحتها، ونقولولك شنية تزرع بالماء اللي عندك، وقداش تسقي كل جمعة.",
      guideHousehold: "شاكك فمّا تسرّب في الدار؟ نعاونوك تلقاه، ونحسبولك قداش يكلّفك كل شهر.",
      guideMuni: "تسيّر في مدينة وإلا شبكة؟ شوف منين تصلّح قبل، وقداش ماء يرجع للعباد بعد الإصلاح.",
      guideSchool: "مدرستك، محسوبة بصدق: قداش ماء يستعمل كل تلميذ، وشنية يوفّر هدف ساهل في عام.",
      guideHotel: "قداش لتر تستعمل ليلة ضيف وحدة بالحق؟ اعرف الرقم، وبعد نقصو من غير ما تمسّ الراحة.",
      guideMethod: "منين جاو الأرقام، المعادلة اللي وراهم، وشنية قطرة ما تدّعيش.",
      navFarmer: "الفلاح+", navHousehold: "الدار+",
      navMuni: "البلدية", navSchool: "المدرسة", navHotel: "النزل",
      farmerEyebrow: "الفلاح+", farmerTitle: "اختار المحصول اللي ماك يقدر عليه",
      farmerSub: "الماء اللي يتصرف بحكمة يحمي المدخول. قارن ستّة محاصيل بالماء اللي عندك بالحقّ، وخلّي المطر اللي يوصلك يخدم أكثر.",
      cropTitle: "اختيار المحصول", cropSub: "مرتّبة حسب الملاءمة لجهتك ولميزانيّة الماء متاعك في الأسبوع.",
      fRegion: "الجهة", fAvailability: "الماء المتوفّر", fArea: "المساحة (هكتار)",
      availLow: "قليل", availMedium: "متوسّط", availHigh: "برشا",
      recommended: "الاختيار الأوّل المقترح: {crop} — {need} مم/أسبوع، الملاءمة {score}/100.",
      mmWeek: "مم/أسبوع", m3Week: "م³/أسبوع", suitability: "الملاءمة",
      verdictFits: "يدخل في ميزانيّتك", verdictTight: "على القدّ — خطّط مليح", verdictOver: "يحتاج أكثر من الميزانيّة",
      cropNote: "الحاجة = 35 × Kc × المناخ ÷ 0.90 (تنقيط)، المناخ = 1.30 − مؤشر العرض ÷ 200. مؤشرات الجهات مدخلات سيناريو توضيحية.",
      rainTitle: "تجميع ماء المطر", rainSub: "السطح متاعك خزّان صغير من توّة. احسب شنوّة يعطيك، والخزّان اللي يخلّيه نافع.",
      rainArea: "مساحة التجميع (م²)", rainfall: "المطر (مم / سنة)", surface: "السطح", dailyNeed: "الحاجة اليومية (لتر)",
      surfRoof: "سطح دار", surfPaved: "حوش مبلّط", surfLand: "أرض مفتوحة",
      rainM3Year: "المجموع (م³ / سنة)", rainDays: "أيّام تكفي في السنة", tankSize: "الخزّان المقترح (م³)",
      rainNote: "المطر يبدأ من القيمة المعتادة لجهتك المختارة — بدّلها بقياسك انت. الخزّان يكفي تقريباً 30 يوم، على الأقلّ 0.5 م³.",
      hhEyebrow: "الدار+", hhTitle: "لقى التسرّب، وبعد نقص الفاتورة",
      hhSub: "كل لتر تحافظ عليه هو لتر ما تخلّصوش مرّتين. قراءة العدّاد مرّتين وحساب صادق للفاتورة يحوّلوا النيّة الطيّبة لخطّة.",
      leakTitle: "فحص التسرّب", leakSub: "اقرا العدّاد، استنّى ساعات من غير ما تستعمل الماء، واقراه مرّة أخرى. وإلا عدّ قطرات حنفيّة برك.",
      meterStart: "العدّاد في البداية (م³)", meterEnd: "العدّاد في النهاية (م³)", hoursBetween: "الساعات بين القراءتين", dripsPerMin: "قطرات في الدقيقة (حنفيّة)",
      meterRate: "العدّاد (لتر / يوم)", dripRate: "تقدير القطرات (لتر / يوم)", leakTotal: "مجموع التسرّب (لتر / يوم)",
      leakMonth: "في الشهر (م³)", leakYear: "في السنة (م³)",
      leakError: "قراءة النهاية أصغر من قراءة البداية — ثبّت الرقمين وعاود.",
      sevNone: "ما فمّاش تسرّب يبان", sevSmall: "تسرّب صغير", sevSerious: "يستاهل يتصلّح قريب", sevMajor: "صلّحو الأسبوع هذا — الربح كبير",
      sevNoneAdvice: "خبر باهي: ما فمّا شيء يتقاس يهرب. عاود ثبّت بعد أيّ خدمة سباكة، واستمتع بماء يمشي الكلّ في بلاصتو.",
      sevSmallAdvice: "تصليح صغير — جوان، آليّة سيفون — يرجّعلك الماء هذا في العادة. قطعة رخيصة ونتيجة تفرّح.",
      sevSeriousAdvice: "هذا ماء حقيقي وفلوس حقيقية كلّ شهر. زيارة سبّاك تخلّص روحها بسرعة في الغالب.",
      sevMajorAdvice: "تصليح هذا من أحسن الاستثمارات في الدار: يرجّع ماء وفلوس كلّ نهار بعدها.",
      billTitle: "حاسبة الفاتورة", billSub: "شوف هدف التوفير شنوّة يسوى بالمتر المكعّب وبالدينار وباللتر للشخص.",
      billM3: "الاستهلاك الشهري (م³)", tariff: "التعريفة متاعك من فاتورتك (دينار / م³) — موش رسمية",
      peopleHome: "عدد الأشخاص في الدار", savingPct: "هدف التوفير",
      savedM3: "المُوفَّر (م³ / شهر)", moneyMonth: "فلوس مُوفَّرة / شهر (دينار)", moneyYear: "فلوس مُوفَّرة / سنة (دينار)",
      litresPersonDay: "لتر / شخص / يوم", afterSaving: "بعد التوفير (لتر / شخص / يوم)",
      billCheckTitle: "خطّة التوفير",
      bc1: "صلّح التسرّبات في أسبوع بدايتها — الفحص الفوق يقولك قدّاش تكلّف.",
      bc2: "دوشات أقصر ورأس دوش مقتصد: الراحة تبقى، واللترات تنقص.",
      bc3: "غسلات كاملة للملابس والصحون؛ برنامج اقتصادي كي يكون عندك.",
      bc4: "طشت معبّي لغسل الصحون والخضرة بدل حنفيّة تجري.",
      bc5: "الحديقة في العشيّة وإلا بالتنقيط، مع تغطية تحفظ الرطوبة.",
      muniEyebrow: "البلدية", muniTitle: "منين نبداو، وشنوّة يسوى التصليح",
      muniSub: "القرارات الباهية تبدأ بصورة مشتركة. رتّب الجهات حسب خطر الأساس، وبعد احسب تدخّل بالماء اللي يرجع للناس.",
      rankingTitle: "ترتيب الأولويّات — خطر الأساس",
      rankingSub: "نتيجة أعلى = استثمر هنا أوّلاً، وين كلّ دينار يرجّع أكثر ماء. نفس الأوزان الشفافة متاع السيناريو الفوق.",
      rankCol: "#", regionCol: "الجهة", riskCol: "الخطر / 100", bandCol: "المستوى",
      bandLow: "منخفض", bandModerate: "متوسّط", bandHigh: "مرتفع", bandVeryHigh: "مرتفع برشا",
      rankingNote: "الخطر = 0.30·الندرة + 0.20·الطلب + 0.20·المياه الجوفية + 0.15·نقص المخزون + 0.10·السكان + 0.05·الفلاحة. مؤشرات الجهات توضيحية، لمقارنة الأولويّات — موش إحصائيات رسمية.",
      plannerTitle: "مخطّط التدخّل", plannerSub: "تصليح التسرّبات واستعمال الماء الموصّل خير: ربحين يتجمعوا.",
      mPopulation: "السكان المخدومين", mSupply: "الإمداد (م³ / سنة)", mLeakPct: "تسرّب الشبكة (%)",
      mLeakReduction: "تقليص التسرّب (%)", mEfficiency: "تحسين النجاعة على الماء الموصّل (%)",
      leakSaved: "المُوفَّر من التسرّبات (م³ / سنة)", delivered: "الموصّل بعد التسرّبات (م³ / سنة)",
      effSaved: "المُوفَّر بالنجاعة (م³ / سنة)", totalSaved: "المجموع المُوفَّر (م³ / سنة)",
      pctSupply: "حصّة الإمداد المُوفَّرة", peopleEq: "ما يعادل أشخاص (100 لتر / يوم)", popShare: "من السكان المخدومين",
      summaryTitle: "ملخّص للمشاركة", printBtn: "اطبع / صدّر الملخّص", copyBtn: "انسخ الملخّص نصّاً",
      copied: "تنسخ — الصقو في تقرير وإلا إيميل وإلا رسالة.", copyFailed: "النسخ ما خدمش هنا — حدّد نصّ الملخّص وانسخو بيدك.",
      sumTitle: "قطرة — ملخّص البلدية",
      sumTop: "الأولويّات الأولى (خطر الأساس): {list}.",
      sumInputs: "السكان المخدومين {pop}؛ الإمداد {supply} م³/سنة؛ تسرّب الشبكة {leak}%، يتقلّص بـ{reduction}%؛ تحسين نجاعة {eff}% على الماء الموصّل.",
      sumResults: "الماء الراجع: {total} م³/سنة ({pct}% من الإمداد) — {leakSaved} م³ من تصليح التسرّبات + {effSaved} م³ من النجاعة. هذا يخدم تقريباً {people} شخص بـ100 لتر/يوم.",
      sumNote: "مؤشرات الجهات مدخلات سيناريو توضيحية؛ القيمة في مقارنة الخيارات على المكشوف.",
      schoolEyebrow: "المدرسة", schoolTitle: "مدرسة تعرف ماها",
      schoolSub: "تلامذة يقيسوا ماء مدرستهم يتعلّموا حساب وعلوم ومواطنة في حركة وحدة — والمدرسة تربح التوفير.",
      auditTitle: "تدقيق ماء المدرسة", auditSub: "عدّ التلامذة والأيّام والحنفيّات اللي تسرّب؛ حطّ هدف لكلّ تلميذ؛ وشوف السنة تتبدّل.",
      students: "التلامذة", schoolDays: "أيّام المدرسة / سنة",
      litresStudentNow: "لتر / تلميذ / يوم توّة", litresStudentTarget: "الهدف لتر / تلميذ / يوم",
      leakingTaps: "حنفيّات تسرّب (العدد)",
      schoolM3Now: "الاستهلاك توّة (م³ / سنة)", schoolM3Target: "الاستهلاك في الهدف (م³ / سنة)",
      schoolSaved: "المُوفَّر (م³ / سنة)", savingPctLabel: "التوفير", tapShare: "الحنفيّات المسرّبة (م³ / سنة)",
      auditNote: "كلّ حنفيّة تسرّب تتحسب 30 لتر/يوم. تصليح الحنفيّات هو في العادة أوّل ربح، الأسرع والأرخص — والتلامذة ينجّموا يثبّتوه بالعدّاد.",
      schoolCheckTitle: "خطّة توفير للمدرسة",
      sc1: "صلّح كلّ حنفيّة وسيفون يسرّب، وبعد اقراو العدّاد مع بعضكم.",
      sc2: "مهوّيات وحنفيّات بالضغط في المغاسل: نفس غسل اليدين، لترات أقلّ.",
      sc3: "فريق تلامذة يقرا العدّاد كلّ أسبوع ويعلّق الرسم عند المدخل.",
      sc4: "اسقي الحديقة بكري وإلا بالتنقيط؛ غطّي الأحواض اللي زرعوها التلامذة.",
      sc5: "برميل مطر من ميزاب السطح للحديقة وتنظيف الحوش.",
      sc6: "احتفل بالتوفير قدّام الناس — اللي يتقاس ويتشكّر يتعاود.",
      schoolAdvice: "ابدا بالحنفيّات، اثبت التوفير بالعدّاد، وبعد خلّي التلامذة يقودوا الخطوة الجاية.",
      hotelEyebrow: "النزل / الأعمال", hotelTitle: "لترات لكلّ ليلة نزيل، بصدق",
      hotelSub: "النزلاء يتفكّروا الراحة، موش اللترات. معرفة لتراتك لكلّ ليلة نزيل تحمي التجربة والهامش مع بعضهم.",
      hotelFormTitle: "المؤسّسة متاعك", rooms: "الغرف", occupancy: "الإشغال (%)",
      guestsPerRoom: "نزلاء في الغرفة المشغولة", litresNow: "لتر / نزيل / ليلة توّة",
      litresTarget: "الهدف لتر / نزيل / ليلة",
      guestNights: "ليالي النزلاء / سنة", m3Now: "الاستهلاك توّة (م³ / سنة)", m3Target: "الاستهلاك في الهدف (م³ / سنة)",
      m3Saved: "المُوفَّر (م³ / سنة)",
      hotelNote: "ليالي النزلاء = الغرف × 365 × الإشغال × النزلاء في الغرفة. تابع لترات لكلّ ليلة نزيل كلّ شهر؛ هو أعدل رقم نجاعة في النزل.",
      hotelCheckTitle: "خطّة التوفير",
      hc1: "رؤوس دوش مقتصدة ومهوّيات حنفيّات — الراحة أوّلاً، مجرّبة في غرف قليلة.",
      hc2: "سيفونات مزدوجة وإلا مضبوطة مليح؛ مراحيض تجري تتصلّح في نفس النهار.",
      hc3: "برنامج إعادة استعمال المناشف والبياضات، مشروح للنزلاء بلطف.",
      hc4: "غطاء المسبح في الليل وغسل عكسي كان وقت الحاجة.",
      hc5: "تنقيط وتغطية في الحدائق؛ سقي قبل شروق الشمس.",
      hc6: "عدّادات فرعية للمغسلة والمطبخ، ومراجعة لترات لكلّ ليلة نزيل كلّ شهر."
    }
  };

  if (typeof document === "undefined") {
    if (typeof module !== "undefined" && module.exports) {
      module.exports = { calc: CALC, i18n: I18N };
    }
    return;
  }

  /* ---------- DOM layer ---------- */
  var D = window.QATRA_DATA;
  if (!D) return;
  var lang = "en";
  var firstRun = true;
  var copyState = "";
  var summaryText = "";

  var $ = function (id) { return document.getElementById(id); };
  function t(key) { return (I18N[lang] && I18N[lang][key]) || I18N.en[key] || key; }
  function tpl(key, vars) {
    return t(key).replace(/\{(\w+)\}/g, function (_, k) {
      return vars[k] !== undefined ? vars[k] : "{" + k + "}";
    });
  }
  function localName(x) { return lang === "ar" ? x.ar : lang === "fr" ? x.fr : x.en; }
  function fmt(n, dec) {
    if (!isFinite(n)) return "—";
    return n.toLocaleString(
      lang === "ar" ? "ar-TN-u-nu-latn" : lang === "fr" ? "fr-FR" : "en-GB",
      { minimumFractionDigits: dec || 0, maximumFractionDigits: dec || 0 });
  }
  function num(id) {
    var v = parseFloat($(id).value);
    return isFinite(v) ? Math.max(0, v) : 0;
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function fillSelect(el, items) {
    var current = el.value;
    el.innerHTML = items.map(function (item) {
      return '<option value="' + esc(item.value) + '">' + esc(item.label) + "</option>";
    }).join("");
    if (current && items.some(function (i) { return String(i.value) === current; })) {
      el.value = current;
    }
  }
  function fillSelects() {
    fillSelect($("pf-region"), D.regions.map(function (r) {
      return { value: r.id, label: localName(r) + " · ≈" + r.rainfallMm + " mm" };
    }));
    fillSelect($("pf-availability"), [
      { value: "18", label: t("availLow") + " — 18 " + t("mmWeek") },
      { value: "28", label: t("availMedium") + " — 28 " + t("mmWeek") },
      { value: "40", label: t("availHigh") + " — 40 " + t("mmWeek") }
    ]);
    fillSelect($("pf-surface"), [
      { value: "roof", label: t("surfRoof") + " · 0.85" },
      { value: "paved", label: t("surfPaved") + " · 0.70" },
      { value: "land", label: t("surfLand") + " · 0.35" }
    ]);
  }

  /* ---------- Farmer+ ---------- */
  function currentRegion() {
    return D.regions.filter(function (r) { return r.id === $("pf-region").value; })[0] || D.regions[0];
  }
  function renderFarmer() {
    var region = currentRegion();
    var budget = parseFloat($("pf-availability").value) || 28;
    var rows = cropRows(region, D.crops, budget, num("pf-area"));
    var top = rows[0];
    $("pf-recommended").textContent = tpl("recommended", {
      crop: localName(top.crop), need: fmt(top.need, 1), score: fmt(Math.round(top.suitability))
    });
    $("pf-crop-results").innerHTML = rows.map(function (row, i) {
      var verdictKey = row.verdict === "fits" ? "verdictFits" :
        row.verdict === "tight" ? "verdictTight" : "verdictOver";
      return '<div class="crop-row' + (i === 0 ? " crop-top" : "") + '">' +
        '<div class="crop-head"><strong>' + (i + 1) + ". " + esc(localName(row.crop)) + "</strong>" +
        '<span class="badge verdict-' + row.verdict + '">' + esc(t(verdictKey)) + "</span></div>" +
        '<p class="crop-stats">' + fmt(row.need, 1) + " " + esc(t("mmWeek")) + " · " +
        fmt(row.m3Week, 0) + " " + esc(t("m3Week")) + " · " +
        esc(t("suitability")) + " " + fmt(Math.round(row.suitability)) + "/100</p>" +
        '<div class="meter"><i class="suit-' + row.verdict + '" style="width:' +
        row.suitability.toFixed(1) + '%"></i></div></div>';
    }).join("");
  }
  function renderRain() {
    var coeff = { roof: 0.85, paved: 0.70, land: 0.35 }[$("pf-surface").value] || 0.85;
    var r = rainHarvest(num("pf-rain-area"), num("pf-rainfall"), coeff, num("pf-daily-need"));
    $("pf-rain-m3").textContent = fmt(r.m3Year, 1);
    $("pf-rain-days").textContent = fmt(Math.round(r.daysSupply));
    $("pf-tank").textContent = fmt(r.tankM3, 1);
  }

  /* ---------- Household+ ---------- */
  function renderLeak() {
    var r = leakCheck(num("ph-meter-start"), num("ph-meter-end"),
      num("ph-hours"), num("ph-drips"));
    var err = $("ph-leak-error");
    err.hidden = !r.invalid;
    err.textContent = r.invalid ? t("leakError") : "";
    $("ph-meter-rate").textContent = r.invalid ? "—" : fmt(r.meterLDay, 1);
    $("ph-drip-rate").textContent = fmt(r.dripLDay, 1);
    $("ph-leak-total").textContent = r.invalid ? "—" : fmt(r.totalLDay, 1);
    $("ph-leak-month").textContent = r.invalid ? "—" : fmt(r.monthlyM3, 2);
    $("ph-leak-year").textContent = r.invalid ? "—" : fmt(r.yearlyM3, 1);
    var badge = $("ph-severity");
    if (r.invalid) {
      badge.textContent = "—"; badge.className = "badge";
      $("ph-severity-advice").textContent = "";
    } else {
      var cap = r.severity.charAt(0).toUpperCase() + r.severity.slice(1);
      badge.textContent = t("sev" + cap);
      badge.className = "badge sev-" + r.severity;
      $("ph-severity-advice").textContent = t("sev" + cap + "Advice");
    }
  }
  function renderBill() {
    var pct = num("ph-saving");
    $("ph-saving-out").textContent = fmt(pct) + "%";
    var r = billEstimate(num("ph-bill-m3"), num("ph-tariff"), pct, num("ph-people"));
    $("ph-saved-m3").textContent = fmt(r.savedM3, 2);
    $("ph-money-month").textContent = fmt(r.moneyMonth, 2);
    $("ph-money-year").textContent = fmt(r.moneyYear, 2);
    $("ph-lppd").textContent = num("ph-people") > 0 ? fmt(Math.round(r.litresPersonDay)) : "—";
    $("ph-lppd-after").textContent = num("ph-people") > 0 ? fmt(Math.round(r.litresPersonDayAfter)) : "—";
  }

  /* ---------- Municipality ---------- */
  function bandColor(band) {
    return band === "veryHigh" ? "#B33A12" : band === "high" ? "#E86A17" :
      band === "moderate" ? "#F2A65A" : "#2E8C83";
  }
  function rankedRegions() {
    return D.regions.map(function (r) {
      var risk = baselineRisk(r);
      return { region: r, risk: risk, band: riskBand(risk) };
    }).sort(function (a, b) { return b.risk - a.risk; });
  }
  function renderRanking() {
    $("pm-ranking").innerHTML = rankedRegions().map(function (row, i) {
      var bandKey = "band" + row.band.charAt(0).toUpperCase() + row.band.slice(1);
      return '<div class="rank-row"><span class="rank-num">' + (i + 1) + "</span>" +
        '<div class="rank-main"><strong>' + esc(localName(row.region)) + "</strong>" +
        '<div class="meter"><i style="width:' + row.risk.toFixed(1) +
        "%;background:" + bandColor(row.band) + '"></i></div></div>' +
        '<span class="rank-risk">' + fmt(row.risk, 1) + "</span>" +
        '<span class="badge band-' + row.band + '">' + esc(t(bandKey)) + "</span></div>";
    }).join("");
  }
  function renderPlanner() {
    var pop = num("pm-population"), supply = num("pm-supply");
    var leak = clamp(num("pm-leak"), 0, 100);
    var reduction = clamp(num("pm-leak-reduction"), 0, 100);
    var eff = clamp(num("pm-efficiency"), 0, 100);
    var r = intervention(pop, supply, leak, reduction, eff);
    $("pm-leak-saved").textContent = fmt(Math.round(r.leakSaved));
    $("pm-delivered").textContent = fmt(Math.round(r.delivered));
    $("pm-eff-saved").textContent = fmt(Math.round(r.effSaved));
    $("pm-total").textContent = fmt(Math.round(r.total));
    $("pm-total-pct").textContent = fmt(r.pctOfSupply, 1) + "%";
    $("pm-people-eq").textContent = fmt(Math.round(r.peopleEquivalent));
    $("pm-pop-share").textContent = pop > 0 ? fmt(r.popSharePct, 1) + "%" : "—";

    var top3 = rankedRegions().slice(0, 3).map(function (row) {
      return localName(row.region) + " (" + fmt(row.risk, 1) + "/100)";
    }).join(", ");
    var lines = [
      t("sumTitle"),
      tpl("sumTop", { list: top3 }),
      tpl("sumInputs", {
        pop: fmt(pop), supply: fmt(supply), leak: fmt(leak),
        reduction: fmt(reduction), eff: fmt(eff)
      }),
      tpl("sumResults", {
        total: fmt(Math.round(r.total)), pct: fmt(r.pctOfSupply, 1),
        leakSaved: fmt(Math.round(r.leakSaved)), effSaved: fmt(Math.round(r.effSaved)),
        people: fmt(Math.round(r.peopleEquivalent))
      }),
      t("sumNote")
    ];
    summaryText = lines.join("\n");
    $("pm-summary").innerHTML = lines.map(function (line, i) {
      return i === 0 ? "<p><strong>" + esc(line) + "</strong></p>" : "<p>" + esc(line) + "</p>";
    }).join("");
    $("pm-copy-feedback").textContent =
      copyState === "ok" ? t("copied") : copyState === "fail" ? t("copyFailed") : "";
  }

  /* ---------- School / Hotel ---------- */
  function renderSchool() {
    var r = schoolAudit(num("ps-students"), num("ps-days"),
      num("ps-litres-now"), num("ps-litres-target"), num("ps-taps"));
    $("ps-m3-now").textContent = fmt(Math.round(r.nowM3));
    $("ps-m3-target").textContent = fmt(Math.round(r.targetM3));
    $("ps-saved").textContent = fmt(Math.round(r.savedM3));
    $("ps-saving-pct").textContent = fmt(r.savingPct, 1) + "%";
    $("ps-tap-m3").textContent = fmt(r.tapsM3, 1);
  }
  function renderHotel() {
    var r = hotelUse(num("pt-rooms"), clamp(num("pt-occupancy"), 0, 100),
      num("pt-guests"), num("pt-now-litres"), num("pt-target-litres"));
    $("pt-guest-nights").textContent = fmt(Math.round(r.guestNights));
    $("pt-m3-now").textContent = fmt(Math.round(r.nowM3));
    $("pt-m3-target").textContent = fmt(Math.round(r.targetM3));
    $("pt-m3-saved").textContent = fmt(Math.round(r.savedM3));
    $("pt-saving-pct").textContent = fmt(r.savingPct, 1) + "%";
  }

  function renderResults() {
    renderFarmer(); renderRain(); renderLeak(); renderBill();
    renderRanking(); renderPlanner(); renderSchool(); renderHotel();
  }

  /* Language switch: strings + dynamic selects re-render, input values kept. */
  function applyLanguage(next) {
    lang = ["en", "fr", "ar"].indexOf(next) >= 0 ? next : "en";
    document.querySelectorAll("[data-p18n]").forEach(function (el) {
      el.textContent = t(el.getAttribute("data-p18n"));
    });
    document.querySelectorAll("[data-p18n-aria]").forEach(function (el) {
      el.setAttribute("aria-label", t(el.getAttribute("data-p18n-aria")));
    });
  
  /* "Try an example": fill a door with sensible numbers so a first-time
     visitor sees a real result before touching anything. */
  var EXAMPLES = {
    twin: { "in-rain": -20, "in-demand": 10, "in-agri": 75, "in-eff": 10 },
    farmer: { "pf-area": 3, "pf-rain-area": 120, "pf-rainfall": 300,
      "pf-daily-need": 250, "irr-area": 3 },
    household: { "ph-meter-start": 100, "ph-meter-end": 100.05,
      "ph-hours": 8, "ph-drips": 10, "ph-bill-m3": 18, "ph-tariff": 1,
      "ph-people": 4, "ph-saving": 25, "home-people": 4 },
    municipality: { "pm-population": 80000, "pm-supply": 6000000,
      "pm-leak": 35, "pm-leak-reduction": 40, "pm-efficiency": 15 },
    school: { "ps-students": 800, "ps-days": 190, "ps-litres-now": 30,
      "ps-litres-target": 18, "ps-taps": 5 },
    hotel: { "pt-rooms": 120, "pt-occupancy": 70, "pt-guests": 1.9,
      "pt-now-litres": 340, "pt-target-litres": 240 }
  };
  var EXAMPLE_TARGET = {
    twin: "scenario", farmer: "farmer-plus", household: "household-plus",
    municipality: "municipality", school: "school", hotel: "hotel"
  };
  document.querySelectorAll("[data-example]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var door = btn.getAttribute("data-example");
      var values = EXAMPLES[door] || {};
      Object.keys(values).forEach(function (id) {
        var el = $(id);
        if (!el) return;
        el.value = values[id];
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.dispatchEvent(new Event("change", { bubbles: true }));
      });
      var target = $(EXAMPLE_TARGET[door]);
      if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });
  document.querySelectorAll("[data-lang]").forEach(function (btn) {
      btn.setAttribute("aria-pressed", String(btn.getAttribute("data-lang") === lang));
    });
    fillSelects();
    if (firstRun) {
      firstRun = false;
      $("pf-region").value = "centre_west";
      $("pf-availability").value = "28";
      $("pf-surface").value = "roof";
      $("pf-rainfall").value = currentRegion().rainfallMm;
    }
    renderResults();
  }

  /* ---------- Wire up ---------- */
  ["lang-en", "lang-fr", "lang-ar"].forEach(function (id) {
    var btn = $(id);
    if (btn) btn.addEventListener("click", function () {
      applyLanguage(id.replace("lang-", ""));
    });
  });
  /* ---------- Views: front presentation, then one door at a time ----------
     Home shows the hero + menu. Each door shows only its own sections,
     with the sticky submenu to switch. Hash: #farmer, #fr/farmer, #ar/farmer.
     Legacy section hashes (#map, #farmer-plus, ...) still open their door. */
  var VIEWS = {
    home: [], twin: ["guide-twin", "map", "scenario", "charts"],
    farmer: ["guide-farmer", "farmer-plus"],
    household: ["guide-household", "household-plus"],
    municipality: ["guide-municipality", "municipality"],
    school: ["guide-school", "school"],
    hotel: ["guide-hotel", "hotel"],
    method: ["guide-method", "who", "method"]
  };
  var LEGACY = {
    top: "home", map: "twin", scenario: "twin", charts: "twin",
    advisors: "farmer", "farmer-plus": "farmer", "household-plus": "household",
    who: "method"
  };
  var currentView = "home";
  var navChips = Array.prototype.slice.call(
    document.querySelectorAll(".submenu .tool-chip"));

  function parseHash() {
    var parts = (location.hash || "").replace("#", "").split("/").filter(Boolean);
    var out = { lang: null, view: null };
    parts.forEach(function (part) {
      if (["en", "fr", "ar"].indexOf(part) >= 0) out.lang = part;
      else if (VIEWS[part]) out.view = part;
      else if (LEGACY[part]) out.view = LEGACY[part];
    });
    return out;
  }
  function writeHash() {
    var h = lang === "en" ? currentView : lang + "/" + currentView;
    if (history.replaceState) history.replaceState(null, "", "#" + h);
  }
  function showView(view, scroll) {
    if (!VIEWS[view]) view = "home";
    currentView = view;
    document.body.setAttribute("data-view", view);
    document.body.classList.toggle("view-mode", view !== "home");
    var hero = document.querySelector(".hero");
    if (hero) hero.hidden = view !== "home";
    var menu = $("home-menu");
    if (menu) menu.hidden = view !== "home";
    Object.keys(VIEWS).forEach(function (key) {
      VIEWS[key].forEach(function (id) {
        var el = $(id);
        if (!el) return;
        var on = key === view;
        el.hidden = !on;
        el.classList.remove("view-enter");
        if (on) { void el.offsetWidth; el.classList.add("view-enter"); }
      });
    });
    navChips.forEach(function (chip) {
      var on = chip.getAttribute("data-view") === view;
      chip.classList.toggle("active", on);
      if (on) {
        chip.setAttribute("aria-current", "true");
        var bar = chip.parentNode;
        if (bar && bar.scrollWidth > bar.clientWidth) {
          /* Scroll the minimum needed to reveal the active chip —
             never push Home off-screen just to centre it. */
          var chipLeft = chip.offsetLeft - bar.offsetLeft;
          var chipRight = chipLeft + chip.clientWidth;
          if (chipLeft < bar.scrollLeft) bar.scrollLeft = Math.max(0, chipLeft - 8);
          else if (chipRight > bar.scrollLeft + bar.clientWidth) {
            bar.scrollLeft = chipRight - bar.clientWidth + 8;
          }
        }
      } else {
        chip.removeAttribute("aria-current");
      }
    });
    writeHash();
    if (scroll !== false) window.scrollTo(0, 0);
  }
  navChips.forEach(function (chip) {
    chip.addEventListener("click", function (event) {
      event.preventDefault();
      showView(chip.getAttribute("data-view"));
    });
  });
  document.querySelectorAll("[data-lang]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var main = $("lang-" + btn.getAttribute("data-lang"));
      if (main) main.click();
    });
  });
  document.querySelectorAll("[data-view-target]").forEach(function (card) {
    card.addEventListener("click", function () {
      showView(card.getAttribute("data-view-target"));
    });
  });
  ["lang-en", "lang-fr", "lang-ar"].forEach(function (id) {
    var btn = $(id);
    if (btn) btn.addEventListener("click", writeHash);
  });
  window.addEventListener("hashchange", function () {
    var parsed = parseHash();
    if (parsed.lang && parsed.lang !== lang) {
      applyLanguage(parsed.lang);
      var langBtn = $("lang-" + parsed.lang);
      if (langBtn) langBtn.click();
    }
    if (parsed.view && parsed.view !== currentView) showView(parsed.view);
    else writeHash();
  });

  document.addEventListener("input", function (event) {
    var id = event.target && event.target.id;
    if (!id || id.charAt(0) !== "p") return;
    if (id.indexOf("pm-") === 0) copyState = "";
    renderResults();
  });
  $("pf-region").addEventListener("change", function () {
    /* Rainfall default follows the region; still editable afterwards. */
    $("pf-rainfall").value = currentRegion().rainfallMm;
    renderResults();
  });
  $("pm-print").addEventListener("click", function () { window.print(); });
  $("pm-copy").addEventListener("click", function () {
    function done(ok) { copyState = ok ? "ok" : "fail"; renderPlanner(); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(summaryText).then(
        function () { done(true); }, function () { done(fallbackCopy()); });
    } else {
      done(fallbackCopy());
    }
    function fallbackCopy() {
      var ta = document.createElement("textarea");
      ta.value = summaryText;
      ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      return ok;
    }
  });

  window.QATRA_PLATFORM = { calc: CALC, i18n: I18N, setLanguage: applyLanguage };

  var initial = parseHash();
  var docLang = document.documentElement.lang;
  applyLanguage(initial.lang ||
    (["en", "fr", "ar"].indexOf(docLang) >= 0 ? docLang : "en"));
  showView(initial.view || "home", false);
})();
