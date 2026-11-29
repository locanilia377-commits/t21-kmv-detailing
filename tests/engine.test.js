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

if (failed) {
  console.error(failed + " assertion(s) failed");
  process.exit(1);
}
console.log("engine ok · scenarios " + Object.keys(model.scenarios).join(", ") + " · sensitivity " + model.sensitivity.items.length + " · formulas " + model.formulas.length);
