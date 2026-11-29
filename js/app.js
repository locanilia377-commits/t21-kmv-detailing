/* Страница-шаблон BUSINESS TRACK. Все числа и тексты берутся из data/model.json. */
(function () {
  "use strict";

  const GROUP_LABEL = {
    market: "Рынок и ёмкость",
    funnel: "Воронка",
    channels: "Каналы и цена заявки",
    services: "Услуги",
    costs: "Расходы",
    capacity: "Мощность постов",
    capex: "Стартовые вложения",
    ltv: "Удержание",
    unit: "Экономика заказа",
  };
  const GROUP_NOTE = {
    market: "Доли проникновения — это проценты парка в год: 3 означает 3%. Население можно оставить как есть.",
    funnel: "Доли вводите в процентах: 42 означает 42%.",
    channels: "Доли каналов в процентах. Если сумма не 100%, формулы делят их пропорционально.",
    capacity: "Загрузка — процент доступного времени поста.",
    ltv: "Возвраты — проценты когорты. Коэффициент чека повтора — не процент: 0,6 значит 60% первого чека.",
    costs: "Доли мастера, налога, эквайринга и переделок вводятся в процентах.",
    services: "Доля микса — в процентах. Сумма может быть не 100%: формулы её нормируют. Часы поста ограничивают мощность.",
  };
  const STATUS_LABEL = { fact: "факт", estimate: "оценка", assumption: "допущение", calculation: "расчёт" };
  const HADI_LABEL = {
    segment: "Сегмент",
    change: "Что меняем",
    hypothesis: "Гипотеза",
    action: "Действие",
    data: "Данные",
    metric: "Метрика",
    minimum: "Минимум данных",
    window: "Окно",
    budget: "Бюджет",
    threshold: "Порог успеха",
    stop: "Стоп-критерий",
    power_note: "Мощность выборки",
    decision: "Решение",
    result: "Результат",
  };

  let model, compiled, paramById, formulaById, channelKeys, state, run, baseRun;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  function storageKey() {
    return "business-track:" + ((model.meta && model.meta.id) || "model");
  }

  function sameNum(a, b) {
    if (a === b) return true;
    if (typeof a !== "number" || typeof b !== "number" || !isFinite(a) || !isFinite(b)) return false;
    return Math.abs(a - b) <= 1e-8 * Math.max(1, Math.abs(a), Math.abs(b));
  }

  function normalize(overrides) {
    const out = {};
    Object.keys(overrides || {}).forEach(function (id) {
      const p = paramById[id];
      const v = overrides[id];
      if (!p || typeof v !== "number" || !isFinite(v)) return;
      if (!sameNum(v, p.default)) out[id] = v;
    });
    return out;
  }

  function sameMap(a, b) {
    const ka = Object.keys(a).sort();
    const kb = Object.keys(b).sort();
    if (ka.length !== kb.length) return false;
    for (let i = 0; i < ka.length; i++) {
      if (ka[i] !== kb[i] || !sameNum(a[ka[i]], b[kb[i]])) return false;
    }
    return true;
  }

  function matchScenario(overrides) {
    const norm = normalize(overrides);
    const keys = Object.keys(model.scenarios || {});
    for (let i = 0; i < keys.length; i++) {
      const sc = model.scenarios[keys[i]];
      if (sameMap(norm, normalize(sc.overrides || {}))) return keys[i];
    }
    return "custom";
  }

  function loadState() {
    const q = new URLSearchParams(location.search);
    const fromQ = {};
    let touched = false;
    q.forEach(function (val, key) {
      if (key === "scenario" || key === "v") { touched = true; return; }
      if (!paramById[key]) return;
      const n = T21Format.parseLooseNumber(val);
      if (isFinite(n)) { fromQ[key] = n; touched = true; }
    });
    if (touched) {
      const scenarioParam = q.get("scenario");
      if (!Object.keys(fromQ).length && scenarioParam && model.scenarios[scenarioParam]) {
        return { scenario: scenarioParam, overrides: normalize(model.scenarios[scenarioParam].overrides || {}) };
      }
      const overrides = normalize(fromQ);
      return { scenario: matchScenario(overrides), overrides: overrides };
    }
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey()) || "null");
      if (saved && saved.v === 1 && saved.overrides) {
        const overrides = normalize(saved.overrides);
        return { scenario: matchScenario(overrides), overrides: overrides };
      }
    } catch (e) { /* пустое хранилище */ }
    return { scenario: "base", overrides: {} };
  }

  function persist() {
    state.overrides = normalize(state.overrides);
    state.scenario = matchScenario(state.overrides);
    try {
      localStorage.setItem(storageKey(), JSON.stringify({ v: 1, scenario: state.scenario, overrides: state.overrides }));
    } catch (e) { /* приватный режим */ }
    const q = new URLSearchParams();
    Object.keys(state.overrides).sort().forEach(function (id) {
      q.set(id, T21Format.queryNumber(state.overrides[id]));
    });
    q.set("scenario", state.scenario || "base");
    const qs = q.toString();
    history.replaceState(null, "", location.pathname + (qs ? "?" + qs : "") + (location.hash || ""));
  }

  function valueOf(id) {
    if (Object.prototype.hasOwnProperty.call(state.overrides, id)) return state.overrides[id];
    return paramById[id].default;
  }

  function unitOf(id) {
    if (formulaById[id]) return formulaById[id].unit || "";
    if (paramById[id]) return paramById[id].unit || "";
    return "";
  }

  function externalLinks(url) {
    return String(url || "").split(";").map(function (s) { return s.trim(); }).filter(function (u) {
      return /^https?:\/\//i.test(u);
    }).map(function (u) {
      let host = u;
      try { host = new URL(u).host.replace(/^www\./, ""); } catch (e) { /* оставляем url */ }
      return '<a href="' + esc(u) + '" target="_blank" rel="noopener noreferrer">' + esc(host) + "</a>";
    }).join(" · ");
  }

  function srcRefs(src) {
    const ids = String(src || "").split(/[;,]/).map(function (s) { return s.trim(); }).filter(function (s) {
      return /^S\d+$/.test(s);
    });
    if (!ids.length) return esc(src || "—");
    return ids.map(function (id) { return '<a href="#src-' + id + '">' + id + "</a>"; }).join(" · ");
  }

  function sourceTip(src, note) {
    const ids = String(src || "").split(/[;,]/).map(function (s) { return s.trim(); }).filter(function (s) {
      return /^S\d+$/.test(s);
    });
    let html = "";
    if (!ids.length) html += "<p>Отдельный источник не указан. Это типовое значение модели.</p>";
    ids.forEach(function (id) {
      const s = (model.sources || {})[id];
      if (!s) { html += "<p>" + id + "</p>"; return; }
      html += "<p><b>" + id + "</b> · " + esc(s.grade || "") + "<br>" + esc(s.title || "") + "</p>";
      const links = externalLinks(s.url);
      if (links) html += "<p>" + links + "</p>";
      if (s.note) html += "<p>" + esc(s.note) + "</p>";
    });
    if (note) html += "<p>" + esc(note) + "</p>";
    return html;
  }

  function badge(status, withTip, tipHtml) {
    const label = STATUS_LABEL[status] || status || "—";
    const cls = STATUS_LABEL[status] ? status : "unknown";
    if (!withTip) return '<span class="badge ' + cls + '">' + esc(label) + "</span>";
    return '<span class="tip-wrap"><button type="button" class="badge ' + cls + '" data-tip-btn aria-label="Статус и источник: ' +
      esc(label) + '">' + esc(label) + '</button><span class="tip" role="tooltip">' + tipHtml + "</span></span>";
  }

  function rangeBound(n) {
    return String(Math.round(n * 1e6) / 1e6);
  }

  function inputStep(p, pct, digits) {
    if (pct) return digits >= 3 ? "0.001" : digits >= 2 ? "0.01" : "0.1";
    const vals = [p.default, p.min, p.max].filter(function (v) { return typeof v === "number"; });
    const frac = vals.some(function (v) { return Math.abs(v - Math.round(v)) > 1e-9; });
    if (frac) return "0.1";
    const unit = String(p.unit || "");
    if (unit.indexOf("₽") !== -1 && p.default >= 10000) return "1000";
    if (unit.indexOf("₽") !== -1 && p.default >= 1000) return "100";
    return "1";
  }

  function displayInput(p, actual) {
    if (typeof actual !== "number" || !isFinite(actual)) return "";
    if (T21Format.isPercentParam(p)) {
      const d = T21Format.percentDigits(p);
      return (actual * 100).toFixed(d).replace(".", ",");
    }
    if (Math.abs(actual - Math.round(actual)) < 1e-8) return String(Math.round(actual));
    return String(Math.round(actual * 1e6) / 1e6).replace(".", ",");
  }

  function rangeText(p, pct) {
    if (typeof p.min !== "number" || typeof p.max !== "number") return "не задана";
    if (pct) {
      const d = T21Format.percentDigits(p);
      return T21Format.fmtNum(p.min * 100, d) + "–" + T21Format.fmtNum(p.max * 100, d) + " %";
    }
    return T21Format.formatByUnit(p.min, p.unit) + " – " + T21Format.formatByUnit(p.max, p.unit);
  }

  function fieldHTML(p) {
    const pct = T21Format.isPercentParam(p);
    const digits = pct ? T21Format.percentDigits(p) : 0;
    const hasRange = typeof p.min === "number" && typeof p.max === "number" && p.max > p.min;
    const step = inputStep(p, pct, digits);
    let slider = "";
    if (hasRange) {
      const min = pct ? p.min * 100 : p.min;
      const max = pct ? p.max * 100 : p.max;
      slider = '<input class="slider" type="range" min="' + rangeBound(min) + '" max="' + rangeBound(max) +
        '" step="' + step + '" data-role="range" aria-label="' + esc(p.name) + '">';
    }
    return '<div class="field" data-field="' + p.id + '">' +
      '<div class="field-top"><label for="f-' + p.id + '">' + esc(p.name) + "</label>" +
      badge(p.status, true, sourceTip(p.source, p.note)) +
      '<button type="button" class="reset-one" data-reset="' + p.id + '" hidden>сбросить</button></div>' +
      '<div class="field-control">' + slider +
      '<input id="f-' + p.id + '" class="num-in" type="text" inputmode="decimal" data-role="num" autocomplete="off" spellcheck="false">' +
      '<span class="unit">' + esc(pct ? "%" : (p.unit || "")) + "</span></div>" +
      '<p class="yours" data-role="yours" hidden>ваше значение</p>' +
      '<p class="range-hint" data-role="range-hint" hidden>Вне вилки модели (' + esc(rangeText(p, pct)) + "). Расчёт идёт с введённым числом.</p></div>";
  }

  function fieldsBlock(params, note) {
    if (!params || !params.length) return "";
    return (note ? '<p class="group-note">' + esc(note) + "</p>" : "") + params.map(fieldHTML).join("");
  }

  function legendHTML() {
    const gloss = {
      fact: "есть источник",
      estimate: "ориентир, не замер этой студии",
      assumption: "типовое значение, его заменяют",
      calculation: "считается из других чисел",
    };
    const legend = (model.meta && model.meta.status_legend) || {};
    return '<ul class="legend">' + Object.keys(gloss).map(function (k) {
      return '<li title="' + esc(legend[k] || gloss[k]) + '">' + badge(k, false) + " " + esc(gloss[k]) + "</li>";
    }).join("") + "</ul>";
  }

  function servicesHTML(blocks) {
    if (!blocks.order.length) return "";
    return "<h3>Услуги: цена, материалы, время, микс</h3>" +
      '<p class="group-note">' + esc(GROUP_NOTE.services) + ' Сумма долей: <b data-out="sum_mix" data-fmt="pct1"></b>.</p>' +
      blocks.order.map(function (id, i) {
        const parts = blocks.map[id];
        const title = parts.price ? parts.price.name.replace(/^Цена:\s*/, "") : id;
        const fields = ["price", "mat", "hours", "mix"].map(function (k) { return parts[k]; }).filter(Boolean);
        const priceBit = parts.price ? '<span data-out="' + parts.price.id + '" data-fmt="money0"></span>' : "";
        return '<details class="service"' + (i === 0 ? " open" : "") + "><summary><b>" + esc(title) + "</b><span>" +
          priceBit + "</span></summary><div class=\"service-grid\">" + fields.map(fieldHTML).join("") + "</div></details>";
      }).join("");
  }

  function channelsHTML(keys) {
    if (!keys.length) return "";
    return "<h3>Каналы</h3><p class=\"group-note\">" + esc(GROUP_NOTE.channels) +
      " Конверсия до оплаты в модели одинаковая для всех каналов — это допущение, не замер.</p>" +
      keys.map(function (key) {
        const share = paramById["share_" + key];
        const cpl = paramById["cpl_" + key];
        const name = share.name.replace(/^Доля заявок:\s*/, "");
        return '<div class="channel"><h3>' + esc(name) + "</h3>" + fieldHTML(share) + fieldHTML(cpl) +
          '<p class="channel-live" data-channel="' + key + '"></p></div>';
      }).join("");
  }

  function metricsHTML() {
    const buckets = {};
    const order = [];
    model.formulas.forEach(function (f) {
      if (!buckets[f.group]) { buckets[f.group] = []; order.push(f.group); }
      buckets[f.group].push(f);
    });
    const body = order.map(function (g) {
      return "<h3>" + esc(GROUP_LABEL[g] || g) + "</h3>" + buckets[g].map(function (f) {
        return '<div class="metric-row"><div class="metric-name"><span title="' + esc(f.description || f.expr) + '">' +
          esc(f.name) + "</span>" + badge(f.status || "calculation", false) + '</div><b data-out="' + f.id +
          '" data-unit="' + esc(f.unit || "") + '"></b></div>';
      }).join("");
    }).join("");
    return '<details class="fold"><summary>Все расчётные показатели · ' + model.formulas.length + "</summary>" + body + "</details>";
  }

  function asList(v) {
    if (Array.isArray(v)) return '<ul class="clean">' + v.map(function (i) { return "<li>" + esc(i) + "</li>"; }).join("") + "</ul>";
    if (v == null || v === "") return "";
    return "<p>" + esc(v) + "</p>";
  }

  function navHTML(items) {
    return '<header class="nav"><div class="wrap nav-bar"><a class="brand" href="#top">BUSINESS TRACK <span>калькулятор ниши</span></a>' +
      '<div class="nav-actions"><button type="button" class="btn" id="copy-link">Ссылка</button>' +
      '<button type="button" class="btn" id="reset-all">Сброс</button></div></div>' +
      '<div class="wrap nav-scroll">' + items.map(function (item) {
        return '<a href="#' + item[0] + '">' + esc(item[1]) + "</a>";
      }).join("") + "</div></header>";
  }

  function scenarioButtons(withNote) {
    return '<div class="seg" role="group" aria-label="Сценарий">' +
      Object.keys(model.scenarios).map(function (key) {
        return '<button type="button" data-scenario="' + key + '">' + esc(model.scenarios[key].name) + "</button>";
      }).join("") + "</div>" +
      (withNote ? '<p id="scenario-note" class="small" hidden>Сценарий сброшен: в расчёте ваши цифры, не готовый набор.</p>' : "");
  }

  function heroHTML() {
    const meta = model.meta || {};
    return '<section class="hero" id="top"><div class="hero-grid"><p class="kicker">BUSINESS TRACK</p><h1>Детейлинг, плёнка и тонировка в КМВ</h1>' +
      '<div class="hero-stage" aria-hidden="true"><img src="img/studio-car.svg" alt=""><span class="light-sweep"></span></div>' +
      '<div class="hero-rest"><p class="lede">Калькулятор для студии оклейки, PPF и тонировки. Подставьте свои числа — прибыль, безубыточность и окупаемость пересчитаются сразу.</p>' +
      '<p class="hero-full">' + esc(meta.title || "") + "</p>" +
      '<p class="hero-full">' + esc(meta.region || "") + "</p>" +
      scenarioButtons(true) +
      '<p id="edited-count" class="small muted"></p></div></div>' +
      '<div class="kpis">' +
      '<article class="kpi"><span>Прибыль в месяц</span><b data-out="profit_month" data-fmt="money0" data-sign="profit_month"></b><em>рентабельность <span data-out="net_margin" data-fmt="pct1" data-sign="net_margin"></span></em></article>' +
      '<article class="kpi"><span>Заказы в месяц</span><b data-out="orders" data-fmt="num1"></b><em>мощность <span data-out="orders_capacity" data-fmt="num1"></span></em></article>' +
      '<article class="kpi"><span>Точка безубыточности</span><b data-out="bep_orders" data-fmt="num1"></b><em>заказов · <span data-out="bep_revenue" data-fmt="money0"></span></em></article>' +
      '<article class="kpi"><span>Окупаемость вложений</span><b data-out="payback_months" data-fmt="payback"></b><em>старт <span data-out="capex_total" data-fmt="money0"></span></em></article>' +
      '<article class="kpi"><span>Средний чек</span><b data-out="avg_check" data-fmt="money0"></b><em>вклад <span data-out="cm_pct" data-fmt="pct1"></span></em></article>' +
      '<article class="kpi"><span>LTV / CAC</span><b data-out="ltv_cac" data-fmt="coef"></b><em>CAC <span data-out="cac" data-fmt="money0"></span></em></article>' +
      "</div>" + legendHTML() +
      '<p class="small muted" id="profit-delta"></p>' +
      '<p class="disclaimer">Это типовая модель для разговора с владельцем, не обещание выручки. Числа со статусом «факт» опираются на источник, остальные нужно заменить данными студии.</p></section>';
  }

  function marketHTML(groups) {
    const market = model.market;
    if (!market && !(groups.market && groups.market.length)) return "";
    let html = '<section class="section" id="market"><p class="kicker">01 · Рынок</p><h2>Спрос, цены и конкуренты</h2>' +
      '<p class="prose">Паспорт ниши собран из модели. Живые итоги — из формул: если поменять население или автомобилизацию ниже, парк и ёмкость пересчитаются. Оценки и допущения не являются статистикой отрасли.</p>';
    if (market && market.population) {
      const cities = model.parameters.filter(function (p) { return p.id.indexOf("pop_") === 0 && p.id !== "pop_krai"; });
      html += '<div class="stats">' +
        '<div class="stat"><span>Население 7 городов</span><b data-out="pop_kmv" data-fmt="num0"></b></div>' +
        '<div class="stat"><span>Доля края</span><b data-out="kmv_pop_share" data-fmt="pct1"></b></div>' +
        '<div class="stat"><span>Легковых, оценка</span><b data-out="cars_kmv" data-fmt="num0"></b></div>' +
        '<div class="stat"><span>Ёмкость, заказов/мес</span><b data-out="tam_orders_month" data-fmt="num0"></b></div></div>';
      html += '<ul class="clean">' + cities.map(function (p) {
        return "<li>" + esc(p.name) + ' — <b data-out="' + p.id + '" data-fmt="num0"></b></li>';
      }).join("") + "</ul>";
      const adj = market.population.adjacent_not_included || {};
      const adjKeys = Object.keys(adj);
      if (adjKeys.length) {
        html += '<p class="small muted">Рядом, но не в сумме семи городов: ' + adjKeys.map(function (name) {
          return esc(name) + " " + T21Format.fmtNum(adj[name], 0);
        }).join(", ") + " чел.</p>";
      }
      if (market.fleet && market.fleet.note) html += '<p class="small muted">' + esc(market.fleet.note) + " Источник парка: " + srcRefs("S02") + ".</p>";
    }
    if (market && market.new_cars) {
      const brands = market.new_cars.brands_krai_2025 || {};
      html += "<h3>Новые машины и туристы</h3><p>Новых легковых на КМВ, оценка пропорцией к краю: <b data-out=\"new_cars_kmv_year\" data-fmt=\"num0\"></b> в год, из них не-Lada <b data-out=\"new_cars_foreign_kmv_year\" data-fmt=\"num0\"></b>. " +
        srcRefs(market.new_cars.source) + ".</p>";
      const bkeys = Object.keys(brands);
      if (bkeys.length) {
        html += '<p class="small">Регистрации по краю, шт.: ' + bkeys.map(function (name) {
          return esc(name) + " " + T21Format.fmtNum(brands[name], 0);
        }).join(" · ") + ". Люкс в СКФО за 9 месяцев: " + esc(market.new_cars.luxury_skfo_9m_2025) + ".</p>";
      }
    }
    if (market && market.tourism) {
      html += "<p>Турпоток КМВ <b data-out=\"tourists_kmv_year\" data-fmt=\"num0\"></b> чел. за год, аэропорт Минвод <b data-out=\"airport_pax_year\" data-fmt=\"num0\"></b>. Загрузка размещения: " +
        esc(market.tourism.occupancy || "") + ". " + esc(market.tourism.note || "") + " " + srcRefs(market.tourism.source) + ".</p>";
    }
    if (model.seasonality && model.seasonality.months) {
      html += "<h3>Сезонность спроса</h3><p class=\"small muted\">" + esc(model.seasonality.basis || "") + "</p>" +
        '<div class="season" id="season-chart" aria-label="Индекс сезонности по месяцам"></div>' +
        '<p class="small muted">Высота столбца — индекс к среднему месяцу (1,00). Подсказка на столбце показывает, сколько было бы заявок, если текущее число — средний месяц. Это иллюстрация, отдельной формулы сезонности в модели нет.</p>';
    }
    if (market && market.wordstat && market.wordstat.items) {
      const est = {};
      (market.wordstat.kmv_estimates || []).forEach(function (row) { est[row.q] = row.kmv_est; });
      html += "<h3>Спрос в поиске</h3><p class=\"small muted\">" + esc(market.wordstat.kmv_estimate_method || "") + "</p>" +
        '<p class="small muted">Таблицу можно листать вбок.</p><div class="table-wrap"><table><thead><tr><th>Запрос</th><th class="num">РФ, показов</th><th class="num">Оценка КМВ</th><th>Когда</th><th>Источник</th></tr></thead><tbody>' +
        market.wordstat.items.map(function (it) {
          return "<tr><td>" + esc(it.q) + '</td><td class="num">' + T21Format.fmtNum(it.v, 0) + '</td><td class="num">' +
            (est[it.q] != null ? T21Format.fmtNum(est[it.q], 0) : "—") + "</td><td>" + esc(it.when || "") + " · " + esc(it.geo || "") +
            "</td><td>" + srcRefs(it.src) + " " + badge(it.status, false) + "</td></tr>";
        }).join("") + "</tbody></table></div>";
    }
    if (market && market.price_benchmarks) {
      html += "<h3>Типовые цены</h3><p class=\"small\">«Типовая» — ориентир дефолта калькулятора. Низ и верх — вилка ползунка, не обещание чека.</p>" +
        '<div class="table-wrap"><table><thead><tr><th>Услуга</th><th class="num">Низ</th><th class="num">Типовая</th><th class="num">Верх</th><th>Статус</th></tr></thead><tbody>' +
        market.price_benchmarks.map(function (row) {
          const span = (typeof row.hi === "number" && typeof row.lo === "number" && row.hi > row.lo && typeof row.typ === "number")
            ? Math.max(0, Math.min(100, (row.typ - row.lo) / (row.hi - row.lo) * 100)) : null;
          const bar = span == null ? "" : '<div class="rangebar" title="типовая внутри вилки"><i style="left:' + span + '%"></i></div>';
          return "<tr><td>" + esc(row.svc) + "<div class=\"src-note\">" + esc(row.basis || "") + " " + srcRefs(row.src) + "</div>" + bar +
            '</td><td class="num">' + T21Format.fmtNum(row.lo, 0) + '</td><td class="num"><b>' + T21Format.fmtNum(row.typ, 0) +
            '</b></td><td class="num">' + T21Format.fmtNum(row.hi, 0) + "</td><td>" + badge(row.status, false) + "</td></tr>";
        }).join("") + "</tbody></table></div>";
    }
    if (market && market.competitors) {
      html += "<h3>Конкуренты</h3><p class=\"small muted\">Дата чтения карточек: " + esc(market.access_date || (model.meta && model.meta.date) || "") +
        ". Цены — публичные «от», реальный чек обычно выше.</p>" +
        '<input id="comp-filter" class="filter" type="search" placeholder="Город или название студии" aria-label="Фильтр конкурентов">' +
        '<div class="comp-grid cards">' + market.competitors.map(function (c) {
          const blob = (c.n + " " + c.city + " " + (c.addr || "") + " " + (c.svc || "")).toLowerCase();
          return '<article class="comp" data-comp="' + esc(blob) + '"><h3>' + esc(c.n) + "</h3><p class=\"tag\">" +
            esc(c.city || "") + (c.addr ? " · " + esc(c.addr) : "") + "</p><p>" + esc(c.svc || "") + "</p><p>" +
            esc(c.price || "Цены не опубликованы") + "</p><p class=\"small\">" + esc(c.rating || "Рейтинг не найден") +
            "<br>" + srcRefs(c.src) + (c.note ? "<br>" + esc(c.note) : "") + "</p></article>";
        }).join("") + "</div>";
      if (market.competitor_insight) {
        html += '<ul class="clean">' + market.competitor_insight.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul>";
      }
    }
    if (model.legal_notes && model.legal_notes.length) {
      html += "<h3>Что влияет на предложение</h3><ul class=\"clean\">" + model.legal_notes.map(function (t) {
        return "<li>" + esc(t) + "</li>";
      }).join("") + "</ul>";
    }
    const marketOpen = (groups.market || []).some(function (p) { return Object.prototype.hasOwnProperty.call(state.overrides, p.id); });
    if (groups.market && groups.market.length) {
      html += '<details class="fold"' + (marketOpen ? " open" : "") + "><summary>Подставить свои цифры рынка</summary>" +
        fieldsBlock(groups.market, GROUP_NOTE.market) + "</details>";
    }
    html += "</section>";
    return html;
  }

  function segmentsHTML() {
    if (!model.segments || !model.segments.length) return "";
    return '<section class="section" id="segments"><p class="kicker">02 · Клиент</p><h2>Сегменты и работа, которую они нанимают</h2>' +
      '<p class="prose">Интервью не проводились: это гипотезы поведения, их нужно заменить словами клиентов студии.</p>' +
      '<div class="cards cols-2">' + model.segments.map(function (s) {
        return '<article class="card"><p class="tag">' + esc(s.id) + " · " + esc(s.type || "") + "</p><h3>" + esc(s.name) + "</h3>" +
          badge(s.status, false) + '<blockquote class="quote">' + esc(s.jtbd || "") + "</blockquote>" +
          "<p class=\"small\"><b>Размер.</b> " + esc(s.size || "") + "</p>" +
          "<p><b>Боли</b></p>" + asList(s.pains) + "<p><b>Выгоды</b></p>" + asList(s.gains) +
          "<p><b>Триггеры</b></p>" + asList(s.triggers) +
          "<p class=\"small\"><b>Альтернатива.</b> " + esc(s.alternative || "") + "</p></article>";
      }).join("") + "</div></section>";
  }

  function canvasHTML() {
    const bmc = model.business_model_canvas;
    const vpc = model.value_proposition_canvas;
    if (!bmc && !vpc) return "";
    let html = '<section class="section" id="canvas"><p class="kicker">03 · Остервальдер</p><h2>Канва модели и ценностное предложение</h2>';
    if (bmc) {
      const order = ["partners", "activities", "resources", "value", "relationships", "channels", "segments", "costs", "revenue"];
      html += '<div class="bmc">' + order.filter(function (key) { return bmc[key]; }).map(function (key) {
        const b = bmc[key];
        return '<article class="block ' + key + '"><h3>' + esc(b.title || key) + "</h3><p>" + esc(b.content || "") + "</p>" +
          (b.metric ? '<p class="metric"><b>Метрика.</b> ' + esc(b.metric) + "</p>" : "") +
          "<p>" + badge(b.status, false) + "</p>" +
          (b.next ? '<p class="small muted"><b>Дальше.</b> ' + esc(b.next) + "</p>" : "") + "</article>";
      }).join("") + "</div>";
    }
    if (vpc) {
      html += "<h3 style=\"margin-top:22px\">Ценностное предложение</h3><p class=\"small muted\">" + esc(vpc.segment || "") + "</p>" +
        '<div class="vpc"><article class="card"><h3>Клиент</h3><p><b>Задачи</b></p>' + asList(vpc.customer_jobs) +
        "<p><b>Боли</b></p>" + asList(vpc.pains) + "<p><b>Выгоды</b></p>" + asList(vpc.gains) + "</article>" +
        '<article class="card"><h3>Предложение</h3><p><b>Продукты</b></p>' + asList(vpc.products) +
        "<p><b>Как снимаем боль</b></p>" + asList(vpc.pain_relievers) + "<p><b>Как создаём выгоду</b></p>" + asList(vpc.gain_creators) +
        "</article></div>";
      if (vpc.unfair_advantage_draft) html += '<p class="disclaimer"><b>Нечестное преимущество, черновик.</b> ' + esc(vpc.unfair_advantage_draft) + "</p>";
    }
    html += "</section>";
    return html;
  }

  function haninSection() {
    const hanin = model.hanin_table;
    if (!hanin || !hanin.rows) return "";
    return '<section class="section" id="hanin"><p class="kicker">Ханин</p><h2>Метрики, которые двигают прибыль</h2><p class="small muted">' +
      esc(hanin.base_state || "") +
      " Вклад в таблице — иллюстрация опубликованного базового состояния, не живой пересчёт. Живые цифры — в панели экономики.</p>" +
      '<div class="table-wrap"><table><thead><tr>' +
      ["Метрика", "База", "Цель", "Изменение", "Вклад, ₽/мес", "Источник", "Владелец"].map(function (h) {
        return "<th>" + esc(h) + "</th>";
      }).join("") + "</tr></thead><tbody>" + hanin.rows.map(function (row) {
        const contrib = typeof row.contribution_rub_month === "number" ? T21Format.formatValue(row.contribution_rub_month, "signedMoney") : esc(row.contribution_rub_month);
        return "<tr><td>" + esc(row.metric) + '<div class="src-note">' + esc(row.note || "") + "</div></td><td>" + esc(row.base) +
          "</td><td>" + esc(row.target) + "</td><td>" + esc(row.change) + "</td><td class=\"num\">" + contrib + "</td><td>" +
          esc(row.source || "") + "</td><td>" + esc(row.owner || "") + "</td></tr>";
      }).join("") + "</tbody></table></div></section>";
  }

  function scenariosSection() {
    if (!model.scenarios) return "";
    const cards = Object.keys(model.scenarios).map(function (key) {
      const sc = model.scenarios[key];
      return '<article class="card"><p class="tag">' + esc(key) + "</p><h3>" + esc(sc.name) + "</h3>" +
        '<button type="button" class="btn" data-scenario="' + key + '">Показать ' + esc(sc.name) + "</button></article>";
    }).join("");
    return '<section class="section" id="scenarios"><p class="kicker">Сценарии</p><h2>Консервативный, базовый, сильный</h2>' +
      '<p class="prose">Три готовых набора типовых значений. Любая правка после этого становится вашими цифрами.</p>' +
      '<div class="cards cols-2">' + cards + "</div></section>";
  }

  function economicsHTML(groups, blocks) {
    const rest = Object.keys(groups).filter(function (g) {
      return ["market", "funnel", "channels", "ltv", "capacity", "costs", "capex", "services"].indexOf(g) === -1;
    });
    return '<section class="section" id="economics"><p class="kicker">04 · Экономика</p><h2>Юнит-экономика и мощность</h2>' +
      '<p class="prose">Каждое поле — параметр модели. Серый статус говорит, факт это, оценка или допущение: нажмите бейдж, чтобы увидеть источник. Изменённое число помечается как «ваше значение».</p>' +
      '<div class="econ-layout"><div>' +
      "<h3>Мощность</h3>" + fieldsBlock(groups.capacity, GROUP_NOTE.capacity) +
      (blocks.priceIndex ? "<h3>Индекс цен на все услуги</h3>" + fieldsBlock([blocks.priceIndex], "1 — типовые цены всех услуг. 1,1 означает плюс 10% к чеку. Цену отдельной услуги можно задать ниже.") : "") +
      servicesHTML(blocks) +
      (groups.services && groups.services.length ? fieldsBlock(groups.services, "") : "") +
      "<h3>Расходы</h3>" + fieldsBlock(groups.costs, GROUP_NOTE.costs) +
      "<h3>Стартовые вложения</h3>" + fieldsBlock(groups.capex, "Срок амортизации и резерв меняют окупаемость, но не кассу месяца напрямую — смотрите денежный результат рядом с прибылью.") +
      rest.map(function (g) { return "<h3>" + esc(GROUP_LABEL[g] || g) + "</h3>" + fieldsBlock(groups[g], ""); }).join("") +
      metricsHTML() +
      '</div><aside class="results" id="results"><h3>Итог месяца</h3><p class="muted small" id="scenario-label"></p>' +
      '<div class="result-hero"><span class="muted small">Чистая прибыль</span><b data-out="profit_month" data-fmt="money0" data-sign="profit_month"></b>' +
      '<span class="small">Деньгами <span data-out="cash_profit_month" data-fmt="money0" data-sign="cash_profit_month"></span></span></div>' +
      '<p class="warn" id="cap-warn" hidden></p><div id="gauge"></div>' +
      resultRow("Выручка", "revenue", "money0") +
      resultRow("Средний чек", "avg_check", "money0") +
      resultRow("Вклад на заказ", "cm_order", "money0") +
      resultRow("Маржа вклада", "cm_pct", "pct1") +
      resultRow("Заказов", "orders", "num1") +
      resultRow("Загрузка постов", "load_pct", "pct1") +
      resultRow("Безубыточность, заказов", "bep_orders", "num1") +
      resultRow("Безубыточность по деньгам, заказов", "bep_orders_cash", "num1") +
      resultRow("Выручка безубыточности", "bep_revenue", "money0") +
      resultRow("Заявок до безубыточности", "bep_leads", "num1") +
      resultRow("Безубыточность / мощность", "bep_vs_capacity", "pct1") +
      resultRow("CAC переменный", "cac", "money0") +
      resultRow("CAC полный", "cac_full", "money0") +
      resultRow("LTV по вкладу", "ltv_margin", "money0") +
      resultRow("LTV / CAC", "ltv_cac", "coef") +
      resultRow("Окупаемость", "payback_months", "payback") +
      resultRow("Стартовые вложения", "capex_total", "money0") +
      resultRow("Доля ёмкости рынка", "market_share_needed", "pct1") +
      '<p class="muted small">Прибыль — после налога и амортизации. Денежный результат амортизацию не вычитает. «Не определено» значит, что формула упёрлась в деление на ноль.</p></aside></div></section>';
  }

  function resultRow(label, id, fmt) {
    const sign = (id === "profit_month" || id === "cash_profit_month" || id === "net_margin") ? ' data-sign="' + id + '"' : "";
    return '<div class="result-row"><span>' + esc(label) + '</span><b data-out="' + id + '" data-fmt="' + fmt + '"' + sign + "></b></div>";
  }

  function funnelHTML(groups) {
    const funnel = model.funnel || {};
    let stages = "";
    if (funnel.stages) {
      stages = "<h3>AAARRR</h3><p class=\"small muted\">" + esc(funnel.window || "") + "</p><ol class=\"clean\">" +
        funnel.stages.map(function (s) {
          return "<li><b>" + esc(s.stage) + "</b> — " + esc(s.event || "") + "<br><span class=\"small muted\">" +
            esc(s.numerator || "") + " / " + esc(s.denominator || "") + " · " + esc(s.status || "") + ". " + esc(s.note || "") + "</span></li>";
        }).join("") + "</ol>";
    }
    let cohort = "";
    if (funnel.cohort_map && funnel.cohort_map.cohorts) {
      const ids = ["ret_y1", "ret_y2", "ret_y3"];
      cohort = "<h3>Когорты</h3><div class=\"stats\">" + funnel.cohort_map.cohorts.map(function (c, i) {
        const id = ids[i];
        const value = id && paramById[id] ? '<b data-out="' + id + '" data-fmt="pct1"></b>' : "<b>" + T21Format.formatValue(c.retention, "pct1") + "</b>";
        return '<div class="stat"><span>' + esc(c.age) + "</span>" + value + "</div>";
      }).join("") + "</div><p class=\"small muted\">" + esc(funnel.cohort_map.note || "") + "</p>";
    }
    return '<section class="section" id="funnel"><p class="kicker">05 · Воронка</p><h2>AAARRR, CAC и удержание</h2>' +
      '<p class="prose">Ниже та же модель, что в экономике: заявка превращается в клиента, повторные заказы увеличивают спрос, мощность постов его обрезает.</p>' +
      '<ol class="flow" id="flow">' +
      '<li><span class="muted small">Заявки в месяц</span><br><b data-out="leads_month" data-fmt="num1"></b></li>' +
      '<li><span class="muted small">Доходят до оплаты</span><br><b data-out="conv_lead_paid" data-fmt="pct1"></b></li>' +
      '<li id="flow-demand"><span class="muted small">Спрос, заказов</span><br><b data-out="orders_demand" data-fmt="num1"></b></li>' +
      '<li id="flow-cap"><span class="muted small">Мощность, заказов</span><br><b data-out="orders_capacity" data-fmt="num1"></b></li>' +
      "</ol><p>В месяц берётся меньшее из спроса и мощности: <b data-out=\"orders\" data-fmt=\"num1\"></b> заказов. Выручка <b data-out=\"revenue\" data-fmt=\"money0\"></b>.</p>" +
      "<h3>Входы воронки</h3>" + fieldsBlock(groups.funnel, GROUP_NOTE.funnel) +
      channelsHTML(channelKeys) +
      "<h3>Повторные покупки</h3>" + fieldsBlock(groups.ltv, GROUP_NOTE.ltv) +
      cohort + stages +
      (funnel.cac_ltv && funnel.cac_ltv.note ? '<p class="small muted">' + esc(funnel.cac_ltv.note) + "</p>" : "") +
      "</section>";
  }

  function sensitivityHTML() {
    if (!model.sensitivity || !model.sensitivity.items) return "";
    return '<section class="section" id="sensitivity"><p class="kicker">06 · Чувствительность</p><h2>Что сдвинет прибыль на 10%</h2>' +
      '<p class="prose">' + esc(model.sensitivity.note || "") + " График считается заново от текущих цифр, не из застывшей таблицы.</p>" +
      '<div class="highlights" id="highlights"></div><div id="tornado"></div>' +
      '<p class="small muted">Слева — прибыль, если уменьшить параметр на 10% от текущего. Справа — если увеличить на 10%. Для доли 42% это 37,8% и 46,2%, не плюс-минус 10 процентных пунктов. Потолок формулы не обрезает.</p></section>';
  }

  function bottleneckHTML() {
    if (!(model.bottlenecks && model.bottlenecks.length) && !(model.hypotheses && model.hypotheses.length)) return "";
    let html = '<section class="section" id="bottleneck"><p class="kicker">07 · Узкое место</p><h2>Где модель упирается</h2>';
    if (model.main_bottleneck) html += "<p class=\"prose\"><b>Гипотеза ниши.</b> " + esc(model.main_bottleneck) + "</p>";
    html += '<p class="disclaimer" id="bn-verdict"></p>';
    if (model.bottlenecks) {
      html += '<div class="cards bn-grid">' + model.bottlenecks.map(function (b) {
        return '<article class="bn" data-bn="' + esc(b.id) + '"><p class="tag">' + esc(b.id) + "</p><h3>" + esc(b.name) + "</h3>" +
          badge(b.status, false) + "<p>" + esc(b.evidence || "") + "</p><p class=\"small muted\">" + esc(b.proof || "") + "</p></article>";
      }).join("") + "</div>";
    }
    if (model.hypotheses && model.hypotheses.length) {
      const priority = (model.hadi_card && model.hadi_card.id) || "";
      const sorted = model.hypotheses.slice().sort(function (a, b) { return (b.ice_product || 0) - (a.ice_product || 0); });
      html += "<h3>До трёх гипотез по ICE</h3><div class=\"cards hyp-grid\">" + sorted.map(function (h) {
        const pri = h.id === priority;
        return '<article class="hyp' + (pri ? " is-priority" : "") + '"><p class="tag">' + esc(h.id) + " · " + esc(h.type || "") +
          (pri ? " · приоритет" : "") + "</p><h3>" + esc(h.hyp) + "</h3><p class=\"small\">" + esc(h.stage || "") + "</p>" +
          '<div class="ice">' + ice("Impact", h.I) + ice("Confidence", h.C) + ice("Ease", h.E) + "</div>" +
          "<p class=\"small\">Произведение " + esc(h.ice_product) + " · среднее " + esc(h.ice_mean) + "</p>" +
          "<p class=\"small\"><b>I.</b> " + esc(h.why_I || "") + "</p><p class=\"small\"><b>C.</b> " + esc(h.why_C || "") +
          "</p><p class=\"small\"><b>E.</b> " + esc(h.why_E || "") + "</p></article>";
      }).join("") + "</div>";
    }
    if (model.hadi_card) {
      const card = model.hadi_card;
      html += '<article class="hadi"><p class="kicker">HADI · ' + esc(card.id || "") + "</p><h3>Карточка приоритетной гипотезы</h3><dl>" +
        Object.keys(HADI_LABEL).map(function (key) {
          if (!card[key]) return "";
          return "<dt>" + esc(HADI_LABEL[key]) + "</dt><dd>" + esc(card[key]) + "</dd>";
        }).join("") + "</dl></article>";
    }
    html += "</section>";
    return html;
  }

  function publicImportant(list) {
    return (list || []).filter(function (t) {
      return !/зацепить|Авитейл|не отправлял|не публиковал|деньги не трат|model\.json/i.test(String(t));
    });
  }

  function ice(label, score) {
    const n = typeof score === "number" ? score : 0;
    const w = Math.max(0, Math.min(100, n / 10 * 100));
    return "<div><span class=\"small\">" + esc(label) + "</span><strong>" + esc(n) + '</strong><i style="--w:' + w + '%"></i></div>';
  }

  function leadSection() {
    if (!model.lead_magnet) return "";
    const opt = (model.lead_magnet.options || []).filter(function (o) { return o.id === model.lead_magnet.recommended; })[0];
    return '<section class="section" id="lead"><p class="kicker">08 · Расчёт заявок</p><h2>Сколько заявок теряется до оплаты</h2>' +
      (opt ? "<p class=\"prose\">" + esc(opt.hook || "") + "</p>" : "") +
      '<div id="lead-mount"></div><p class="small"><a href="lead.html">Отдельная короткая страница расчёта</a> — её можно отправить без остальной модели.</p></section>';
  }

  function ctaHTML() {
    const gaps = model.gaps || [];
    const important = (model.meta && model.meta.important) || [];
    return '<section class="section" id="cta"><p class="kicker">09 · Дальше</p><h2>Разобрать цифры на вашей студии</h2>' +
      '<p class="prose">Калькулятор показывает, как устроена типовая студия. Дальше можно подставить факты вашей студии и выбрать одну гипотезу на ближайший шаг.</p>' +
      '<button type="button" class="btn-cta" disabled>Оставить заявку — контакт будет здесь</button>' +
      '<p class="placeholder">Телефон и мессенджер пока не указаны.</p>' +
      '<div class="disclaimer"><b>Оговорка.</b><ul class="clean">' + publicImportant(important).map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") +
      "</ul><p>Расчёт не гарантирует прибыль, окупаемость и количество заявок.</p></div>" +
      (gaps.length ? "<h3>Чего в данных нет</h3><ul class=\"clean\">" + gaps.map(function (g) { return "<li>" + esc(g) + "</li>"; }).join("") + "</ul>" : "") +
      "</section>";
  }

  function sourcesHTML() {
    const sources = model.sources || {};
    const ids = Object.keys(sources);
    if (!ids.length) return "";
    const grades = (model.meta && model.meta.source_grade_legend) || {};
    return '<section class="section" id="sources"><p class="kicker">10 · Источники</p><h2>Откуда числа</h2>' +
      '<ul class="grades">' + Object.keys(grades).map(function (g) {
        return '<li><span class="grade ' + esc(g) + '">' + esc(g) + "</span> " + esc(grades[g]) + "</li>";
      }).join("") + "</ul><ol class=\"sources\">" + ids.map(function (id) {
        const s = sources[id];
        return '<li id="src-' + id + '"><span class="grade ' + esc(s.grade || "") + '">' + esc(s.grade || "·") + "</span><div><b>" +
          id + ".</b> " + esc(s.title || "") + '<div class="src-links">' + externalLinks(s.url) + "</div>" +
          (s.note ? '<p class="src-note">' + esc(s.note) + "</p>" : "") + "</div></li>";
      }).join("") + "</ol></section>";
  }

  function footerHTML() {
    const meta = model.meta || {};
    return '<footer class="footer">BUSINESS TRACK · ' + esc(meta.date || "") +
      "<br>Период по умолчанию: " + esc(meta.period || "") +
      ". Свои цифры хранятся в браузере и в ссылке.</footer>";
  }

  function dockHTML() {
    return '<div class="dock"><div><span class="k">Прибыль</span><b data-out="profit_month" data-fmt="money0" data-sign="profit_month"></b></div>' +
      '<div><span class="k">Заказы</span><b data-out="orders" data-fmt="num1"></b></div><a href="#results">Итог</a></div>';
  }

  function render(groups, blocks) {
    const sections = [
      ["top", "Сводка", heroHTML()],
      ["economics", "Экономика", economicsHTML(groups, blocks)],
      ["funnel", "Воронка", funnelHTML(groups)],
      ["canvas", "Канва", canvasHTML()],
      ["hanin", "Ханин", haninSection()],
      ["sensitivity", "Чувствительность", sensitivityHTML()],
      ["scenarios", "Сценарии", scenariosSection()],
      ["bottleneck", "Узкое место", bottleneckHTML()],
      ["market", "Рынок", marketHTML(groups)],
      ["segments", "Клиенты", segmentsHTML()],
      ["lead", "Заявки", leadSection()],
      ["cta", "Дальше", ctaHTML()],
      ["sources", "Источники", sourcesHTML()],
    ].filter(function (s) { return s[2]; });
    document.title = ((model.meta && model.meta.title) || "Калькулятор ниши") + " · BUSINESS TRACK";
    document.getElementById("app").innerHTML = navHTML(sections.map(function (s) { return [s[0], s[1]]; })) +
      '<main class="page"><div class="wrap">' + sections.map(function (s) { return s[2]; }).join("") + footerHTML() +
      "</div></main>" + dockHTML();
  }

  function syncControl(id, source) {
    const p = paramById[id];
    const field = document.querySelector('[data-field="' + id + '"]');
    if (!p || !field) return;
    const actual = valueOf(id);
    const num = field.querySelector("[data-role=num]");
    const range = field.querySelector("[data-role=range]");
    if (num && source !== "num" && document.activeElement !== num) num.value = displayInput(p, actual);
    if (range && source !== "range") {
      const shown = T21Format.isPercentParam(p) ? actual * 100 : actual;
      range.value = String(shown);
    }
    const yours = Object.prototype.hasOwnProperty.call(state.overrides, id);
    field.classList.toggle("is-yours", yours);
    const yoursEl = field.querySelector("[data-role=yours]");
    if (yoursEl) yoursEl.hidden = !yours;
    const reset = field.querySelector("[data-reset]");
    if (reset) reset.hidden = !yours;
    const hint = field.querySelector("[data-role=range-hint]");
    const outside = (typeof p.min === "number" && actual < p.min - 1e-9) || (typeof p.max === "number" && actual > p.max + 1e-9);
    if (hint) hint.hidden = !outside;
  }

  function syncAll() {
    model.parameters.forEach(function (p) { syncControl(p.id, null); });
  }

  function breakEvenUnreachable() {
    const cm = run.env.cm_after_all_var;
    return typeof cm !== "number" || !isFinite(cm) || cm <= 0;
  }

  function paintOut() {
    document.querySelectorAll("[data-counting]").forEach(function (el) { delete el.dataset.counting; });
    const env = run.env;
    const hideBreakEven = breakEvenUnreachable();
    const breakEvenIds = { bep_orders: 1, bep_orders_cash: 1, bep_revenue: 1, bep_leads: 1, bep_vs_capacity: 1 };
    document.querySelectorAll("[data-out]").forEach(function (el) {
      const id = el.dataset.out;
      if (!id) return;
      const v = env[id];
      if (hideBreakEven && breakEvenIds[id]) el.textContent = "недостижима";
      else el.textContent = T21Format.formatValue(v, el.dataset.fmt || "", el.dataset.unit || unitOf(id));
      if (el.hasAttribute("data-sign")) {
        el.classList.toggle("neg", typeof v === "number" && v < 0);
        el.classList.toggle("pos", typeof v === "number" && v > 0 && !(hideBreakEven && breakEvenIds[id]));
      }
    });
  }

  function paintScenario() {
    document.querySelectorAll("[data-scenario]").forEach(function (btn) {
      btn.setAttribute("aria-pressed", btn.dataset.scenario === state.scenario ? "true" : "false");
    });
    const note = document.getElementById("scenario-note");
    if (note) note.hidden = state.scenario !== "custom";
    const label = document.getElementById("scenario-label");
    if (label) {
      label.textContent = state.scenario === "custom" || !model.scenarios[state.scenario]
        ? "Сейчас в расчёте ваши цифры"
        : "Сценарий: " + model.scenarios[state.scenario].name;
    }
    const edited = document.getElementById("edited-count");
    if (edited) {
      const n = Object.keys(state.overrides).length;
      edited.textContent = n
        ? "Ваших значений: " + n + ". Они помечены и сохраняются в этом браузере."
        : "Пока стоят типовые значения модели. Любое поле можно заменить.";
    }
  }

  function paintGauge() {
    const box = document.getElementById("gauge");
    if (!box) return;
    const env = run.env;
    const bepValue = breakEvenUnreachable() ? null : env.bep_orders;
    const rows = [
      ["Спрос", env.orders_demand, "g-demand"],
      ["Мощность", env.orders_capacity, "g-cap"],
      ["Факт", env.orders, "g-fact"],
      ["Безуб.", bepValue, "g-bep"],
    ];
    const nums = rows.map(function (r) { return r[1]; }).filter(function (v) { return typeof v === "number" && isFinite(v); });
    if (!nums.length) {
      box.innerHTML = '<p class="muted small">Шкала недоступна: проверьте часы заказа и число постов.</p>';
      return;
    }
    const max = Math.max.apply(null, nums) * 1.08;
    box.innerHTML = rows.map(function (r) {
      const v = r[1];
      const ok = typeof v === "number" && isFinite(v);
      const w = ok && v > 0 ? Math.max(0, Math.min(100, v / max * 100)) : 0;
      const label = r[0] === "Безуб." && breakEvenUnreachable() ? "недостижима" : (ok ? T21Format.formatValue(v, "num1") : "—");
      return '<div class="g-row"><span>' + r[0] + '</span><div class="g-track"><i class="' + r[2] + '" style="width:' + w +
        '%"></i></div><b>' + label + "</b></div>";
    }).join("") + '<p class="muted small">Безуб. — заказов до нуля прибыли. Факт — меньшее из спроса и мощности.</p>';
  }

  function paintChannels() {
    const env = run.env;
    channelKeys.forEach(function (key) {
      const el = document.querySelector('[data-channel="' + key + '"]');
      if (!el) return;
      const share = env["share_" + key];
      const cpl = env["cpl_" + key];
      if (!env.share_sum || share === null || cpl === null) {
        el.textContent = "Сумма долей каналов нулевая — раскладка не определена.";
        return;
      }
      const norm = share / env.share_sum;
      const leads = env.leads_month * norm;
      const spend = leads * cpl;
      const clients = env.conv_lead_paid === null ? null : leads * env.conv_lead_paid;
      el.textContent = "В расчёте " + T21Format.formatValue(norm, "pct1") + " · " + T21Format.formatValue(leads, "num1") +
        " заявок · " + T21Format.formatValue(spend, "money0") +
        (clients === null ? "" : " · " + T21Format.formatValue(clients, "num1") + " новых клиентов");
    });
  }

  function shiftedProfit(id, factor) {
    const cur = run.inputs[id];
    if (typeof cur !== "number" || !isFinite(cur)) return null;
    const overrides = Object.assign({}, state.overrides);
    overrides[id] = cur * factor;
    const next = T21Engine.compute(model, overrides, compiled);
    return next.results.profit_month;
  }

  function deltaRows() {
    const base = run.results.profit_month;
    const items = (model.sensitivity && model.sensitivity.items) || [];
    return items.map(function (item) {
      const plus = shiftedProfit(item.param, 1.1);
      const minus = shiftedProfit(item.param, 0.9);
      return {
        param: item.param,
        label: item.label,
        plus: plus === null || base === null ? null : plus - base,
        minus: minus === null || base === null ? null : minus - base,
      };
    });
  }

  function paintSensitivity(rows) {
    const highlights = document.getElementById("highlights");
    const tornado = document.getElementById("tornado");
    if (!highlights || !tornado) return;
    const want = [
      ["price_index", "Цена +10%"],
      ["leads_month", "Заявки +10%"],
      ["conv_lead_booking", "Конверсия заявка→запись +10%"],
    ];
    highlights.innerHTML = want.map(function (pair) {
      const row = rows.filter(function (r) { return r.param === pair[0]; })[0];
      const delta = row ? row.plus : null;
      const cls = typeof delta === "number" && delta < 0 ? "neg" : "pos";
      return '<article class="highlight"><span class="small muted">' + esc(pair[1]) + "</span><b class=\"" + cls + "\">" +
        T21Format.formatValue(delta, "signedMoney") + "</b><span class=\"small muted\">к прибыли месяца</span></article>";
    }).join("");
    const maxAbs = rows.reduce(function (m, r) {
      return Math.max(m, Math.abs(r.plus || 0), Math.abs(r.minus || 0));
    }, 1);
    const sorted = rows.slice().sort(function (a, b) {
      return Math.max(Math.abs(b.plus || 0), Math.abs(b.minus || 0)) - Math.max(Math.abs(a.plus || 0), Math.abs(a.minus || 0));
    });
    tornado.innerHTML = sorted.map(function (r) {
      const lw = Math.min(100, Math.abs(r.minus || 0) / maxAbs * 100);
      const rw = Math.min(100, Math.abs(r.plus || 0) / maxAbs * 100);
      const minusCls = typeof r.minus === "number" && r.minus < 0 ? "neg" : "pos";
      const plusCls = typeof r.plus === "number" && r.plus < 0 ? "neg" : "pos";
      const minusBar = typeof r.minus === "number" && r.minus < 0 ? "bad" : "good";
      const plusBar = typeof r.plus === "number" && r.plus < 0 ? "bad" : "good";
      return '<div class="tornado-row"><div class="tornado-top"><span>' + esc(r.label) + "</span></div>" +
        '<div class="tornado-track"><div class="half left"><i class="' + minusBar + '" style="width:' + lw + '%"></i></div><div class="half right"><i class="' + plusBar + '" style="width:' + rw +
        '%"></i></div></div><div class="tornado-nums"><span class="' + minusCls + '">' + T21Format.formatValue(r.minus, "signedMoney") +
        '</span><span class="' + plusCls + '">' + T21Format.formatValue(r.plus, "signedMoney") + "</span></div></div>";
    }).join("");
  }

  function paintSeason() {
    const box = document.getElementById("season-chart");
    if (!box || !model.seasonality) return;
    const idx = model.seasonality.index || [];
    const months = model.seasonality.months || [];
    const max = Math.max.apply(null, idx.concat([1]));
    box.innerHTML = months.map(function (m, i) {
      const v = idx[i];
      const h = Math.max(6, Math.round((v / max) * 100));
      const leads = run.env.leads_month * v;
      const title = "Если текущие заявки — средний месяц, здесь было бы около " + T21Format.formatValue(leads, "num0");
      return '<div class="month' + (v >= 1.05 ? " hot" : "") + '" title="' + esc(title) + '"><div class="month-bar-wrap"><div class="month-bar" style="height:' +
        h + '%"></div></div><span>' + esc(m) + "</span><b>" + Number(v).toFixed(2).replace(".", ",") + "</b></div>";
    }).join("");
  }

  function paintFlow() {
    const env = run.env;
    const demand = document.getElementById("flow-demand");
    const cap = document.getElementById("flow-cap");
    if (!demand || !cap) return;
    const binds = env.orders_demand != null && env.orders_capacity != null && env.orders_demand >= env.orders_capacity - 1e-6;
    cap.classList.toggle("is-bind", !!binds);
    demand.classList.toggle("is-bind", !binds && env.orders_demand != null);
  }

  function paintBottleneck() {
    const env = run.env;
    const box = document.getElementById("bn-verdict");
    let text = "";
    let active = "B1";
    if (breakEvenUnreachable()) {
      active = "B2";
      text = "Вклад одного заказа после налога не покрывает переменные расходы. Точка безубыточности недостижима: больше заявок этот минус не закрывает.";
    } else if (typeof env.bep_vs_capacity === "number" && env.bep_vs_capacity > 1) {
      active = "B2";
      text = "При этих цифрах точка безубыточности выше мощности постов. Больше заявок месяц не спасают: не сходятся чек, микс и постоянные расходы.";
    } else if (typeof env.load_pct === "number" && env.load_pct >= 0.999) {
      active = "B2";
      text = "Посты по текущей мощности заняты. Рост заявок и конверсии почти не добавляет прибыли — пока не вырастут чек, скорость заказа или число постов.";
    } else if (typeof env.profit_month === "number" && env.profit_month < 0) {
      active = "B1";
      text = "Мощность ещё свободна, а месяц в минусе. На результат сильнее всего влияют доходимость заявки и число обращений.";
    } else {
      active = "B1";
      text = "Есть свободная мощность, и месяц не в минусе. Дополнительные дошедшие до оплаты заявки ещё превращаются в прибыль.";
    }
    if (box) box.textContent = "Что говорят текущие цифры. " + text;
    document.querySelectorAll("[data-bn]").forEach(function (el) {
      el.classList.toggle("is-active", el.getAttribute("data-bn") === active);
    });
  }

  function paintDelta() {
    const el = document.getElementById("profit-delta");
    if (!el) return;
    const d = run.results.profit_month - baseRun.results.profit_month;
    if (typeof d !== "number" || !isFinite(d) || Math.abs(d) < 1) {
      el.textContent = "Прибыль как в базовом сценарии.";
      el.className = "small muted";
      return;
    }
    el.textContent = T21Format.formatValue(d, "signedMoney") + " к прибыли базового сценария.";
    el.className = "small " + (d < 0 ? "neg" : "pos");
  }

  function paintWarn() {
    const el = document.getElementById("cap-warn");
    if (!el) return;
    if (breakEvenUnreachable()) {
      el.hidden = false;
      el.textContent = "Вклад заказа после маркетинга и налога не положительный: безубыточность недостижима ни при каком числе заказов.";
    } else if (typeof run.env.bep_vs_capacity === "number" && run.env.bep_vs_capacity > 1) {
      el.hidden = false;
      el.textContent = "Безубыточность выше мощности: при таком чеке и затратах плюс недостижим, даже если посты забиты.";
    } else el.hidden = true;
  }

  function recalc() {
    run = T21Engine.compute(model, state.overrides, compiled);
    paintOut();
    paintScenario();
    paintGauge();
    paintChannels();
    paintSensitivity(deltaRows());
    paintSeason();
    paintFlow();
    paintBottleneck();
    paintDelta();
    paintWarn();
  }

  function setFromControl(id, source) {
    const field = document.querySelector('[data-field="' + id + '"]');
    const el = field.querySelector(source === "range" ? "[data-role=range]" : "[data-role=num]");
    const n = T21Format.parseLooseNumber(el.value);
    if (!isFinite(n)) return;
    const actual = T21Format.isPercentParam(paramById[id]) ? n / 100 : n;
    if (sameNum(actual, paramById[id].default)) delete state.overrides[id];
    else state.overrides[id] = actual;
    persist();
    syncControl(id, source);
    recalc();
  }

  function bind() {
    const app = document.getElementById("app");
    app.addEventListener("input", function (e) {
      if (e.target.id === "comp-filter") {
        const q = e.target.value.trim().toLowerCase();
        document.querySelectorAll("[data-comp]").forEach(function (card) {
          card.hidden = !!q && (card.dataset.comp || "").indexOf(q) === -1;
        });
        return;
      }
      const field = e.target.closest("[data-field]");
      if (!field) return;
      if (e.target.dataset.role !== "num" && e.target.dataset.role !== "range") return;
      setFromControl(field.dataset.field, e.target.dataset.role);
    });
    app.addEventListener("focusout", function (e) {
      const field = e.target.closest && e.target.closest("[data-field]");
      if (!field) return;
      syncControl(field.dataset.field, null);
    });
    app.addEventListener("click", function (e) {
      const tipBtn = e.target.closest("[data-tip-btn]");
      if (tipBtn) {
        e.preventDefault();
        e.stopPropagation();
        const wrap = tipBtn.closest(".tip-wrap");
        const willOpen = !wrap.classList.contains("open");
        document.querySelectorAll(".tip-wrap.open").forEach(function (w) { w.classList.remove("open"); });
        if (willOpen) wrap.classList.add("open");
        return;
      }
      const scenario = e.target.closest("[data-scenario]");
      if (scenario) {
        state.overrides = Object.assign({}, model.scenarios[scenario.dataset.scenario].overrides || {});
        persist();
        syncAll();
        recalc();
        return;
      }
      const reset = e.target.closest("[data-reset]");
      if (reset) {
        delete state.overrides[reset.dataset.reset];
        persist();
        syncControl(reset.dataset.reset, null);
        recalc();
        return;
      }
      if (e.target.id === "reset-all") {
        state.overrides = {};
        persist();
        syncAll();
        recalc();
        return;
      }
      if (e.target.id === "copy-link") {
        const btn = e.target;
        const done = function (text) {
          btn.textContent = text;
          setTimeout(function () { btn.textContent = "Ссылка"; }, 1800);
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(location.href).then(function () { done("Скопировано"); }, function () { done("Скопируйте адрес"); });
        } else done("Скопируйте адрес");
      }
    });
    document.addEventListener("click", function (e) {
      if (e.target.closest && e.target.closest(".tip-wrap")) return;
      document.querySelectorAll(".tip-wrap.open").forEach(function (w) { w.classList.remove("open"); });
    });
    document.addEventListener("t21-apply", function (ev) {
      const extra = ev.detail || {};
      Object.keys(extra).forEach(function (id) {
        if (paramById[id]) state.overrides[id] = extra[id];
      });
      persist();
      syncAll();
      recalc();
      const target = document.getElementById("economics");
      if (target) target.scrollIntoView({ behavior: "smooth" });
    });
  }

  function boot(data) {
    model = data;
    if (!model.parameters || !model.formulas) throw new Error("В model.json нет parameters или formulas");
    compiled = T21Engine.compileModel(model);
    paramById = {};
    formulaById = {};
    model.parameters.forEach(function (p) { paramById[p.id] = p; });
    model.formulas.forEach(function (f) { formulaById[f.id] = f; });
    channelKeys = [];
    model.parameters.forEach(function (p) {
      const m = /^share_(.+)$/.exec(p.id);
      if (m && paramById["cpl_" + m[1]]) channelKeys.push(m[1]);
    });
    const blocks = { map: {}, order: [] };
    const serviceIds = {};
    model.parameters.forEach(function (p) {
      if (p.group !== "services") return;
      const m = /^(price|mat|hours|mix)_(.+)$/.exec(p.id);
      if (!m) return;
      if (!blocks.map[m[2]]) { blocks.map[m[2]] = {}; blocks.order.push(m[2]); }
      blocks.map[m[2]][m[1]] = p;
      serviceIds[p.id] = true;
    });
    const groups = {};
    model.parameters.forEach(function (p) {
      if (serviceIds[p.id]) return;
      if (!groups[p.group]) groups[p.group] = [];
      groups[p.group].push(p);
    });
    if (groups.market) {
      groups.market = groups.market.filter(function (p) {
        if (p.id !== "price_index") return true;
        blocks.priceIndex = p;
        return false;
      });
    }
    state = loadState();
    baseRun = T21Engine.compute(model, (model.scenarios.base && model.scenarios.base.overrides) || {}, compiled);
    run = T21Engine.compute(model, state.overrides, compiled);
    render(groups, blocks);
    const leadMount = document.getElementById("lead-mount");
    if (leadMount && window.T21Lead) {
      const leads = run.inputs.leads_month;
      const c1 = run.inputs.conv_lead_booking;
      const c2 = run.inputs.conv_booking_paid;
      window.T21Lead.mount(leadMount, model, {
        compiled: compiled,
        baseAvg: baseRun.results.avg_check,
        getContextOverrides: function () { return Object.assign({}, state.overrides); },
        prefill: {
          leads: leads,
          bookings: leads * c1,
          paid: leads * c1 * c2,
          check: run.results.avg_check,
        },
      });
    }
    bind();
    syncAll();
    recalc();
    persist();
    initStudioMotion();
    countStudioNumbers();
  }

  function initStudioMotion() {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const nodes = document.querySelectorAll(".section, .kpi, .hero-stage, .results");
    if (!("IntersectionObserver" in window)) return;
    nodes.forEach(function (node) { node.classList.add("will-reveal"); });
    const observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-in");
        observer.unobserve(entry.target);
      });
    }, { threshold: 0, rootMargin: "0px 0px -8% 0px" });
    nodes.forEach(function (node) { observer.observe(node); });
  }

  function countStudioNumbers() {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const breakEvenIds = { bep_orders: 1, bep_orders_cash: 1, bep_revenue: 1, bep_leads: 1, bep_vs_capacity: 1 };
    const unreachable = breakEvenUnreachable();
    document.querySelectorAll(".kpi b[data-out], .result-hero b[data-out]").forEach(function (el) {
      const id = el.dataset.out;
      if (unreachable && breakEvenIds[id]) return;
      const target = run.env[id];
      if (typeof target !== "number" || !isFinite(target)) return;
      const fmt = el.dataset.fmt || "";
      const finalText = T21Format.formatValue(target, fmt, unitOf(id));
      const started = performance.now();
      function frame(now) {
        if (el.dataset.counting !== "1") return;
        const p = Math.min(1, (now - started) / 720);
        if (p >= 1) {
          el.textContent = finalText;
          delete el.dataset.counting;
          return;
        }
        const eased = 1 - Math.pow(1 - p, 3);
        el.textContent = T21Format.formatValue(target * eased, fmt, unitOf(id));
        requestAnimationFrame(frame);
      }
      el.dataset.counting = "1";
      requestAnimationFrame(frame);
    });
  }

  fetch("data/model.json")
    .then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    })
    .then(boot)
    .catch(function (err) {
      const app = document.getElementById("app");
      if (app) {
        app.innerHTML = '<p class="wrap warn">Не удалось открыть data/model.json (' + esc(err.message) +
          "). Запустите сайт локальным сервером из корня репозитория: <code>python3 -m http.server</code>.</p>";
      }
    });
})();
