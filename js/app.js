"use strict";
/* QATRA — Tunisia Water Twin · client-side scenario model.
   Mirrors the reference Python model: same regions, same formula. */
(function () {
  var D = window.QATRA_DATA;
  var lang = "en";
  var selectedId = "south";
  var selectedGov = null; /* governorate ISO, e.g. "TN-83" */
  var GOVS = window.QATRA_GOVERNORATES || [];

  var $ = function (id) { return document.getElementById(id); };
  var clamp = function (v, lo, hi) { return Math.min(hi, Math.max(lo, v)); };
  var t = function (key) { return D.i18n[lang][key] || key; };
  var regionName = function (r) { return lang === "ar" ? r.ar : lang === "fr" ? r.fr : r.en; };
  var localName = function (x) { return lang === "ar" ? x.ar : lang === "fr" ? x.fr : x.en; };

  /* Bands mirror Python risk_band: low <35, moderate <55, high <75, severe >=75 */
  function riskColor(risk) {
    if (risk >= 75) return "#B33A12";
    if (risk >= 55) return "#E86A17";
    if (risk >= 35) return "#F2A65A";
    return "#2E8C83";
  }
  function levelKey(risk) {
    if (risk >= 75) return "levelCritical";
    if (risk >= 55) return "levelHigh";
    if (risk >= 35) return "levelModerate";
    return "levelLow";
  }

  function scenario() {
    return {
      rain: Number($("in-rain").value),
      demand: Number($("in-demand").value),
      agri: Number($("in-agri").value),
      eff: Number($("in-eff").value)
    };
  }

  /* Transparent formula — identical to qatra/model.py, printed in the UI:
     risk = .30 scarcity + .20 demand + .20 groundwater
          + .15 reserve deficit + .10 population + .05 agriculture */
  function compute(s) {
    var agDelta = s.agri - 75;
    return D.regions.map(function (r) {
      var c = {
        scarcity: clamp((100 - r.supplyIndex) - 0.7 * s.rain + 0.2 * s.demand - 0.3 * s.eff, 0, 100),
        demandPressure: clamp(r.demandIndex * (1 + s.demand / 100) * (1 - 0.6 * s.eff / 100) - 0.1 * s.rain, 0, 100),
        groundwater: clamp(r.groundwaterStress - 0.4 * s.rain + 0.25 * s.demand - 0.4 * s.eff + 0.3 * agDelta, 0, 100),
        reserveDeficit: clamp((100 - r.reserveIndex) - 0.8 * s.rain + 0.3 * s.demand - 0.2 * s.eff, 0, 100),
        population: clamp(r.populationPressure + 0.2 * s.demand, 0, 100),
        agriculture: clamp(r.agricultureShare * (s.agri / 75) * (1 - 0.5 * s.eff / 100) - 0.2 * s.rain, 0, 100)
      };
      var risk = 0.30 * c.scarcity + 0.20 * c.demandPressure + 0.20 * c.groundwater +
        0.15 * c.reserveDeficit + 0.10 * c.population + 0.05 * c.agriculture;
      return { region: r, risk: risk, components: c };
    });
  }

  /* Synthetic reserve horizon — identical to reserve_projection_months() */
  function reserveMonths(s) {
    return clamp(9 * (1 + s.rain / 100) / (1 + s.demand / 100) *
      (1 + s.eff / 200) * (75 / s.agri), 1, 24);
  }

  function renderScenario() {
    var s = scenario();
    $("out-rain").textContent = (s.rain > 0 ? "+" : "") + s.rain + "%";
    $("out-demand").textContent = "+" + s.demand + "%";
    $("out-agri").textContent = s.agri + "%";
    $("out-eff").textContent = "+" + s.eff + "%";

    var rows = compute(s);
    var popTotal = rows.reduce(function (sum, row) { return sum + row.region.populationPressure; }, 0);
    var national = rows.reduce(function (sum, row) {
      return sum + row.risk * row.region.populationPressure;
    }, 0) / popTotal;
    var reserve = reserveMonths(s);

    /* Sector donut follows the agriculture lever; the remainder keeps
       the FAO baseline municipal:industry ratio of 23:2. */
    var rest = 100 - s.agri;
    var muni = rest * 23 / 25, ind = rest * 2 / 25;
    var circ = 2 * Math.PI * 46;
    var seg = function (cls, pct, offsetPct) {
      var el = document.querySelector(cls);
      if (!el) return;
      el.style.strokeDasharray = (circ * pct / 100) + " " + circ;
      el.style.strokeDashoffset = String(-circ * offsetPct / 100);
    };
    seg(".donut-agri", s.agri, 0);
    seg(".donut-muni", muni, s.agri);
    seg(".donut-ind", ind, s.agri + muni);
    if ($("donut-agri-pct")) $("donut-agri-pct").textContent = Math.round(s.agri) + "%";
    if ($("donut-muni-pct")) $("donut-muni-pct").textContent = Math.round(muni) + "%";
    if ($("donut-ind-pct")) $("donut-ind-pct").textContent = Math.round(ind) + "%";

    $("national-risk").textContent = Math.round(national);
    $("national-level").textContent = t(levelKey(national));
    var arc = $("gauge-arc");
    arc.style.strokeDashoffset = String(252 * (1 - national / 100));
    arc.style.stroke = riskColor(national);
    $("reserve-months").textContent = reserve.toFixed(1);

    /* Map colours + selection: 24 governorates, coloured by region risk */
    var riskByRegion = {};
    rows.forEach(function (row) { riskByRegion[row.region.id] = row.risk; });
    document.querySelectorAll(".gov").forEach(function (path) {
      var gov = GOVS.filter(function (g) { return g.iso === path.getAttribute("data-gov"); })[0];
      if (!gov) return;
      var risk = riskByRegion[gov.region];
      path.style.fill = riskColor(risk);
      path.classList.toggle("in-selected", gov.region === selectedId);
      path.classList.toggle("selected-gov", gov.iso === selectedGov);
      path.setAttribute("aria-label",
        localName(gov) + " — " + regionName(D.regions.filter(function (r) { return r.id === gov.region; })[0]) +
        " — " + t("riskWord") + " " + Math.round(risk) + "/100");
    });
    document.querySelectorAll(".gov-label").forEach(function (label) {
      var gov = GOVS.filter(function (g) { return g.iso === label.getAttribute("data-gov-label"); })[0];
      if (gov) label.textContent = localName(gov);
    });

    /* Selected region panel */
    var sel = rows.filter(function (r) { return r.region.id === selectedId; })[0];
    $("sel-name").textContent = regionName(sel.region);
    $("sel-ar").textContent = lang === "ar" ? "" : sel.region.ar;
    var govSel = GOVS.filter(function (g) { return g.iso === selectedGov; })[0];
    $("sel-gov").textContent = govSel
      ? t("govWord") + ": " + localName(govSel) + (lang === "ar" ? "" : " · " + govSel.ar) +
        " — " + t("inRegionWord") + " " + regionName(sel.region)
      : "";
    $("sel-note").textContent = lang === "ar" ? sel.region.noteAr : lang === "fr" ? sel.region.noteFr : sel.region.noteEn;
    $("sel-stats").textContent =
      t("riskWord") + " " + Math.round(sel.risk) + "/100 (" + t(levelKey(sel.risk)) + ") · " +
      t("rainWord") + " ≈ " + sel.region.rainfallMm + " mm · " +
      t("reserveWord") + " " + sel.region.reserveIndex + "/100 · " +
      t("illusShort");

    /* Alerts — same triggers as Python run_scenario() */
    var alertItems = [];
    rows.forEach(function (row) {
      if (row.risk >= 75) alertItems.push({ risk: row.risk, text: "<strong>" + regionName(row.region) + "</strong> · " + row.risk.toFixed(1) + "/100 — " + t("alertCritical") });
      else if (row.risk >= 55) alertItems.push({ risk: row.risk, text: "<strong>" + regionName(row.region) + "</strong> · " + row.risk.toFixed(1) + "/100 — " + t("alertHigh") });
      if (row.components.groundwater >= 85) alertItems.push({ risk: row.risk, text: "<strong>" + regionName(row.region) + "</strong> — " + t("alertGroundwater") });
    });
    if (s.rain <= -20) alertItems.push({ risk: 70, text: t("alertRain") });
    if (reserve < 6) alertItems.push({ risk: 70, text: t("alertReserve") + " (" + reserve.toFixed(1) + " " + t("months") + ")" });
    if (s.eff >= 20) alertItems.push({ risk: 30, text: t("alertEff") });
    $("alerts-list").innerHTML = alertItems.length
      ? alertItems.map(function (item) {
          return '<li><span class="dot" style="background:' + riskColor(item.risk) + '"></span>' + item.text + "</li>";
        }).join("")
      : "<li>" + t("noAlerts") + "</li>";

    /* Region cards */
    $("region-cards").innerHTML = rows.map(function (row) {
      var r = row.region;
      return '<button type="button" class="card region-card' +
        (r.id === selectedId ? " selected" : "") + '" data-card="' + r.id +
        '" aria-pressed="' + (r.id === selectedId) + '">' +
        "<h3>" + regionName(r) + "</h3>" + (lang === "ar" ? "" : '<span class="ar" lang="ar" dir="rtl">' + r.ar + "</span>") +
        '<p class="risk-num" style="color:' + riskColor(row.risk) + '">' + Math.round(row.risk) +
        "<small style=\"font-size:.95rem;color:var(--muted)\">/100 · " + t(levelKey(row.risk)) + "</small></p>" +
        '<div class="meter"><i style="width:' + row.risk + "%;background:" + riskColor(row.risk) + '"></i></div>' +
        '<p class="meta">' + t("rainWord") + " ≈ " + r.rainfallMm + " mm · " +
        t("reserveWord") + " " + r.reserveIndex + "/100 · " +
        t("illusShort") + "</p></button>";
    }).join("");
    document.querySelectorAll("[data-card]").forEach(function (btn) {
      btn.addEventListener("click", function () { selectRegion(btn.getAttribute("data-card")); });
    });

    /* Risk bar chart */
    $("risk-chart").innerHTML = rows.slice()
      .sort(function (a, b) { return b.risk - a.risk; })
      .map(function (row) {
        return '<div class="bar-row"><span>' + regionName(row.region) + '</span>' +
          '<div class="bar-track"><div class="bar-fill" style="width:' + row.risk +
          "%;background:" + riskColor(row.risk) + '"></div></div>' +
          '<span class="bar-val">' + Math.round(row.risk) + "</span></div>";
      }).join("");
  }

  function renderRainChart() {
    var max = Math.max.apply(null, D.regions.map(function (r) { return r.rainfallMm; }));
    $("rain-chart").innerHTML = D.regions.map(function (r) {
      return '<div class="bar-row"><span>' + regionName(r) + '</span>' +
        '<div class="bar-track"><div class="bar-fill" style="width:' +
        (r.rainfallMm / max * 100) + '%"></div></div>' +
        '<span class="bar-val">' + r.rainfallMm + " mm</span></div>";
    }).join("");
  }

  function selectRegion(id) {
    selectedId = id;
    var govSel = GOVS.filter(function (g) { return g.iso === selectedGov; })[0];
    if (govSel && govSel.region !== id) selectedGov = null;
    $("irr-region").value = id;
    var pf = $("pf-region");
    if (pf && pf.value !== id) {
      pf.value = id;
      pf.dispatchEvent(new Event("change", { bubbles: true }));
    }
    renderScenario();
    renderIrrigation();
  }

  function selectGovernorate(iso) {
    var gov = GOVS.filter(function (g) { return g.iso === iso; })[0];
    if (!gov) return;
    selectedGov = iso;
    selectRegion(gov.region);
  }

  /* Real governorate boundaries (geoBoundaries/OSM, ODbL - see footer).
     Paths are pre-projected in js/governorates.js; no external assets. */
  function buildMap() {
    var ns = "http://www.w3.org/2000/svg";
    var paths = $("gov-paths"), labels = $("gov-labels");
    GOVS.forEach(function (gov) {
      var path = document.createElementNS(ns, "path");
      path.setAttribute("d", gov.d);
      path.setAttribute("class", "gov");
      path.setAttribute("data-gov", gov.iso);
      path.setAttribute("tabindex", "0");
      path.setAttribute("role", "button");
      var title = document.createElementNS(ns, "title");
      title.textContent = gov.en + " · " + gov.ar;
      path.appendChild(title);
      path.addEventListener("click", function () { selectGovernorate(gov.iso); });
      path.addEventListener("keydown", function (event) {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          selectGovernorate(gov.iso);
        }
      });
      paths.appendChild(path);
      if (gov.label) {
        var text = document.createElementNS(ns, "text");
        text.setAttribute("x", gov.labelX);
        text.setAttribute("y", gov.labelY);
        text.setAttribute("class", "gov-label");
        text.setAttribute("data-gov-label", gov.iso);
        labels.appendChild(text);
      }
    });
  }

  /* ---------- Irrigation advisor ---------- */
  function fillSelect(el, items, labelFn) {
    var current = el.value;
    el.innerHTML = items.map(function (item) {
      return '<option value="' + item.id + '">' + labelFn(item) + "</option>";
    }).join("");
    if (current && items.some(function (i) { return i.id === current; })) el.value = current;
  }

  function renderIrrigation() {
    var crop = D.crops.filter(function (c) { return c.id === $("irr-crop").value; })[0] || D.crops[0];
    var soil = D.soils.filter(function (s) { return s.id === $("irr-soil").value; })[0] || D.soils[1];
    var region = D.regions.filter(function (r) { return r.id === $("irr-region").value; })[0] || D.regions[0];
    var method = D.methods.filter(function (m) { return m.id === $("irr-method").value; })[0] || D.methods[2];
    var area = clamp(Number($("irr-area").value) || 0, 0, 1000);

    /* Identical to qatra/irrigation.py: ET0 35 mm/week, FAO-style Kc,
       climate = 1.30 − supplyIndex/200, soil factor, method efficiency */
    var climate = 1.30 - region.supplyIndex / 200;
    var netMm = 35 * crop.kc * climate * soil.factor;
    var grossMm = netMm / method.efficiency;
    var floodMm = netMm / 0.55;
    var m3 = Math.round(grossMm * 100) / 100 * area * 10; /* 1 mm over 1 ha = 10 m³ */
    var saving = floodMm > 0 ? (1 - grossMm / floodMm) * 100 : 0;

    $("irr-mm").textContent = grossMm.toFixed(1);
    $("irr-m3").textContent = Math.round(m3).toLocaleString(lang === "ar" ? "ar-TN-u-nu-latn" : lang === "fr" ? "fr-FR" : "en-GB");
    $("irr-saving").textContent = Math.round(saving) + "%";
    var days = clamp(soil.baseDays + (method.id === "drip" ? 1 : method.id === "flood" ? -1 : 0), 1, 7);
    var patterns = {
      en: {1:"Monday",2:"Monday, Thursday",3:"Monday, Wednesday, Friday",4:"Monday, Tuesday, Thursday, Saturday",5:"Monday, Tuesday, Wednesday, Friday, Saturday",6:"Monday–Saturday",7:"Every day"},
      fr: {1:"Lundi",2:"Lundi, jeudi",3:"Lundi, mercredi, vendredi",4:"Lundi, mardi, jeudi, samedi",5:"Lundi, mardi, mercredi, vendredi, samedi",6:"Lundi–samedi",7:"Tous les jours"},
      ar: {1:"الاثنين",2:"الاثنين، الخميس",3:"الاثنين، الأربعاء، الجمعة",4:"الاثنين، الثلاثاء، الخميس، السبت",5:"الاثنين، الثلاثاء، الأربعاء، الجمعة، السبت",6:"الاثنين–السبت",7:"كل يوم"}
    };
    $("irr-schedule").textContent = patterns[lang][days] + " · " +
      (grossMm / days).toFixed(1) + " mm/" + t("session");
    var advice = method.id === "drip" ? t("irrAdviceDrip")
      : method.id === "sprinkler" ? t("irrAdviceSprinkler") : t("irrAdviceFlood");
    if (region.groundwaterStress >= 75 || region.supplyIndex <= 50) advice += " " + t("irrAdviceDry");
    $("irr-advice").textContent = advice;
  }

  /* ---------- Household saver ---------- */
  function renderHousehold() {
    var people = clamp(Number($("home-people").value) || 0, 0, 20);
    var showers = clamp(Number($("home-showers").value) || 0, 0, 30);
    var laundry = clamp(Number($("home-laundry").value) || 0, 0, 30);
    var garden = clamp(Number($("home-garden").value) || 0, 0, 5000);
    var leak = $("home-leak").checked;

    /* Identical to qatra/household.py ASSUMPTIONS */
    var now = people * 45 + showers * 72 + (laundry * 50) / 7 + garden * 4 + (leak ? 30 : 0);
    var opt = people * 38 + showers * 42 + (laundry * 35) / 7 + garden * 2.5;
    var saved = Math.max(0, now - opt);

    $("home-now").textContent = Math.round(now);
    $("home-opt").textContent = Math.round(opt);
    $("home-saving").textContent = Math.round(saved) + " L";
    $("home-saving-pct").textContent = now > 0 ? Math.round(saved / now * 100) + "%" : "0%";
    $("home-bar-now").style.width = "100%";
    $("home-bar-opt").style.width = (now > 0 ? opt / now * 100 : 0) + "%";
  }

  /* ---------- Language ---------- */
  function applyLanguage(next) {
    lang = next;
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    document.title = lang === "ar" ? "قطرة — توأم ماء تونس الرقمي" : "QATRA — Tunisia Water Twin · قطرة";
    $("lang-en").setAttribute("aria-pressed", String(lang === "en"));
    $("lang-fr").setAttribute("aria-pressed", String(lang === "fr"));
    $("lang-ar").setAttribute("aria-pressed", String(lang === "ar"));
    document.querySelectorAll("[data-map]").forEach(function (el) {
      el.textContent = t(el.getAttribute("data-map"));
    });
    document.querySelectorAll("[data-i18n]").forEach(function (el) {
      el.textContent = t(el.getAttribute("data-i18n"));
    });
    fillSelect($("irr-crop"), D.crops, localName);
    fillSelect($("irr-soil"), D.soils, localName);
    fillSelect($("irr-method"), D.methods, localName);
    fillSelect($("irr-region"), D.regions, function (r) {
      return lang === "ar" ? r.ar : regionName(r) + " · " + r.ar;
    });
    if (!$("irr-region").value) $("irr-region").value = selectedId;
    renderScenario();
    renderRainChart();
    renderIrrigation();
    renderHousehold();
  }

  /* ---------- Wire up ---------- */
  ["in-rain", "in-demand", "in-agri", "in-eff"].forEach(function (id) {
    $(id).addEventListener("input", renderScenario);
  });
  buildMap();
  ["irr-crop", "irr-soil", "irr-region", "irr-area", "irr-method"].forEach(function (id) {
    $(id).addEventListener("input", renderIrrigation);
    $(id).addEventListener("change", renderIrrigation);
  });
  ["home-people", "home-showers", "home-laundry", "home-garden", "home-leak"].forEach(function (id) {
    $(id).addEventListener("input", renderHousehold);
    $(id).addEventListener("change", renderHousehold);
  });
  $("lang-en").addEventListener("click", function () { applyLanguage("en"); });
  $("lang-fr").addEventListener("click", function () { applyLanguage("fr"); });
  $("lang-ar").addEventListener("click", function () { applyLanguage("ar"); });

  /* Defaults: drip irrigation, selected region synced.
     Deep link: #en / #fr / #ar opens that language directly. */
  var startLang = (location.hash || "").replace("#", "").split("/")[0];
  applyLanguage(["en", "fr", "ar"].indexOf(startLang) >= 0 ? startLang : "en");
  $("irr-method").value = "drip";
  $("irr-region").value = selectedId;
  renderIrrigation();
})();
