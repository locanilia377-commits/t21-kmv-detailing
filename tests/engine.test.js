/* Сверка движка с результатами сценариев и чувствительности из data/model.json. */
const fs = require("fs");
const path = require("path");
const { compute, compileModel } = require("../js/engine.js");

const model = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/model.json"), "utf8"));
const compiled = compileModel(model);

let failed = 0;
function assert(cond, msg) {
  if (!cond) {
    failed++;
    console.error("FAIL:", msg);
  }
}
function close(actual, expected, label) {
  if (expected === null || expected === undefined) {
    assert(actual === null, label + " expected null, got " + actual);
    return;
  }
  assert(typeof actual === "number" && isFinite(actual), label + " not finite: " + actual);
  const diff = Math.abs(actual - expected);
  const tol = Math.max(0.05, Math.abs(expected) * 1e-6);
  assert(diff <= tol, label + " expected " + expected + " got " + actual + " diff " + diff);
}

Object.keys(model.scenarios).forEach(function (key) {
  const sc = model.scenarios[key];
  const out = compute(model, sc.overrides || {}, compiled);
  Object.keys(sc.results).forEach(function (id) {
    close(out.results[id], sc.results[id], key + "." + id);
  });
});

const base = compute(model, {}, compiled);
assert(Math.abs(base.results.lost_orders_conv - 10) < 1e-9, "lost_orders_conv at defaults should be 10, got " + base.results.lost_orders_conv);
assert(base.results.payback_months > 0, "base payback defined");

model.sensitivity.items.forEach(function (item) {
  const cur = base.inputs[item.param];
  const up = compute(model, { [item.param]: cur * 1.1 }, compiled);
  const down = compute(model, { [item.param]: cur * 0.9 }, compiled);
  close(up.results.profit_month - base.results.profit_month, item.profit_delta_plus10, "sens+" + item.param);
  close(down.results.profit_month - base.results.profit_month, item.profit_delta_minus10, "sens-" + item.param);
});

const zero = compute(model, { leads_month: 0 }, compiled);
assert(zero.results.orders === 0, "zero leads → orders 0");
assert(zero.results.revenue === 0, "zero leads → revenue 0");
assert(zero.results.cac === null, "zero leads → cac null, got " + zero.results.cac);
assert(zero.results.profit_month < 0, "zero leads → loss");

const brokenMix = compute(model, {
  mix_tint: 0, mix_ppf_zones: 0, mix_ppf_full: 0, mix_vinyl: 0, mix_antichrome: 0,
  mix_ceramic: 0, mix_polish: 0, mix_interior: 0, mix_addons: 0,
}, compiled);
assert(brokenMix.results.avg_check === null, "zero mix → avg_check null");
assert(brokenMix.results.profit_month === null, "zero mix → profit null");

const cons = compute(model, model.scenarios.conservative.overrides, compiled);
assert(cons.results.payback_months === null, "conservative payback null");
assert(cons.results.cash_profit_month < 0, "conservative cash loss");

const booked = compute(model, { leads_month: 20, conv_lead_booking: 1, conv_booking_paid: 1 }, compiled);
assert(Math.abs(booked.results.lost_orders_conv) < 1e-9, "100% booking leaves no conversion loss, got " + booked.results.lost_orders_conv);
assert(Math.abs(booked.results.lost_cm_conv) < 1e-6, "100% booking leaves no contribution loss");

const almost = compute(model, { leads_month: 100, conv_lead_booking: 0.95, conv_booking_paid: 0.8 }, compiled);
close(almost.results.lost_orders_conv, 5, "uplift capped at the remaining 5 п.п.");

const spare = compute(model, { leads_month: 50 }, compiled);
const raised = compute(model, { leads_month: 50, conv_lead_booking: 0.52 }, compiled);
close(raised.results.profit_month - spare.results.profit_month, spare.results.lost_cm_conv, "lost contribution equals profit delta when capacity is free");

const priced = compute(model, { price_tint: 18000 }, compiled);
const unindexed = compute(model, { price_tint: 18000, price_index: 1 }, compiled).results.avg_check;
const desired = priced.results.avg_check;
const applied = compute(model, { price_tint: 18000, price_index: desired / unindexed }, compiled);
close(applied.results.avg_check, desired, "price index against current prices keeps the check");

const cheap = compute(model, { price_index: 0.3 }, compiled);
assert(cheap.results.cm_after_all_var < 0, "very low price has negative contribution");
assert(cheap.results.bep_orders < 0, "raw break-even formula stays negative; the page labels it unreachable");

if (failed) {
  console.error(failed + " assertion(s) failed");
  process.exit(1);
}
console.log("engine ok · scenarios " + Object.keys(model.scenarios).join(", ") + " · sensitivity " + model.sensitivity.items.length + " · formulas " + model.formulas.length);
