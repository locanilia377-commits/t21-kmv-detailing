/* Лид-магнит «Сколько заявок вы теряете до оплаты».
   Четыре числа владельца подставляются в формулы model.json
   (lost_orders_conv, lost_orders_feasible, lost_cm_conv и связанные). */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.T21Lead = api;
})(typeof window !== "undefined" ? window : globalThis, function (root) {
  "use strict";

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  function mount(rootEl, model, opts) {
    opts = opts || {};
    const F = root.T21Format;
    const E = root.T21Engine;
    const compiled = opts.compiled || E.compileModel(model);
    const baseAvg = opts.baseAvg || E.compute(model, {}, compiled).results.avg_check;
    const sk = (model.lead_magnet && model.lead_magnet.skeleton) || {};
    const defaults = defaultsFrom(model, baseAvg, opts.prefill);
    const storeKey = "business-track-lead:" + ((model.meta && model.meta.id) || "model");
    const checkKey = "business-track-checks:" + ((model.meta && model.meta.id) || "model");
    let values = Object.assign({}, defaults, opts.standalone ? readStore(storeKey) : {}, readQuery());

    rootEl.innerHTML = render(sk, model, opts);
    const form = rootEl.querySelector("form");
    ["leads", "bookings", "paid", "check"].forEach(function (name) {
      const input = form.elements[name];
      if (input) input.value = formatField(values[name]);
    });
    restoreChecks(rootEl, checkKey);
    paint();

    form.addEventListener("submit", function (e) { e.preventDefault(); });
    form.addEventListener("input", function () {
      values = readForm(form);
      try { localStorage.setItem(storeKey, JSON.stringify(values)); } catch (e) { /* ignore */ }
      if (opts.standalone) writeQuery(values);
      paint();
    });
    rootEl.addEventListener("change", function (ev) {
      if (ev.target && ev.target.classList && ev.target.classList.contains("check-item")) saveChecks(rootEl, checkKey);
    });
    rootEl.addEventListener("click", function (ev) {
      const btn = ev.target.closest("[data-lead-go]");
      if (!btn) return;
      const calc = calculate(values);
      if (!calc.ok) return;
      const q = buildModelQuery(calc);
      if (opts.standalone) {
        location.href = "index.html?" + q + "#economics";
        return;
      }
      document.dispatchEvent(new CustomEvent("t21-apply", { detail: calc.overrides }));
    });

    function paint() {
      const box = rootEl.querySelector("[data-lead-out]");
      const calc = calculate(values);
      if (!calc.ok) {
        box.innerHTML = '<p class="warn">' + esc(calc.error) + "</p>";
        return;
      }
      const r = calc.run.results;
      const money = function (n) { return F.formatValue(n, "money0"); };
      const pct = function (n) { return F.formatValue(n, "pct1"); };
      const num = function (n) { return F.formatValue(n, "num1"); };
      const ad = (isFinite(values.leads) && isFinite(r.blended_cpl)) ? values.leads * calc.uplift * r.blended_cpl : null;
      const d1 = model.parameters.filter(function (p) { return p.id === "conv_lead_booking"; })[0];
      const d2 = model.parameters.filter(function (p) { return p.id === "conv_booking_paid"; })[0];
      const full = r.load_pct !== null && r.load_pct >= 0.999;
      let extra = "";
      if (full && calc.uplift > 1e-9) {
        extra = "<p>Посты по текущей мощности уже заняты. Из этих заказов свободно можно обслужить <b>" +
          num(r.lost_orders_feasible) + "</b>. Остальное появится в прибыли только вместе с чеком или числом постов.</p>";
      }
      const warns = calc.warnings.map(function (w) { return "<p class=\"warn\">" + esc(w) + "</p>"; }).join("");
      const pp = String(Math.round(calc.uplift * 1000) / 10).replace(".", ",");
      let loss = "";
      if (calc.uplift <= 1e-9) {
        loss = "<p class=\"big\">0 заказов</p><p>Все заявки уже доходят до записи. Выше 100% эту долю поднять нельзя, так что по ней терять нечего.</p>";
      } else {
        loss = "<p class=\"big\">" + num(r.lost_orders_conv) + " заказов</p>" +
          "<p>и около <b class=\"big\">" + money(r.lost_cm_conv) + "</b> вклада в месяц, если поднять доходимость заявки до записи на " +
          pp + " п.п. — не выше 100%. Реклама этих заявок уже в расходе, повторно из вклада она не вычитается.</p>" +
          "<p>Такой прирост заявок, которые уже пришли, стоит примерно <b>" + money(ad) + "</b> переменной рекламы при вашем среднем CPL.</p>";
      }
      const costNote = opts.standalone
        ? "Материалы, аренда, мастер и каналы — типовые значения модели, пока вы не откроете полный калькулятор."
        : "Цены услуг, расходы и мощность взяты из полной модели на этой странице.";
      box.innerHTML = warns +
        "<p class=\"muted small\">Ваша доходимость: заявка→запись <b>" + pct(calc.conv1) + "</b>, запись→оплата <b>" +
        pct(calc.conv2) + "</b>. Типовые доли модели: " + pct(d1.default) + " и " + pct(d2.default) + ".</p>" +
        loss + extra +
        "<p class=\"muted small\">Средний чек в этом расчёте " + money(values.check) +
        " (индекс цен " + F.formatValue(calc.priceIndex, "coef") +
        " к чеку " + money(calc.unindexed) + " при индексе 1 и текущих ценах услуг). " + costNote + "</p>";
    }

    function calculate(v) {
      const warnings = [];
      if (!(v.leads > 0)) return { ok: false, error: "Укажите число заявок больше нуля." };
      if (!(v.check >= 0)) return { ok: false, error: "Укажите средний чек." };
      if (!(v.bookings >= 0)) return { ok: false, error: "Укажите, сколько заявок доходит до записи." };
      if (!(v.paid >= 0)) return { ok: false, error: "Укажите, сколько записей заканчивается оплатой." };
      if (v.bookings > v.leads + 1e-9) warnings.push("Записей больше, чем заявок. Доля получится выше 100% — так и посчитаем, проверьте ввод.");
      if (v.paid > v.bookings + 1e-9) warnings.push("Оплат больше, чем записей. Доля получится выше 100% — так и посчитаем, проверьте ввод.");
      const conv1 = v.bookings / v.leads;
      const conv2 = v.bookings > 0 ? v.paid / v.bookings : 0;
      const context = Object.assign({}, typeof opts.getContextOverrides === "function" ? opts.getContextOverrides() || {} : {});
      const unindexed = E.compute(model, Object.assign({}, context, { price_index: 1 }), compiled).results.avg_check;
      const priceIndex = unindexed > 0 ? v.check / unindexed : 1;
      const overrides = {
        leads_month: v.leads,
        conv_lead_booking: conv1,
        conv_booking_paid: conv2,
        price_index: priceIndex,
      };
      const run = E.compute(model, Object.assign({}, context, overrides), compiled);
      const uplift = Math.min(0.10, Math.max(0, 1 - conv1));
      return {
        ok: true,
        warnings: warnings,
        conv1: conv1,
        conv2: conv2,
        priceIndex: priceIndex,
        unindexed: unindexed,
        uplift: uplift,
        overrides: overrides,
        run: run,
      };
    }

    function buildModelQuery(calc) {
      const q = new URLSearchParams();
      q.set("scenario", "custom");
      Object.keys(calc.overrides).forEach(function (id) {
        q.set(id, F.queryNumber(calc.overrides[id]));
      });
      return q.toString();
    }
  }

  function defaultsFrom(model, baseAvg, prefill) {
    const p = {};
    (model.parameters || []).forEach(function (item) { p[item.id] = item.default; });
    const leads = prefill && isFinite(prefill.leads) ? prefill.leads : p.leads_month;
    const bookings = prefill && isFinite(prefill.bookings) ? prefill.bookings : leads * p.conv_lead_booking;
    const paid = prefill && isFinite(prefill.paid) ? prefill.paid : bookings * p.conv_booking_paid;
    const check = prefill && isFinite(prefill.check) ? prefill.check : baseAvg;
    return { leads: leads, bookings: bookings, paid: paid, check: check };
  }

  function readStore(key) {
    try {
      const raw = JSON.parse(localStorage.getItem(key) || "null");
      if (!raw) return {};
      const out = {};
      ["leads", "bookings", "paid", "check"].forEach(function (k) {
        if (typeof raw[k] === "number" && isFinite(raw[k])) out[k] = raw[k];
      });
      return out;
    } catch (e) { return {}; }
  }

  function readQuery() {
    const q = new URLSearchParams(location.search);
    const out = {};
    ["leads", "bookings", "paid", "check"].forEach(function (k) {
      if (!q.has(k)) return;
      const n = root.T21Format.parseLooseNumber(q.get(k));
      if (isFinite(n)) out[k] = n;
    });
    return out;
  }

  function writeQuery(values) {
    const q = new URLSearchParams();
    ["leads", "bookings", "paid", "check"].forEach(function (k) {
      q.set(k, root.T21Format.queryNumber(values[k]));
    });
    history.replaceState(null, "", location.pathname + "?" + q.toString() + location.hash);
  }

  function readForm(form) {
    const F = root.T21Format;
    return {
      leads: F.parseLooseNumber(form.elements.leads.value),
      bookings: F.parseLooseNumber(form.elements.bookings.value),
      paid: F.parseLooseNumber(form.elements.paid.value),
      check: F.parseLooseNumber(form.elements.check.value),
    };
  }

  function formatField(n) {
    if (!isFinite(n)) return "";
    const rounded = Math.round(n * 100) / 100;
    return String(rounded).replace(".", ",");
  }

  function render(sk, model, opts) {
    const inputs = sk.inputs || [
      "Сколько заявок в месяц?",
      "Сколько доходит до записи?",
      "Сколько записей оплачено?",
      "Средний чек, ₽",
    ];
    const names = ["leads", "bookings", "paid", "check"];
    const fields = names.map(function (name, i) {
      return '<label class="field"><span class="field-top">' + esc(inputs[i] || name) +
        '</span><span class="field-control"><input class="num-in" name="' + name +
        '" inputmode="decimal" autocomplete="off"></span></label>';
    }).join("");
    const checks = (sk.checklist || []).map(function (item, i) {
      return '<li><label><input class="check-item" type="checkbox" data-i="' + i + '"><span>' + esc(item) + "</span></label></li>";
    }).join("");
    const goLabel = opts && opts.standalone
      ? "Открыть полный калькулятор с этими цифрами"
      : "Подставить эти 4 цифры в полную модель";
    return (
      '<div class="lead-grid">' +
        '<form class="lead-card" autocomplete="off">' +
          '<p class="kicker">Короткий расчёт</p>' +
          '<h3>' + esc(sk.title || "Сколько заявок вы теряете до оплаты") + "</h3>" +
          (sk.subtitle ? '<p>' + esc(sk.subtitle) + "</p>" : "") +
          (sk.benchmarks ? '<p class="muted small">' + esc(sk.benchmarks) + "</p>" : "") +
          fields +
          '<p class="muted small">Доли считаются из количества. Запятая и точка равнозначны.</p>' +
        "</form>" +
        '<div class="lead-result" data-lead-out></div>' +
      "</div>" +
      (checks ? '<div class="card" style="margin-top:12px"><h3>Первые 5 минут — и ближайшие касания</h3><p class="muted small">Отмечайте, что уже есть у студии. Галочки остаются в этом браузере.</p><ul class="checks">' + checks + "</ul></div>" : "") +
      '<p><button type="button" class="btn-solid" data-lead-go>' + goLabel + "</button></p>" +
      (sk.disclaimer ? '<p class="disclaimer">' + esc(sk.disclaimer) + "</p>" : "") +
      (model.lead_magnet && model.lead_magnet.why ? '<p class="muted small">' + esc(model.lead_magnet.why) + "</p>" : "")
    );
  }

  function restoreChecks(rootEl, key) {
    let saved = [];
    try { saved = JSON.parse(localStorage.getItem(key) || "[]"); } catch (e) { saved = []; }
    rootEl.querySelectorAll(".check-item").forEach(function (box) {
      box.checked = !!saved[Number(box.dataset.i)];
    });
  }
  function saveChecks(rootEl, key) {
    const saved = [];
    rootEl.querySelectorAll(".check-item").forEach(function (box) {
      saved[Number(box.dataset.i)] = box.checked;
    });
    try { localStorage.setItem(key, JSON.stringify(saved)); } catch (e) { /* ignore */ }
  }

  return { mount: mount };
});
