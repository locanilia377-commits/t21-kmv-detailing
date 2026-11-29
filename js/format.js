/* Русское форматирование чисел для калькулятора BUSINESS TRACK. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.T21Format = api;
})(typeof window !== "undefined" ? window : null, function () {
  "use strict";

  const nfCache = {};
  function nf(digits) {
    const key = String(digits);
    if (!nfCache[key]) {
      nfCache[key] = new Intl.NumberFormat("ru-RU", {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      });
    }
    return nfCache[key];
  }

  function fmtNum(n, digits) {
    if (n === null || n === undefined || typeof n !== "number" || !isFinite(n)) return null;
    return nf(digits).format(n);
  }

  function isShareUnit(unit) {
    const u = String(unit || "");
    return u === "доля" || u.startsWith("доля") || u.includes("доля");
  }

  function formatByUnit(n, unit) {
    if (n === null || n === undefined || typeof n !== "number" || !isFinite(n)) return "не определено";
    const u = String(unit || "");
    if (isShareUnit(u)) return fmtNum(n * 100, 1) + " %";
    if (u.includes("₽")) {
      const digits = Math.abs(n) >= 100 || n === 0 ? 0 : 2;
      return fmtNum(n, digits) + " ₽";
    }
    if (u.includes("коэф") || u === "коэф.") return fmtNum(n, 2);
    if (u.includes("мес")) return fmtNum(n, 1) + " мес.";
    if (u.includes("чел")) return fmtNum(n, 0) + " чел.";
    if (u.includes("шт")) return fmtNum(n, Math.abs(n) >= 100 ? 0 : 1);
    if (u.includes("час")) return fmtNum(n, 1) + " ч";
    if (u.includes("м²")) return fmtNum(n, 0) + " м²";
    if (Math.abs(n) >= 100) return fmtNum(n, 0);
    return fmtNum(n, 1);
  }

  function formatValue(n, fmt, unit) {
    if (fmt === "payback") {
      if (n === null || n === undefined || !isFinite(n)) return "не окупается";
      return fmtNum(n, 1) + " мес.";
    }
    if (n === null || n === undefined || typeof n !== "number" || !isFinite(n)) return "не определено";
    switch (fmt) {
      case "money0":
        return fmtNum(n, 0) + " ₽";
      case "money":
        return fmtNum(n, Math.abs(n) >= 100 ? 0 : 2) + " ₽";
      case "pct1":
        return fmtNum(n * 100, 1) + " %";
      case "pct0":
        return fmtNum(n * 100, 0) + " %";
      case "num0":
        return fmtNum(n, 0);
      case "num1":
        return fmtNum(n, 1);
      case "coef":
        return fmtNum(n, 2);
      case "months":
        return fmtNum(n, 1) + " мес.";
      case "signedMoney": {
        const sign = n > 0 ? "+" : "";
        return sign + fmtNum(n, 0) + " ₽";
      }
      default:
        return formatByUnit(n, unit);
    }
  }

  function parseLooseNumber(raw) {
    if (typeof raw === "number") return isFinite(raw) ? raw : NaN;
    if (raw === null || raw === undefined) return NaN;
    let t = String(raw).trim().replace(/\s|\u00a0|\u202f/g, "").replace(",", ".");
    if (t === "" || t === "-" || t === "." || t === "-.") return NaN;
    const n = Number(t);
    return isFinite(n) ? n : NaN;
  }

  function isPercentParam(p) {
    return isShareUnit(p && p.unit);
  }

  function percentDigits(p) {
    const vals = [p.default, p.min, p.max].filter(function (v) { return typeof v === "number"; });
    const scale = vals.reduce(function (m, v) { return Math.max(m, Math.abs(v)); }, 0);
    if (scale >= 0.1) return 1;
    if (scale >= 0.01) return 2;
    return 3;
  }

  function queryNumber(n) {
    if (!isFinite(n)) return "";
    if (Object.is(n, -0)) n = 0;
    const rounded = Math.round(n * 1e8) / 1e8;
    return String(rounded);
  }

  return {
    fmtNum: fmtNum,
    formatByUnit: formatByUnit,
    formatValue: formatValue,
    parseLooseNumber: parseLooseNumber,
    isPercentParam: isPercentParam,
    percentDigits: percentDigits,
    queryNumber: queryNumber,
  };
});
