/* Движок формул BUSINESS TRACK.
   Синтаксис общий для JS и Python: + - * / ( ), min, max, safe_div.
   Деление на 0 и safe_div(..., 0) дают null («не определено»).
   null распространяется через арифметику, min и max.
   Формулы считаются в порядке массива model.formulas. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.T21Engine = api;
})(typeof window !== "undefined" ? window : null, function () {
  "use strict";

  function parse(expr) {
    const s = String(expr);
    let i = 0;

    function skip() {
      while (s[i] === " " || s[i] === "\t") i++;
    }
    function parseExpr() {
      return parseAdd();
    }
    function parseAdd() {
      let left = parseMul();
      for (;;) {
        skip();
        if (s[i] !== "+" && s[i] !== "-") break;
        const op = s[i++];
        const right = parseMul();
        left = { t: op, l: left, r: right };
      }
      return left;
    }
    function parseMul() {
      let left = parseUnary();
      for (;;) {
        skip();
        if (s[i] !== "*" && s[i] !== "/") break;
        const op = s[i++];
        const right = parseUnary();
        left = { t: op, l: left, r: right };
      }
      return left;
    }
    function parseUnary() {
      skip();
      if (s[i] === "+") {
        i++;
        return parseUnary();
      }
      if (s[i] === "-") {
        i++;
        return { t: "neg", l: parseUnary() };
      }
      return parsePrimary();
    }
    function parsePrimary() {
      skip();
      if (s[i] === "(") {
        i++;
        const inner = parseExpr();
        skip();
        if (s[i] !== ")") throw new Error("Ожидалась ) в «" + expr + "»");
        i++;
        return inner;
      }
      if (s[i] >= "0" && s[i] <= "9" || s[i] === ".") {
        const start = i;
        while ((s[i] >= "0" && s[i] <= "9") || s[i] === ".") i++;
        const n = Number(s.slice(start, i));
        if (!isFinite(n)) throw new Error("Плохое число в «" + expr + "»");
        return { t: "num", v: n };
      }
      if (isIdentStart(s[i])) {
        const start = i;
        i++;
        while (isIdent(s[i])) i++;
        const name = s.slice(start, i);
        skip();
        if (s[i] === "(") {
          i++;
          const args = [];
          skip();
          if (s[i] !== ")") {
            args.push(parseExpr());
            skip();
            while (s[i] === ",") {
              i++;
              args.push(parseExpr());
              skip();
            }
          }
          if (s[i] !== ")") throw new Error("Ожидалась ) после " + name);
          i++;
          return { t: "call", name: name, args: args };
        }
        return { t: "var", name: name };
      }
      throw new Error("Не разобрать «" + expr + "» у позиции " + i);
    }

    const ast = parseExpr();
    skip();
    if (i !== s.length) throw new Error("Лишний хвост в «" + expr + "»");
    return ast;
  }

  function isIdentStart(ch) {
    return (ch >= "A" && ch <= "Z") || (ch >= "a" && ch <= "z") || ch === "_";
  }
  function isIdent(ch) {
    return isIdentStart(ch) || (ch >= "0" && ch <= "9");
  }

  function num(v) {
    return typeof v === "number" && isFinite(v) ? v : null;
  }

  function bin(op, a, b) {
    if (a === null || b === null) return null;
    let r;
    if (op === "+") r = a + b;
    else if (op === "-") r = a - b;
    else if (op === "*") r = a * b;
    else if (op === "/") {
      if (b === 0) return null;
      r = a / b;
    } else return null;
    return isFinite(r) ? r : null;
  }

  function evalAst(ast, env) {
    if (ast.t === "num") return ast.v;
    if (ast.t === "var") {
      if (!Object.prototype.hasOwnProperty.call(env, ast.name)) {
        throw new Error("Неизвестный идентификатор " + ast.name);
      }
      const v = env[ast.name];
      if (v === null) return null;
      return num(v);
    }
    if (ast.t === "neg") {
      const v = evalAst(ast.l, env);
      return v === null ? null : num(-v);
    }
    if (ast.t === "+" || ast.t === "-" || ast.t === "*" || ast.t === "/") {
      return bin(ast.t, evalAst(ast.l, env), evalAst(ast.r, env));
    }
    if (ast.t === "call") {
      const args = ast.args.map(function (a) { return evalAst(a, env); });
      if (args.some(function (v) { return v === null; })) return null;
      if (ast.name === "min") {
        return args.reduce(function (m, v) { return v < m ? v : m; });
      }
      if (ast.name === "max") {
        return args.reduce(function (m, v) { return v > m ? v : m; });
      }
      if (ast.name === "safe_div") {
        if (args.length !== 2) throw new Error("safe_div ждёт 2 аргумента");
        if (args[1] === 0) return null;
        const r = args[0] / args[1];
        return isFinite(r) ? r : null;
      }
      throw new Error("Неизвестная функция " + ast.name);
    }
    throw new Error("Плохой узел AST");
  }

  function compileModel(model) {
    const formulas = (model.formulas || []).map(function (f) {
      return { id: f.id, ast: parse(f.expr), expr: f.expr };
    });
    return formulas;
  }

  function compute(model, overrides, compiled) {
    const env = {};
    const inputs = {};
    (model.parameters || []).forEach(function (p) {
      let v = p.default;
      if (overrides && Object.prototype.hasOwnProperty.call(overrides, p.id)) {
        v = overrides[p.id];
      }
      if (typeof v !== "number" || !isFinite(v)) v = null;
      env[p.id] = v;
      inputs[p.id] = v;
    });
    const formulas = compiled || compileModel(model);
    const results = {};
    formulas.forEach(function (f) {
      const v = evalAst(f.ast, env);
      env[f.id] = v;
      results[f.id] = v;
    });
    return { inputs: inputs, results: results, env: env };
  }

  return { parse: parse, evalAst: evalAst, compileModel: compileModel, compute: compute };
});
