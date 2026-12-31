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

  /* Rainwater: m3/year = area*rain/1000*coeff; tank = min(m3, daily*30/1000),
     minimum 0.5 m3 only when something is actually collected (Python mirror). */
  function rainHarvest(areaM2, rainfallMm, coeff, dailyNeedL) {
    var m3Year = areaM2 * rainfallMm / 1000 * coeff;
    var tank = Math.min(m3Year, dailyNeedL * 30 / 1000);
    return {
      m3Year: m3Year,
      daysSupply: dailyNeedL > 0 ? m3Year * 1000 / dailyNeedL : 0,
      tankM3: m3Year > 0 ? Math.max(0.5, tank) : 0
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
    var saved = Math.max(0, now - target); /* never a negative "saving" */
    return {
      nowM3: now, targetM3: target, savedM3: saved,
      savingPct: now > 0 ? saved / now * 100 : 0,
      targetAboveNow: target > now,
      tapsM3: leakingTaps * 30 * days / 1000
    };
  }

  /* Hotel: guest-nights = rooms*365*occupancy*guests per room. */
  function hotelUse(rooms, occupancyPct, guestsPerRoom, litresNow, litresTarget) {
    var guestNights = rooms * 365 * (occupancyPct / 100) * guestsPerRoom;
    var nowM3 = guestNights * litresNow / 1000;
    var targetM3 = guestNights * litresTarget / 1000;
    var savedM3 = Math.max(0, nowM3 - targetM3);
    return {
      guestNights: guestNights, nowM3: nowM3, targetM3: targetM3,
      savedM3: savedM3, savingPct: nowM3 > 0 ? savedM3 / nowM3 * 100 : 0,
      targetAboveNow: targetM3 > nowM3
    };
  }

  /* Weather advice + Today's decision (Python mirrors). Forecast source:
     Open-Meteo, CC BY 4.0. 80% of forecast rain assumed effective. */
  function weatherAdvice(forecastMm7d, weeklyNeedMm, areaHa) {
    var effective = forecastMm7d >= 5
      ? Math.min(0.80 * forecastMm7d, weeklyNeedMm) : 0;
    return {
      forecastMm7d: forecastMm7d, effectiveMm: effective,
      m3SavedPerHa: effective * 10,
      m3Saved: effective * (areaHa || 1) * 10,
      action: effective > 0 ? "reduce" : "water_as_planned"
    };
  }
  function todayDecision(forecastMm7d, weeklyNeedMm, areaHa, damPct) {
    if (forecastMm7d === null || forecastMm7d === undefined) {
      return { action: "no_forecast", forecastMm7d: null, effectiveMm: 0,
        delayDays: 0, m3SavedPerHa: 0, m3Saved: 0, damPct: damPct };
    }
    var a = weatherAdvice(forecastMm7d, weeklyNeedMm, areaHa);
    var action = forecastMm7d >= 10 ? "delay"
      : forecastMm7d >= 5 ? "reduce" : "water_as_planned";
    return { action: action, forecastMm7d: forecastMm7d,
      effectiveMm: a.effectiveMm, delayDays: action === "delay" ? 2 : 0,
      m3SavedPerHa: a.m3SavedPerHa, m3Saved: a.m3Saved, damPct: damPct };
  }

  /* Optional dinar per m3 from the farmer's own yield and price.
     20-week season assumption, labelled wherever shown. */
  function cropEconomics(needMmWeek, yieldTHa, priceTndT) {
    var seasonM3Ha = needMmWeek * 20 * 10;
    return { seasonM3Ha: seasonM3Ha,
      dinarPerM3: seasonM3Ha > 0 ? yieldTHa * priceTndT / seasonM3Ha : 0 };
  }

  /* Ranked plans (Python mirrors). Pin = always first when saving > 0. */
  function rankActions(actions, pinFirst) {
    return actions.map(function (a, i) { return { id: a[0], saving: a[1], i: i }; })
      .sort(function (x, y) {
        var px = (x.id === pinFirst && x.saving > 0) ? 0 : 1;
        var py = (y.id === pinFirst && y.saving > 0) ? 0 : 1;
        return px - py || y.saving - x.saving || x.i - y.i;
      });
  }
  function householdPlan(leakLDay, showers, laundry, gardenM2, monthlyM3) {
    return rankActions([
      ["bc1", leakLDay * 30 / 1000],
      ["bc2", showers * 30 * 30 / 1000],
      ["bc3", laundry * 15 * 52 / 12 / 1000],
      ["bc4", monthlyM3 * 0.03],
      ["bc5", gardenM2 * 1.5 * 30 / 1000]
    ], "bc1");
  }
  function schoolPlan(students, days, litresNow, leakingTaps) {
    return rankActions([
      ["sc1", leakingTaps * 30 * days / 1000],
      ["sc2", students * litresNow * days / 1000 * 0.10],
      ["sc3", 0], ["sc4", 0], ["sc5", 0], ["sc6", 0]
    ], "sc1");
  }
  function hotelPlanRanked(gapM3Year) {
    return rankActions([
      ["hc1", gapM3Year * 0.30], ["hc2", gapM3Year * 0.20],
      ["hc3", gapM3Year * 0.15], ["hc4", gapM3Year * 0.15],
      ["hc5", gapM3Year * 0.10], ["hc6", 0]
    ], null);
  }

  var CALC = {
    clamp: clamp, cropRows: cropRows, rainHarvest: rainHarvest,
    leakCheck: leakCheck, billEstimate: billEstimate,
    baselineRisk: baselineRisk, riskBand: riskBand,
    intervention: intervention, schoolAudit: schoolAudit, hotelUse: hotelUse,
    weatherAdvice: weatherAdvice, todayDecision: todayDecision,
    cropEconomics: cropEconomics, householdPlan: householdPlan,
    schoolPlan: schoolPlan, hotelPlanRanked: hotelPlanRanked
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
      guideFarmer: "You have land? Choose your region and its size, and see what to plant with the water you have, and how much to water each week.",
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
      cropNote: "Need = 35 × Kc × climate ÷ 0.90 (drip), climate = 1.30 − supply index ÷ 200. Kc is a season-average value. Regional indices are illustrative scenario inputs. Dinar/m³ appears only if you enter your own yield and price, assuming a 20-week season — an estimate.",
      rainTitle: "Rainwater harvesting", rainSub: "A roof is already a small reservoir. Size what it can give you, and the tank that makes it useful.",
      rainArea: "Catchment area (m²)", rainfall: "Rainfall (mm / year)", surface: "Surface", dailyNeed: "Daily need (litres)",
      surfRoof: "Roof", surfPaved: "Paved yard", surfLand: "Open land",
      rainM3Year: "Harvested (m³ / year)", rainDays: "Days of supply / year", tankSize: "Suggested tank (m³)",
      rainNote: "Rainfall starts from your selected region's typical value (illustrative) — edit it with your own gauge. Tank holds about 30 days of need, at least 0.5 m³ when rain is actually collected.",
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
      billCheckTitle: "Saving plan — ranked by your numbers",
      bc1: "Fix leaks the week they start — the leak check above tells you what they cost.",
      bc2: "Shorter showers and a low-flow shower head: comfort stays, litres drop.",
      bc3: "Full laundry and dishwasher loads; eco programme when you have one.",
      bc4: "A filled basin for washing up and vegetables instead of a running tap.",
      bc5: "Garden in the evening or by drip, with mulch to hold the moisture in.",
      muniEyebrow: "Municipality", muniTitle: "Where first, and what a fix is worth",
      muniSub: "Good decisions start from a shared picture. Rank the regions by baseline risk, then price an intervention in water returned to people.",
      rankingTitle: "Priority ranking — baseline risk (illustrative index)",
      rankingSub: "Higher score = look here first. Same transparent weights as the scenario above; regional indices are illustrative, so this ranks attention, not investment.",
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
      schoolCheckTitle: "Saving plan — ranked by your numbers",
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
      hotelCheckTitle: "Saving plan — ranked by your numbers",
      hc1: "Low-flow shower heads and tap aerators — comfort first, tested in a few rooms.",
      hc2: "Dual-flush or well-adjusted cisterns; fix running toilets the same day.",
      hc3: "Towel and linen reuse programme, explained warmly to guests.",
      hc4: "Pool cover at night and backwash only when needed.",
      hc5: "Drip irrigation and mulch in gardens; water before sunrise.",
      hc6: "Sub-meter laundry and kitchen, and review litres per guest-night each month.",
      leastThirsty: "Least thirsty option: {crop} — {need} mm/week, suitability {score}/100. Even this needs more than your budget: add water, shrink the area, or choose another season.",
      fYield: "Expected yield (t/ha, optional)", fPrice: "Your price (TND/t, optional)",
      dinarPerM3: "TND/m³ (your yield & price, 20-week season, estimate)",
      planNote: "Order and savings are estimates from your own numbers above; an action with no figure enables the others. Tick what you have done.",
      planSavingMonth: "≈ {n} m³/month saved (estimate)",
      planSavingYear: "≈ {n} m³/year saved (estimate)",
      planEnabling: "enables saving",
      targetAboveNow: "Your target is above today's use, so the saving shows 0 — lower the target to see what it is worth.",
      weatherTitle: "Weather, next 7 days",
      weatherLine: "{city}: {rain} mm of rain forecast in 7 days, hottest day {hot}°C. {advice}",
      weatherReduce: "Forecast rain can replace about {mm} mm of this week's irrigation (≈ {m3} m³ on your area, estimate at 80% effective rain).",
      weatherWater: "Little rain forecast — water as planned.",
      weatherUnavailable: "Weather unavailable right now (offline or service down) — the tools below work without it.",
      weatherAttr: "Weather data by Open-Meteo.com (CC BY 4.0). Only the region coordinates are sent.",
      decisionLabel: "Today's decision",
      decisionDelay: "Rain is coming {day} ({rain} mm in 7 days) in your region, and dams stand at {dam}% (23 Dec 2026): delay watering two days and save ≈ {m3} m³ per hectare (estimate).",
      decisionReduce: "{rain} mm of rain forecast in 7 days in your region, dams at {dam}% (23 Dec 2026): cut this week's watering by about {mm} mm and save ≈ {m3} m³ per hectare (estimate).",
      decisionWater: "Little rain forecast ({rain} mm in 7 days) in your region, dams at {dam}% (23 Dec 2026): water as planned, at the crop's need and no more.",
      decisionNoForecast: "Dams stand at {dam}% (23 Dec 2026). Weather is unavailable, so no rain is promised: water at the crop's need below, and check the sky before the next round.",
      meterLogTitle: "Monthly meter log (on this device only)",
      meterLogMonth: "Month", meterLogReading: "Meter reading (m³)",
      meterLogAdd: "Add reading", meterLogDelete: "Delete",
      meterLogNote: "Readings stay in this browser (localStorage). Nothing is sent anywhere. The change between months is your real consumption.",
      meterLogDelta: "{n} m³ since previous reading",
      meterLogEmpty: "No readings yet — add this month's meter number."
    },
    fr: {
      navLabel: "Aller à une section", navHome: "Accueil", navTwin: "Le jumeau", navMethod: "Méthode",
      menuEyebrow: "Le menu", menuTitle: "Choisissez votre porte",
      menuSub: "Une plateforme, sept portes. Prenez seulement ce qu'il vous faut.",
      menuTwinSub: "Carte, scénario et usages — déplacez la pluie, la Tunisie répond.",
      menuFarmerSub: "Choix de culture, eau de pluie et irrigation pour votre terre.",
      menuHouseholdSub: "Trouvez la fuite, réduisez la facture, économisez chaque jour.",
      menuMuniSub: "Par où commencer, et ce que vaut une réparation.",
      menuSchoolSub: "Une école qui connaît son eau.",
      menuHotelSub: "Litres par nuitée, honnêtement.",
      menuMethodSub: "Sources, formule et portée honnête.",
      guideLabel: "En simple", tryExample: "Essayer un exemple",
      guideTwin: "Voici l'eau de la Tunisie en une image. Déplacez le levier de la pluie et regardez quelles régions le ressentent en premier.",
      guideFarmer: "Vous avez une terre ? Choisissez votre région et sa taille, et voyez quoi planter avec l'eau que vous avez, et combien arroser chaque semaine.",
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
      cropNote: "Besoin = 35 × Kc × climat ÷ 0,90 (goutte-à-goutte), climat = 1,30 − indice d'offre ÷ 200. Kc est une moyenne de saison. Les indices régionaux sont des entrées de scénario illustratives. Le dinar/m³ n'apparaît que si vous saisissez votre rendement et votre prix, pour une saison supposée de 20 semaines — une estimation.",
      rainTitle: "Récupération d'eau de pluie", rainSub: "Un toit est déjà un petit réservoir. Dimensionnez ce qu'il peut vous donner, et la citerne qui le rend utile.",
      rainArea: "Surface de captage (m²)", rainfall: "Pluie (mm / an)", surface: "Surface", dailyNeed: "Besoin quotidien (litres)",
      surfRoof: "Toit", surfPaved: "Cour pavée", surfLand: "Terrain ouvert",
      rainM3Year: "Récolté (m³ / an)", rainDays: "Jours d'approvisionnement / an", tankSize: "Citerne suggérée (m³)",
      rainNote: "La pluie part de la valeur typique de votre région choisie (illustrative) — ajustez-la avec votre propre pluviomètre. La citerne couvre environ 30 jours de besoin, au moins 0,5 m³ quand la pluie est réellement captée.",
      hhEyebrow: "Foyer+", hhTitle: "Trouvez la fuite, puis réduisez la facture",
      hhSub: "Chaque litre gardé est un litre que vous ne payez pas deux fois. Un contrôle au compteur en deux lectures et une estimation honnête transforment les bonnes intentions en plan.",
      leakTitle: "Contrôle de fuite", leakSub: "Lisez le compteur, attendez quelques heures sans utiliser d'eau, relisez-le. Ou comptez simplement les gouttes d'un robinet.",
      meterStart: "Compteur, lecture initiale (m³)", meterEnd: "Compteur, lecture finale (m³)", hoursBetween: "Heures entre les lectures", dripsPerMin: "Gouttes par minute (un robinet)",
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
      billCheckTitle: "Plan d'économie — classé selon vos chiffres",
      bc1: "Réparez les fuites la semaine où elles commencent — le contrôle ci-dessus dit ce qu'elles coûtent.",
      bc2: "Douches plus courtes et pommeau économe : le confort reste, les litres baissent.",
      bc3: "Lessives et lave-vaisselle pleins ; programme éco quand vous en avez un.",
      bc4: "Une bassine remplie pour la vaisselle et les légumes plutôt qu'un robinet ouvert.",
      bc5: "Jardin le soir ou au goutte-à-goutte, avec paillage pour garder l'humidité.",
      muniEyebrow: "Municipalité", muniTitle: "Où commencer, et ce que vaut une réparation",
      muniSub: "Les bonnes décisions partent d'une image partagée. Classez les régions par risque de base, puis chiffrez une intervention en eau rendue aux habitants.",
      rankingTitle: "Classement des priorités — risque de base (indice illustratif)",
      rankingSub: "Score plus élevé = regarder ici d'abord. Mêmes poids transparents que le scénario ci-dessus ; les indices régionaux sont illustratifs, ce classement ordonne l'attention, pas l'investissement.",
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
      schoolCheckTitle: "Plan d'économie — classé selon vos chiffres",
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
      hotelCheckTitle: "Plan d'économie — classé selon vos chiffres",
      hc1: "Pommeaux de douche économes et aérateurs — confort d'abord, testés dans quelques chambres.",
      hc2: "Chasses double commande ou bien réglées ; toilettes qui coulent réparées le jour même.",
      hc3: "Programme de réutilisation des serviettes et du linge, expliqué chaleureusement aux clients.",
      hc4: "Couverture de piscine la nuit et contre-lavage seulement quand il le faut.",
      hc5: "Goutte-à-goutte et paillage dans les jardins ; arrosage avant le lever du soleil.",
      hc6: "Sous-compteurs pour la buanderie et la cuisine, et revue mensuelle des litres par nuitée.",
      leastThirsty: "Option la moins assoiffée : {crop} — {need} mm/semaine, adéquation {score}/100. Même elle demande plus que votre budget : ajoutez de l'eau, réduisez la surface, ou changez de saison.",
      fYield: "Rendement attendu (t/ha, optionnel)", fPrice: "Votre prix (TND/t, optionnel)",
      dinarPerM3: "TND/m³ (votre rendement et prix, saison de 20 semaines, estimation)",
      planNote: "L'ordre et les économies sont des estimations à partir de vos chiffres ci-dessus ; une action sans chiffre rend les autres possibles. Cochez ce qui est fait.",
      planSavingMonth: "≈ {n} m³/mois économisés (estimation)",
      planSavingYear: "≈ {n} m³/an économisés (estimation)",
      planEnabling: "rend l'économie possible",
      targetAboveNow: "Votre objectif est au-dessus de l'usage actuel, l'économie affiche donc 0 — baissez l'objectif pour voir ce qu'il vaut.",
      weatherTitle: "Météo, 7 prochains jours",
      weatherLine: "{city} : {rain} mm de pluie prévus en 7 jours, jour le plus chaud {hot}°C. {advice}",
      weatherReduce: "La pluie prévue peut remplacer environ {mm} mm de l'irrigation de cette semaine (≈ {m3} m³ sur votre surface, estimation à 80 % de pluie efficace).",
      weatherWater: "Peu de pluie prévue — arrosez comme prévu.",
      weatherUnavailable: "Météo indisponible pour le moment (hors ligne ou service arrêté) — les outils ci-dessous fonctionnent sans elle.",
      weatherAttr: "Données météo par Open-Meteo.com (CC BY 4.0). Seules les coordonnées de la région sont envoyées.",
      decisionLabel: "La décision du jour",
      decisionDelay: "La pluie arrive {day} ({rain} mm en 7 jours) dans votre région, et les barrages sont à {dam} % (23 déc. 2026) : retardez l'arrosage de deux jours et économisez ≈ {m3} m³ par hectare (estimation).",
      decisionReduce: "{rain} mm de pluie prévus en 7 jours dans votre région, barrages à {dam} % (23 déc. 2026) : réduisez l'arrosage de cette semaine d'environ {mm} mm et économisez ≈ {m3} m³ par hectare (estimation).",
      decisionWater: "Peu de pluie prévue ({rain} mm en 7 jours) dans votre région, barrages à {dam} % (23 déc. 2026) : arrosez comme prévu, au besoin de la culture et pas plus.",
      decisionNoForecast: "Les barrages sont à {dam} % (23 déc. 2026). Météo indisponible, aucune pluie n'est promise : arrosez au besoin de la culture ci-dessous, et regardez le ciel avant le prochain tour.",
      meterLogTitle: "Relevé mensuel du compteur (sur cet appareil seulement)",
      meterLogMonth: "Mois", meterLogReading: "Lecture du compteur (m³)",
      meterLogAdd: "Ajouter la lecture", meterLogDelete: "Supprimer",
      meterLogNote: "Les lectures restent dans ce navigateur (localStorage). Rien n'est envoyé nulle part. La différence entre deux mois est votre consommation réelle.",
      meterLogDelta: "{n} m³ depuis la lecture précédente",
      meterLogEmpty: "Aucune lecture pour l'instant — ajoutez le chiffre du compteur de ce mois."
    },
    ar: {
      navLabel: "امشي لقسم", navHome: "الرئيسية", navTwin: "التوأم", navMethod: "المنهجية",
      menuEyebrow: "المنيو", menuTitle: "اختار بابك",
      menuSub: "منصّة وحدة، سبعة بيبان. خوذ كان اللي تحتاجو.",
      menuTwinSub: "الخريطة والسيناريو والاستعمالات — حرّك المطر وشوف تونس تجاوب.",
      menuFarmerSub: "اختيار المحصول وماء المطر والريّ لأرضك.",
      menuHouseholdSub: "القى التسرّب، نقص الفاتورة، ووفّر كل نهار.",
      menuMuniSub: "منين نبداو، وشنية قيمة الإصلاح.",
      menuSchoolSub: "مدرسة تعرف ماءها.",
      menuHotelSub: "لترات لكل ليلة ضيف، بصدق.",
      menuMethodSub: "المصادر والمعادلة والنطاق بصدق.",
      guideLabel: "ببساطة", tryExample: "جرّب مثال",
      guideTwin: "هذا ماء تونس في تصويرة وحدة. حرّك رافعة المطر وشوف أناهي الجهات تحسّ بيها قبل.",
      guideFarmer: "عندك أرض؟ اختار جهتك ومساحتها، وشوف شنية تزرع بالماء اللي عندك، وقداش تسقي كل جمعة.",
      guideHousehold: "شاكك فمّا تسرّب في الدار؟ نعاونوك تلقاه، ونحسبولك قداش يكلّفك كل شهر.",
      guideMuni: "تسيّر في مدينة وإلا شبكة؟ شوف منين تصلّح قبل، وقداش ماء يرجع للعباد بعد الإصلاح.",
      guideSchool: "مدرستك، محسوبة بصدق: قداش ماء يستعمل كل تلميذ، وشنية يوفّر هدف ساهل في عام.",
      guideHotel: "قداش من لتر تستعمل ليلة ضيف وحدة بالحق؟ اعرف الرقم، وبعد نقصو من غير ما تمسّ الراحة.",
      guideMethod: "منين جاو الأرقام، المعادلة اللي وراهم، وشنية قطرة ما تدّعيش.",
      navFarmer: "الفلاح+", navHousehold: "الدار+",
      navMuni: "البلدية", navSchool: "المدرسة", navHotel: "النزل",
      farmerEyebrow: "الفلاح+", farmerTitle: "اختار المحصول اللي الماء متاعك يقدر عليه",
      farmerSub: "الماء اللي يتصرف بحكمة يحمي المدخول. قارن ستّة محاصيل بالماء اللي عندك بالحقّ، وخلّي المطر اللي يوصلك يخدم أكثر.",
      cropTitle: "اختيار المحصول", cropSub: "مرتّبة حسب الملاءمة لجهتك ولميزانيّة الماء متاعك في الأسبوع.",
      fRegion: "الجهة", fAvailability: "الماء المتوفّر", fArea: "المساحة (هكتار)",
      availLow: "قليل", availMedium: "متوسّط", availHigh: "برشا",
      recommended: "الاختيار الأول اللي ننصحوا بيه: {crop} — {need} مم/أسبوع، الملاءمة {score}/100.",
      mmWeek: "مم/أسبوع", m3Week: "م³/أسبوع", suitability: "الملاءمة",
      verdictFits: "يدخل في ميزانيّتك", verdictTight: "على القدّ — خطّط مليح", verdictOver: "يحتاج أكثر من الميزانيّة",
      cropNote: "الحاجة = 35 × Kc × المناخ ÷ 0.90 (تنقيط)، المناخ = 1.30 − مؤشر العرض ÷ 200. Kc معدّل موسم. مؤشرات الجهات مدخلات سيناريو توضيحية. الدينار/م³ يظهر كان كي تدخّل مردودك وسومك انت، على موسم مفترض 20 جمعة — تقدير.",
      rainTitle: "تجميع ماء المطر", rainSub: "السطح متاعك خزّان صغير من توّة. احسب شنوّة يعطيك، والخزّان اللي يخلّيه نافع.",
      rainArea: "مساحة التجميع (م²)", rainfall: "المطر (مم / سنة)", surface: "السطح", dailyNeed: "الحاجة اليومية (لتر)",
      surfRoof: "سطح دار", surfPaved: "حوش مبلّط", surfLand: "أرض مفتوحة",
      rainM3Year: "الماء المجمَّع (م³ / سنة)", rainDays: "أيّام تكفي في السنة", tankSize: "الخزّان المقترح (م³)",
      rainNote: "المطر يبدأ من القيمة المعتادة لجهتك المختارة (توضيحية) — بدّلها بقياسك انت. الخزّان يكفي تقريباً 30 يوم، على الأقلّ 0.5 م³ كي المطر يتجمّع بالحق.",
      hhEyebrow: "الدار+", hhTitle: "القى التسرّب، وبعد نقص الفاتورة",
      hhSub: "كل لتر تحافظ عليه هو لتر ما تخلّصوش مرّتين. قراءة العدّاد مرّتين وحساب صادق للفاتورة يحوّلوا النيّة الطيّبة لخطّة.",
      leakTitle: "فحص التسرّب", leakSub: "اقرا العدّاد، استنّى ساعات من غير ما تستعمل الماء، واقراه مرّة أخرى. وإلا عدّ قطرات حنفيّة برك.",
      meterStart: "قراءة العدّاد الأولى (م³)", meterEnd: "قراءة العدّاد الأخيرة (م³)", hoursBetween: "الساعات بين القراءتين", dripsPerMin: "قطرات في الدقيقة (حنفيّة)",
      meterRate: "العدّاد (لتر / يوم)", dripRate: "تقدير القطرات (لتر / يوم)", leakTotal: "مجموع التسرّب (لتر / يوم)",
      leakMonth: "في الشهر (م³)", leakYear: "في السنة (م³)",
      leakError: "قراءة النهاية أصغر من قراءة البداية — ثبّت الرقمين وعاود.",
      sevNone: "ما فمّاش تسرّب يبان", sevSmall: "تسرّب صغير", sevSerious: "يستاهل يتصلّح قريب", sevMajor: "صلّحو الأسبوع هذا — الربح كبير",
      sevNoneAdvice: "خبر باهي: ما فمّا شيء يتقاس يهرب. عاود ثبّت بعد أيّ خدمة سباكة، واستمتع بماء يمشي الكلّ في بلاصتو.",
      sevSmallAdvice: "تصليح صغير — جوان، آليّة سيفون — يرجّعلك الماء هذا في العادة. قطعة رخيصة ونتيجة تفرّح.",
      sevSeriousAdvice: "هذا ماء حقيقي وفلوس حقيقية كلّ شهر. زيارة سبّاك تخلّص روحها بسرعة في الغالب.",
      sevMajorAdvice: "تصليح هذا من أحسن الاستثمارات في الدار: يرجّع ماء وفلوس كلّ نهار بعدها.",
      billTitle: "حاسبة الفاتورة", billSub: "شوف هدف التوفير شنوّة يسوى بالمتر المكعّب وبالدينار وباللتر للشخص.",
      billM3: "الاستهلاك الشهري (م³)", tariff: "السوم متاعك من فاتورتك (دينار / م³) — موش رسمي",
      peopleHome: "عدد الأشخاص في الدار", savingPct: "هدف التوفير",
      savedM3: "المُوفَّر (م³ / شهر)", moneyMonth: "فلوس مُوفَّرة / شهر (دينار)", moneyYear: "فلوس مُوفَّرة / سنة (دينار)",
      litresPersonDay: "لتر / شخص / يوم", afterSaving: "بعد التوفير (لتر / شخص / يوم)",
      billCheckTitle: "خطّة التوفير — مرتّبة بأرقامك",
      bc1: "صلّح التسرّبات في أسبوع بدايتها — الفحص الفوق يقولك قدّاش تكلّف.",
      bc2: "دوش أقصر وراس دوش مقتصد: الراحة تبقى، واللترات تنقص.",
      bc3: "غسلات كاملة للملابس والصحون؛ برنامج اقتصادي كي يكون عندك.",
      bc4: "طشت معبّي لغسل الصحون والخضرة بدل حنفيّة تجري.",
      bc5: "الحديقة في العشيّة وإلا بالتنقيط، مع تغطية تحفظ الرطوبة.",
      muniEyebrow: "البلدية", muniTitle: "منين نبداو، وشنوّة يسوى التصليح",
      muniSub: "القرارات الباهية تبدا بتصويرة مشتركة. رتّب الجهات حسب الخطر، وبعد احسب التدخّل بالماء اللي يرجع للعباد.",
      rankingTitle: "ترتيب الأولويات — الخطر الأساسي (مؤشر توضيحي)",
      rankingSub: "نتيجة أعلى = شوف هنا أوّلاً. نفس الأوزان الشفافة متاع السيناريو الفوق؛ مؤشرات الجهات توضيحية، الترتيب هذا يرتّب الانتباه، موش الاستثمار.",
      rankCol: "#", regionCol: "الجهة", riskCol: "الخطر / 100", bandCol: "المستوى",
      bandLow: "منخفض", bandModerate: "متوسّط", bandHigh: "مرتفع", bandVeryHigh: "مرتفع برشا",
      rankingNote: "الخطر = 0.30·الندرة + 0.20·الطلب + 0.20·المياه الجوفية + 0.15·نقص المخزون + 0.10·السكان + 0.05·الفلاحة. مؤشرات الجهات توضيحية، لمقارنة الأولويّات — موش إحصائيات رسمية.",
      plannerTitle: "مخطّط التدخّل", plannerSub: "تصليح التسرّبات واستعمال الماء الموصّل خير: ربحين يتجمعوا.",
      mPopulation: "السكان اللي تخدمهم", mSupply: "التزويد (م³ / سنة)", mLeakPct: "تسرّب الشبكة (%)",
      mLeakReduction: "تقليص التسرّب (%)", mEfficiency: "تحسين النجاعة على الماء اللي يوصل (%)",
      leakSaved: "المُوفَّر من التسرّبات (م³ / سنة)", delivered: "اللي يوصل بعد التسرّبات (م³ / سنة)",
      effSaved: "المُوفَّر بالنجاعة (م³ / سنة)", totalSaved: "المجموع المُوفَّر (م³ / سنة)",
      pctSupply: "حصّة الإمداد المُوفَّرة", peopleEq: "يعادل قداش من شخص (100 لتر / يوم)", popShare: "من السكان اللي تخدمهم",
      summaryTitle: "ملخّص للمشاركة", printBtn: "اطبع / نزّل الملخّص", copyBtn: "انسخ الملخّص نصّاً",
      copied: "تنسخ — الصقو في تقرير وإلا إيميل وإلا رسالة.", copyFailed: "النسخ ما خدمش هنا — حدّد نصّ الملخّص وانسخو بيدك.",
      sumTitle: "قطرة — ملخّص البلدية",
      sumTop: "الأولويات الأولى (الخطر الأساسي): {list}.",
      sumInputs: "السكان اللي تخدمهم {pop}؛ التزويد {supply} م³/سنة؛ تسرّب الشبكة {leak}%، يتقلّص بـ{reduction}%؛ تحسين نجاعة {eff}% على الماء اللي يوصل.",
      sumResults: "الماء الراجع: {total} م³/سنة ({pct}% من الإمداد) — {leakSaved} م³ من تصليح التسرّبات + {effSaved} م³ من النجاعة. هذا يخدم تقريباً {people} شخص بـ100 لتر/يوم.",
      sumNote: "مؤشرات الجهات مدخلات سيناريو توضيحية؛ القيمة في مقارنة الخيارات على المكشوف.",
      schoolEyebrow: "المدرسة", schoolTitle: "مدرسة تعرف ماءها",
      schoolSub: "تلامذة يقيسوا ماء مدرستهم يتعلّموا حساب وعلوم ومواطنة في حركة وحدة — والمدرسة تربح التوفير.",
      auditTitle: "حساب ماء المدرسة", auditSub: "عدّ التلامذة والأيّام والحنفيّات اللي تسرّب؛ حطّ هدف لكلّ تلميذ؛ وشوف السنة تتبدّل.",
      students: "التلامذة", schoolDays: "أيّام المدرسة / سنة",
      litresStudentNow: "لتر / تلميذ / يوم توّة", litresStudentTarget: "الهدف لتر / تلميذ / يوم",
      leakingTaps: "حنفيّات تسرّب (العدد)",
      schoolM3Now: "الاستهلاك توّة (م³ / سنة)", schoolM3Target: "الاستهلاك في الهدف (م³ / سنة)",
      schoolSaved: "المُوفَّر (م³ / سنة)", savingPctLabel: "التوفير", tapShare: "الحنفيّات المسرّبة (م³ / سنة)",
      auditNote: "كلّ حنفيّة تسرّب تتحسب 30 لتر/يوم. تصليح الحنفيّات هو في العادة أوّل ربح، الأسرع والأرخص — والتلامذة ينجّموا يثبّتوه بالعدّاد.",
      schoolCheckTitle: "خطّة التوفير — مرتّبة بأرقامك",
      sc1: "صلّح كلّ حنفيّة وسيفون يسرّب، وبعد اقراو العدّاد مع بعضكم.",
      sc2: "مهوّيات وحنفيّات بالضغط في المغاسل: نفس غسيل اليدين، لترات أقلّ.",
      sc3: "فريق تلامذة يقرا العدّاد كلّ أسبوع ويعلّق الرسم عند المدخل.",
      sc4: "اسقي الحديقة بكري وإلا بالتنقيط؛ غطّي الأحواض اللي زرعوها التلامذة.",
      sc5: "برميل يجمع مطر السطح من الميزاب، للحديقة وتنظيف الحوش.",
      sc6: "احتفل بالتوفير قدّام الناس — اللي يتقاس ويتشكّر يتعاود.",
      schoolAdvice: "ابدا بالحنفيّات، اثبت التوفير بالعدّاد، وبعد خلّي التلامذة يقودوا الخطوة الجاية.",
      hotelEyebrow: "النزل / الأعمال", hotelTitle: "لترات لكلّ ليلة ضيف، بصدق",
      hotelSub: "الضيوف يتفكّروا الراحة، موش اللترات. معرفة لتراتك لكلّ ليلة ضيف تحمي التجربة والهامش مع بعضهم.",
      hotelFormTitle: "المؤسّسة متاعك", rooms: "الغرف", occupancy: "الامتلاء (%)",
      guestsPerRoom: "ضيوف في الغرفة المعمّرة", litresNow: "لتر / ضيف / ليلة توّة",
      litresTarget: "الهدف لتر / ضيف / ليلة",
      guestNights: "ليالي الضيوف / سنة", m3Now: "الاستهلاك توّة (م³ / سنة)", m3Target: "الاستهلاك في الهدف (م³ / سنة)",
      m3Saved: "المُوفَّر (م³ / سنة)",
      hotelNote: "ليالي الضيوف = الغرف × 365 × الامتلاء × الضيوف في الغرفة. تابع لترات لكلّ ليلة ضيف كلّ شهر؛ هو أعدل رقم نجاعة في النزل.",
      hotelCheckTitle: "خطّة التوفير — مرتّبة بأرقامك",
      hc1: "روس دوش مقتصدة ومهوّيات حنفيّات — الراحة أوّلاً، مجرّبة في غرف قليلة.",
      hc2: "سيفونات مزدوجة وإلا مضبوطة مليح؛ اللي يجري يتصلّح في نفس النهار.",
      hc3: "برنامج إعادة استعمال المناشف والشراشف، مشروح للضيوف بلطف.",
      hc4: "غطّي المسبح في الليل، والغسيل العكسي كان وقت الحاجة برك.",
      hc5: "تنقيط وتغطية في الحدائق؛ سقي قبل شروق الشمس.",
      hc6: "عدّادات فرعية للمغسلة والمطبخ، ومراجعة لترات لكلّ ليلة ضيف كلّ شهر.",
      leastThirsty: "أقلّ اختيار يعطش: {crop} — {need} مم/أسبوع، الملاءمة {score}/100. حتى هذا يحتاج أكثر من ميزانيّتك: زيد ماء، نقص المساحة، وإلا بدّل الموسم.",
      fYield: "المردود المتوقّع (طن/هكتار، اختياري)", fPrice: "السوم متاعك (دينار/طن، اختياري)",
      dinarPerM3: "دينار/م³ (بمردودك وسومك، موسم 20 جمعة، تقدير)",
      planNote: "الترتيب والتوفير تقديرات من أرقامك الفوق؛ الحاجة اللي بلا رقم تخلّي الباقي ينجح. علّم على اللي عملتو.",
      planSavingMonth: "≈ {n} م³/شهر توفير (تقدير)",
      planSavingYear: "≈ {n} م³/سنة توفير (تقدير)",
      planEnabling: "تخلّي التوفير ينجح",
      targetAboveNow: "الهدف متاعك أعلى من الاستهلاك توّة، على هذاكا التوفير يبان 0 — نقص الهدف باش تشوف شنوّة يسوى.",
      weatherTitle: "الطقس، 7 أيّام الجاية",
      weatherLine: "{city}: {rain} مم مطر متوقّعة في 7 أيّام، أسخن نهار {hot}°. {advice}",
      weatherReduce: "المطر المتوقّعة تنجّم تعوّض تقريباً {mm} مم من سقي الجمعة هذي (≈ {m3} م³ على مساحتك، تقدير بـ80% مطر نافعة).",
      weatherWater: "مطر قليلة متوقّعة — اسقِ كيما مخطّط.",
      weatherUnavailable: "الطقس ما هوش متوفّر توّة (بلا اتصال وإلا الخدمة واقفة) — الأدوات تحت تخدم بلاش بيه.",
      weatherAttr: "بيانات الطقس من Open-Meteo.com (رخصة CC BY 4.0). تتبعث كان إحداثيات الجهة.",
      decisionLabel: "قرار اليوم",
      decisionDelay: "المطر جاية {day} ({rain} مم في 7 أيّام) في جهتك، والسدود في {dam}% (23 ديسمبر 2026): أجّل السقي نهارين ووفّر ≈ {m3} م³ في الهكتار (تقدير).",
      decisionReduce: "{rain} مم مطر متوقّعة في 7 أيّام في جهتك، والسدود في {dam}% (23 ديسمبر 2026): نقص سقي الجمعة هذي تقريباً {mm} مم ووفّر ≈ {m3} م³ في الهكتار (تقدير).",
      decisionWater: "مطر قليلة متوقّعة ({rain} مم في 7 أيّام) في جهتك، والسدود في {dam}% (23 ديسمبر 2026): اسقِ كيما مخطّط، على قدّ حاجة المحصول وبلا زيادة.",
      decisionNoForecast: "السدود في {dam}% (23 ديسمبر 2026). الطقس ما هوش متوفّر، حتى مطر ما هي مضمونة: اسقِ على قدّ حاجة المحصول تحت، وشوف السما قبل الدورة الجاية.",
      meterLogTitle: "سجلّ العدّاد الشهري (في الجهاز هذا برك)",
      meterLogMonth: "الشهر", meterLogReading: "قراءة العدّاد (م³)",
      meterLogAdd: "زيد القراءة", meterLogDelete: "امسح",
      meterLogNote: "القراءات تقعد في المتصفّح هذا (localStorage). حتى شيء ما يتبعث لحتى بلاصة. الفرق بين شهر وشهر هو استهلاكك الحقيقي.",
      meterLogDelta: "{n} م³ من القراءة اللي قبل",
      meterLogEmpty: "ما فمّا حتى قراءة توّة — زيد رقم العدّاد متاع الشهر هذا."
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
    $("pf-recommended").textContent = tpl(
      top.verdict === "over" ? "leastThirsty" : "recommended", {
      crop: localName(top.crop), need: fmt(top.need, 1), score: fmt(Math.round(top.suitability))
    });
    var yieldTHa = num("pf-yield"), priceTndT = num("pf-price");
    var showEcon = yieldTHa > 0 && priceTndT > 0;
    $("pf-crop-results").innerHTML = rows.map(function (row, i) {
      var verdictKey = row.verdict === "fits" ? "verdictFits" :
        row.verdict === "tight" ? "verdictTight" : "verdictOver";
      return '<div class="crop-row' + (i === 0 ? " crop-top" : "") + '">' +
        '<div class="crop-head"><strong>' + (i + 1) + ". " + esc(localName(row.crop)) + "</strong>" +
        '<span class="badge verdict-' + row.verdict + '">' + esc(t(verdictKey)) + "</span></div>" +
        '<p class="crop-stats">' + fmt(row.need, 1) + " " + esc(t("mmWeek")) + " · " +
        fmt(row.m3Week, 0) + " " + esc(t("m3Week")) + " · " +
        esc(t("suitability")) + " " + fmt(Math.round(row.suitability)) + "/100" +
        (showEcon ? " · " + fmt(cropEconomics(row.need, yieldTHa, priceTndT).dinarPerM3, 2) +
          " " + esc(t("dinarPerM3")) : "") + "</p>" +
        '<div class="meter"><i class="suit-' + row.verdict + '" style="width:' +
        row.suitability.toFixed(1) + '%"></i></div></div>';
    }).join("");
  }
  /* ---------- Weather (Open-Meteo) + Today's decision ----------
     One compact line in the Farmer door, mirrored in The Twin.
     Representative city per region; only coordinates are sent.
     Failure is graceful: no rain is ever invented. */
  var REGION_WEATHER = {
    northwest: { lat: 36.73, lon: 9.18, cityEn: "Beja", cityFr: "Béja", cityAr: "باجة" },
    greater_tunis: { lat: 36.80, lon: 10.18, cityEn: "Tunis", cityFr: "Tunis", cityAr: "تونس" },
    cap_bon_northeast: { lat: 36.45, lon: 10.74, cityEn: "Nabeul", cityFr: "Nabeul", cityAr: "نابل" },
    centre_west: { lat: 35.68, lon: 10.10, cityEn: "Kairouan", cityFr: "Kairouan", cityAr: "القيروان" },
    sahel: { lat: 35.83, lon: 10.64, cityEn: "Sousse", cityFr: "Sousse", cityAr: "سوسة" },
    south: { lat: 33.88, lon: 10.10, cityEn: "Gabes", cityFr: "Gabès", cityAr: "قابس" }
  };
  var weatherCache = {}; /* regionId -> {rainMm7d, hotC, rainDay} | "error" */
  var weatherPending = {};

  function loadWeather() {
    var regionId = currentRegion().id;
    if (weatherCache[regionId] || weatherPending[regionId] ||
        typeof fetch !== "function") { renderWeather(); return; }
    var spot = REGION_WEATHER[regionId];
    if (!spot) return;
    weatherPending[regionId] = true;
    var url = "https://api.open-meteo.com/v1/forecast?latitude=" + spot.lat +
      "&longitude=" + spot.lon +
      "&daily=precipitation_sum,temperature_2m_max&forecast_days=7" +
      "&timezone=Africa%2FTunis";
    fetch(url).then(function (res) {
      if (!res.ok) throw new Error("weather " + res.status);
      return res.json();
    }).then(function (data) {
      var rain = (data.daily && data.daily.precipitation_sum) || [];
      var temps = (data.daily && data.daily.temperature_2m_max) || [];
      var times = (data.daily && data.daily.time) || [];
      var total = rain.reduce(function (a, b) { return a + (b || 0); }, 0);
      var rainDay = null;
      for (var i = 0; i < rain.length; i++) {
        if ((rain[i] || 0) >= 2) { rainDay = times[i]; break; }
      }
      weatherCache[regionId] = {
        rainMm7d: total,
        hotC: temps.length ? Math.max.apply(null, temps) : null,
        rainDay: rainDay
      };
    }).catch(function () {
      weatherCache[regionId] = "error";
    }).then(function () {
      delete weatherPending[regionId];
      renderWeather();
    });
  }

  function topCropNeed() {
    var budget = parseFloat($("pf-availability").value) || 28;
    var rows = cropRows(currentRegion(), D.crops, budget, num("pf-area"));
    return rows[0] ? rows[0].need : budget;
  }

  function renderWeather() {
    var region = currentRegion();
    var spot = REGION_WEATHER[region.id];
    var w = weatherCache[region.id];
    var damPct = (D.national && D.national.damFillingDec2026) || 42.3;
    var need = topCropNeed();
    var area = num("pf-area") || 1;
    var decision, weatherText;
    if (!w) {
      /* Still loading: decision falls back honestly, no rain promised. */
      decision = todayDecision(null, need, area, damPct);
      weatherText = "";
    } else if (w === "error") {
      decision = todayDecision(null, need, area, damPct);
      weatherText = t("weatherUnavailable") + " " + t("weatherAttr");
    } else {
      decision = todayDecision(w.rainMm7d, need, area, damPct);
      var advice = weatherAdvice(w.rainMm7d, need, area);
      var city = lang === "ar" ? spot.cityAr : lang === "fr" ? spot.cityFr : spot.cityEn;
      weatherText = t("weatherTitle") + " — " + tpl("weatherLine", {
        city: city, rain: fmt(w.rainMm7d, 0),
        hot: w.hotC === null ? "—" : fmt(w.hotC, 0),
        advice: advice.effectiveMm > 0
          ? tpl("weatherReduce", { mm: fmt(advice.effectiveMm, 0),
              m3: fmt(advice.m3Saved, 0) })
          : t("weatherWater")
      }) + " " + t("weatherAttr");
    }
    var dayName = "";
    if (w && w !== "error" && w.rainDay) {
      try {
        dayName = new Date(w.rainDay + "T12:00:00").toLocaleDateString(
          lang === "ar" ? "ar-TN" : lang === "fr" ? "fr-FR" : "en-GB",
          { weekday: "long" });
      } catch (e) { dayName = ""; }
    }
    var decisionText = t("decisionLabel") + " — " + tpl(
      decision.action === "delay" ? "decisionDelay"
      : decision.action === "reduce" ? "decisionReduce"
      : decision.action === "water_as_planned" ? "decisionWater"
      : "decisionNoForecast", {
        day: dayName, rain: fmt(decision.forecastMm7d || 0, 0),
        dam: fmt(decision.damPct, 1),
        mm: fmt(decision.effectiveMm, 0),
        m3: fmt(decision.m3SavedPerHa, 0)
      });
    ["decision-farmer", "decision-twin"].forEach(function (id) {
      var el = $(id);
      if (el) el.textContent = decisionText;
    });
    var wl = $("weather-line");
    if (wl) { wl.textContent = weatherText; wl.hidden = !weatherText; }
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
    var tariffEntered = $("ph-tariff").value.trim() !== "";
    var r = billEstimate(num("ph-bill-m3"), num("ph-tariff"), pct, num("ph-people"));
    $("ph-saved-m3").textContent = fmt(r.savedM3, 2);
    $("ph-money-month").textContent = tariffEntered ? fmt(r.moneyMonth, 2) : "—";
    $("ph-money-year").textContent = tariffEntered ? fmt(r.moneyYear, 2) : "—";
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

  /* ---------- Ranked plans (replace static checklists) ---------- */
  var planChecked = {};
  function renderPlan(listId, actions, unitKey) {
    var el = $(listId);
    if (!el) return;
    el.innerHTML = actions.map(function (a) {
      var key = listId + ":" + a.id;
      var saving = a.saving > 0
        ? tpl(unitKey, { n: fmt(a.saving, a.saving < 10 ? 1 : 0) })
        : t("planEnabling");
      return '<li><label><input type="checkbox" data-plan-check="' + key + '"' +
        (planChecked[key] ? " checked" : "") + "> <span><strong>" +
        a.rank + ".</strong> " + esc(t(a.id)) +
        ' <span class="plan-saving">' + esc(saving) + "</span></span></label></li>";
    }).join("");
    el.querySelectorAll("[data-plan-check]").forEach(function (box) {
      box.addEventListener("change", function () {
        planChecked[box.getAttribute("data-plan-check")] = box.checked;
      });
    });
  }
  function renderPlans() {
    var leak = leakCheck(num("ph-meter-start"), num("ph-meter-end"),
      num("ph-hours"), num("ph-drips"));
    renderPlan("ph-plan", householdPlan(
      leak.invalid ? 0 : leak.totalLDay,
      num("home-showers"), num("home-laundry"), num("home-garden"),
      num("ph-bill-m3")).map(function (a, i) {
        return { id: a.id, saving: a.saving, rank: i + 1 };
      }), "planSavingMonth");
    renderPlan("ps-plan", schoolPlan(num("ps-students"), num("ps-days"),
      num("ps-litres-now"), num("ps-taps")).map(function (a, i) {
        return { id: a.id, saving: a.saving, rank: i + 1 };
      }), "planSavingYear");
    var hotel = hotelUse(num("pt-rooms"), clamp(num("pt-occupancy"), 0, 100),
      num("pt-guests"), num("pt-now-litres"), num("pt-target-litres"));
    renderPlan("pt-plan", hotelPlanRanked(hotel.savedM3).map(function (a, i) {
      return { id: a.id, saving: a.saving, rank: i + 1 };
    }), "planSavingYear");
  }

  /* ---------- Monthly meter log (localStorage only) ---------- */
  var LOG_KEY = "qatra-meter-log";
  function readLog() {
    try {
      var raw = window.localStorage.getItem(LOG_KEY);
      var list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list.filter(function (e) {
        return e && /^\d{4}-\d{2}$/.test(e.month) && isFinite(e.reading);
      }).sort(function (a, b) { return a.month < b.month ? -1 : 1; }) : [];
    } catch (e) { return []; }
  }
  function writeLog(list) {
    try { window.localStorage.setItem(LOG_KEY, JSON.stringify(list)); }
    catch (e) { /* private mode: log simply does not persist */ }
  }
  function renderMeterLog() {
    var listEl = $("ph-log-list"), chartEl = $("ph-log-chart");
    if (!listEl) return;
    var list = readLog();
    if (!list.length) {
      listEl.innerHTML = '<li class="note">' + esc(t("meterLogEmpty")) + "</li>";
      if (chartEl) chartEl.innerHTML = "";
      return;
    }
    listEl.innerHTML = list.map(function (e, i) {
      var delta = i > 0 ? tpl("meterLogDelta",
        { n: fmt(e.reading - list[i - 1].reading, 1) }) : "";
      return "<li><span><strong>" + esc(e.month) + "</strong> · " +
        fmt(e.reading, 1) + " m³" +
        (delta ? ' <span class="plan-saving">' + esc(delta) + "</span>" : "") +
        '</span><button type="button" class="log-delete" data-log-delete="' +
        esc(e.month) + '" aria-label="' + esc(t("meterLogDelete")) + " " +
        esc(e.month) + '">×</button></li>';
    }).join("");
    listEl.querySelectorAll("[data-log-delete]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        writeLog(readLog().filter(function (e) {
          return e.month !== btn.getAttribute("data-log-delete");
        }));
        renderMeterLog();
      });
    });
    if (chartEl && list.length > 1) {
      var vals = list.map(function (e) { return e.reading; });
      var min = Math.min.apply(null, vals), max = Math.max.apply(null, vals);
      var span = max - min || 1;
      var pts = list.map(function (e, i) {
        var x = 8 + i * (284 / (list.length - 1));
        var y = 52 - (e.reading - min) / span * 44;
        return x.toFixed(1) + "," + y.toFixed(1);
      }).join(" ");
      chartEl.innerHTML = '<svg viewBox="0 0 300 60" role="img" aria-label="Meter readings">' +
        '<polyline points="' + pts + '" fill="none" stroke="#0E5A5A" stroke-width="2.5" stroke-linejoin="round"/></svg>';
    } else if (chartEl) {
      chartEl.innerHTML = "";
    }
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
    var note = document.querySelector('[data-p18n="auditNote"]');
    if (note) note.textContent = t("auditNote") +
      (r.targetAboveNow ? " " + t("targetAboveNow") : "");
  }
  function renderHotel() {
    var r = hotelUse(num("pt-rooms"), clamp(num("pt-occupancy"), 0, 100),
      num("pt-guests"), num("pt-now-litres"), num("pt-target-litres"));
    $("pt-guest-nights").textContent = fmt(Math.round(r.guestNights));
    $("pt-m3-now").textContent = fmt(Math.round(r.nowM3));
    $("pt-m3-target").textContent = fmt(Math.round(r.targetM3));
    $("pt-m3-saved").textContent = fmt(Math.round(r.savedM3));
    $("pt-saving-pct").textContent = fmt(r.savingPct, 1) + "%";
    var note = document.querySelector('[data-p18n="hotelNote"]');
    if (note) note.textContent = t("hotelNote") +
      (r.targetAboveNow ? " " + t("targetAboveNow") : "");
  }

  function renderResults() {
    renderFarmer(); renderRain(); renderLeak(); renderBill();
    renderRanking(); renderPlanner(); renderSchool(); renderHotel();
    renderPlans(); renderWeather(); renderMeterLog();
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
    if (view === "farmer" || view === "twin") loadWeather();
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
    loadWeather();
  });
  /* Household saver inputs also feed the ranked household plan. */
  ["home-showers", "home-laundry", "home-garden"].forEach(function (id) {
    var el = $(id);
    if (el) el.addEventListener("input", renderPlans);
  });
  var logAdd = $("ph-log-add");
  if (logAdd) logAdd.addEventListener("click", function () {
    var month = $("ph-log-month").value;
    var reading = parseFloat($("ph-log-reading").value);
    if (!/^\d{4}-\d{2}$/.test(month) || !isFinite(reading) || reading < 0) return;
    var list = readLog().filter(function (e) { return e.month !== month; });
    list.push({ month: month, reading: reading });
    writeLog(list);
    $("ph-log-reading").value = "";
    renderMeterLog();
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
