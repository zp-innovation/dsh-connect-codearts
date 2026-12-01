// C:/Users/Administrator/.dsh/profiles/desktop/node_modules/@deepseek-ai/cosmokit/lib/index.js
function isNullable(value) {
  return value === null || value === void 0;
}
function isPlainObject(data) {
  return data && typeof data === "object" && !Array.isArray(data);
}
function filterKeys(object, filter) {
  return Object.fromEntries(Object.entries(object).filter(([key, value]) => filter(key, value)));
}
function mapValues(object, transform) {
  return Object.fromEntries(Object.entries(object).map(([key, value]) => [key, transform(value, key)]));
}
function pick(source, keys, forced) {
  if (!keys) return { ...source };
  const result = {};
  for (const key of keys) if (forced || source[key] !== void 0) result[key] = source[key];
  return result;
}
var write = /* @__PURE__ */ Symbol.for("cosmokit.volatile.write");
function snapshot(value, ancestors = /* @__PURE__ */ new Set()) {
  if (typeof value === "function") throw new TypeError("volatile config cannot contain functions");
  if (value === null || typeof value !== "object") return value;
  if (ancestors.has(value)) throw new TypeError("volatile config cannot contain cycles");
  ancestors.add(value);
  try {
    if (Array.isArray(value)) return Object.freeze(value.map((item) => snapshot(item, ancestors)));
    if (Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null) throw new TypeError("volatile config objects must be plain objects or arrays");
    return Object.freeze(Object.fromEntries(Object.entries(value).map(([key, item]) => [key, snapshot(item, ancestors)])));
  } finally {
    ancestors.delete(value);
  }
}
function createVolatile(value) {
  let current = snapshot(value);
  return Object.freeze({
    get: () => current,
    [write]: (value2) => {
      current = value2;
    }
  });
}
function isVolatile(value) {
  return typeof value === "object" && value !== null && write in value;
}
function is(type, value) {
  if (arguments.length === 1) return (value2) => is(type, value2);
  return type in globalThis && value instanceof globalThis[type] || Object.prototype.toString.call(value).slice(8, -1) === type;
}
function isArrayBufferLike(value) {
  return is("ArrayBuffer", value) || is("SharedArrayBuffer", value);
}
function isArrayBufferSource(value) {
  return isArrayBufferLike(value) || ArrayBuffer.isView(value);
}
var Binary;
(function(Binary2) {
  Binary2.is = isArrayBufferLike;
  Binary2.isSource = isArrayBufferSource;
  function fromSource(source) {
    if (ArrayBuffer.isView(source)) return source.buffer.slice(source.byteOffset, source.byteOffset + source.byteLength);
    else return source;
  }
  Binary2.fromSource = fromSource;
  function toBase64(source) {
    source = fromSource(source);
    if (typeof Buffer !== "undefined") return Buffer.from(source).toString("base64");
    let binary = "";
    const bytes = new Uint8Array(source);
    for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary);
  }
  Binary2.toBase64 = toBase64;
  function fromBase64(source) {
    if (typeof Buffer !== "undefined") return fromSource(Buffer.from(source, "base64"));
    return Uint8Array.from(atob(source), (c) => c.charCodeAt(0));
  }
  Binary2.fromBase64 = fromBase64;
  function toHex(source) {
    source = fromSource(source);
    if (typeof Buffer !== "undefined") return Buffer.from(source).toString("hex");
    return Array.from(new Uint8Array(source), (byte) => byte.toString(16).padStart(2, "0")).join("");
  }
  Binary2.toHex = toHex;
  function fromHex(source) {
    if (typeof Buffer !== "undefined") return fromSource(Buffer.from(source, "hex"));
    const hex = source.length % 2 === 0 ? source : source.slice(0, source.length - 1);
    const buffer = [];
    for (let i = 0; i < hex.length; i += 2) buffer.push(parseInt(`${hex[i]}${hex[i + 1]}`, 16));
    return Uint8Array.from(buffer).buffer;
  }
  Binary2.fromHex = fromHex;
})(Binary || (Binary = {}));
var base64ToArrayBuffer = Binary.fromBase64;
var arrayBufferToBase64 = Binary.toBase64;
var hexToArrayBuffer = Binary.fromHex;
var arrayBufferToHex = Binary.toHex;
function clone(source, refs = /* @__PURE__ */ new Map()) {
  if (!source || typeof source !== "object") return source;
  if (is("Date", source)) return new Date(source.valueOf());
  if (is("RegExp", source)) return new RegExp(source.source, source.flags);
  if (isArrayBufferLike(source)) return source.slice(0);
  if (ArrayBuffer.isView(source)) return source.buffer.slice(source.byteOffset, source.byteOffset + source.byteLength);
  const cached = refs.get(source);
  if (cached) return cached;
  if (Array.isArray(source)) {
    const result2 = [];
    refs.set(source, result2);
    source.forEach((value, index) => {
      result2[index] = Reflect.apply(clone, null, [value, refs]);
    });
    return result2;
  }
  const result = Object.create(Object.getPrototypeOf(source));
  refs.set(source, result);
  for (const key of Reflect.ownKeys(source)) {
    const descriptor = { ...Reflect.getOwnPropertyDescriptor(source, key) };
    if ("value" in descriptor) descriptor.value = Reflect.apply(clone, null, [descriptor.value, refs]);
    Reflect.defineProperty(result, key, descriptor);
  }
  return result;
}
function deepEqual(a, b, strict) {
  const ancestors = /* @__PURE__ */ new Set();
  function compare(a2, b2) {
    if (a2 === b2) return true;
    if (isVolatile(a2) || isVolatile(b2)) return isVolatile(a2) && isVolatile(b2);
    if (!strict && isNullable(a2) && isNullable(b2)) return true;
    if (typeof a2 !== typeof b2 || typeof a2 !== "object" || !a2 || !b2) return false;
    if (ancestors.has(a2)) return false;
    function check(test, then) {
      return test(a2) ? test(b2) ? then(a2, b2) : false : test(b2) ? false : void 0;
    }
    ancestors.add(a2);
    try {
      return check(Array.isArray, (a3, b3) => {
        if (a3.length !== b3.length) return false;
        for (let index = 0; index < a3.length; index++) if (!compare(a3[index], b3[index])) return false;
        return true;
      }) ?? check(is("Date"), (a3, b3) => a3.valueOf() === b3.valueOf()) ?? check(is("URL"), (a3, b3) => a3.href === b3.href) ?? check(is("RegExp"), (a3, b3) => a3.source === b3.source && a3.flags === b3.flags) ?? check(isArrayBufferLike, (a3, b3) => {
        if (a3.byteLength !== b3.byteLength) return false;
        const viewA = new Uint8Array(a3);
        const viewB = new Uint8Array(b3);
        for (let i = 0; i < viewA.length; i++) if (viewA[i] !== viewB[i]) return false;
        return true;
      }) ?? ((!strict || [a2, b2].every((value) => Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)) && Object.keys({
        ...a2,
        ...b2
      }).every((key) => compare(a2[key], b2[key])));
    } finally {
      ancestors.delete(a2);
    }
  }
  return compare(a, b);
}
var Time;
(function(Time2) {
  Time2.millisecond = 1;
  Time2.second = 1e3;
  Time2.minute = Time2.second * 60;
  Time2.hour = Time2.minute * 60;
  Time2.day = Time2.hour * 24;
  Time2.week = Time2.day * 7;
  let timezoneOffset = (/* @__PURE__ */ new Date()).getTimezoneOffset();
  function setTimezoneOffset(offset) {
    timezoneOffset = offset;
  }
  Time2.setTimezoneOffset = setTimezoneOffset;
  function getTimezoneOffset() {
    return timezoneOffset;
  }
  Time2.getTimezoneOffset = getTimezoneOffset;
  function getDateNumber(date2 = /* @__PURE__ */ new Date(), offset) {
    if (typeof date2 === "number") date2 = new Date(date2);
    if (offset === void 0) offset = timezoneOffset;
    return Math.floor((date2.valueOf() / Time2.minute - offset) / 1440);
  }
  Time2.getDateNumber = getDateNumber;
  function fromDateNumber(value, offset) {
    const date2 = new Date(value * Time2.day);
    if (offset === void 0) offset = timezoneOffset;
    return new Date(+date2 + offset * Time2.minute);
  }
  Time2.fromDateNumber = fromDateNumber;
  const numeric = /\d+(?:\.\d+)?/.source;
  const timeRegExp = new RegExp(`^${[
    "w(?:eek(?:s)?)?",
    "d(?:ay(?:s)?)?",
    "h(?:our(?:s)?)?",
    "m(?:in(?:ute)?(?:s)?)?",
    "s(?:ec(?:ond)?(?:s)?)?"
  ].map((unit) => `(${numeric}${unit})?`).join("")}$`);
  function parseTime(source) {
    const capture = timeRegExp.exec(source);
    if (!capture) return 0;
    return (parseFloat(capture[1]) * Time2.week || 0) + (parseFloat(capture[2]) * Time2.day || 0) + (parseFloat(capture[3]) * Time2.hour || 0) + (parseFloat(capture[4]) * Time2.minute || 0) + (parseFloat(capture[5]) * Time2.second || 0);
  }
  Time2.parseTime = parseTime;
  function parseDate(date2) {
    const parsed = parseTime(date2);
    if (parsed) date2 = Date.now() + parsed;
    else if (/^\d{1,2}(:\d{1,2}){1,2}$/.test(date2)) date2 = `${(/* @__PURE__ */ new Date()).toLocaleDateString()}-${date2}`;
    else if (/^\d{1,2}-\d{1,2}-\d{1,2}(:\d{1,2}){1,2}$/.test(date2)) date2 = `${(/* @__PURE__ */ new Date()).getFullYear()}-${date2}`;
    return date2 ? new Date(date2) : /* @__PURE__ */ new Date();
  }
  Time2.parseDate = parseDate;
  function format(ms) {
    const abs = Math.abs(ms);
    if (abs >= Time2.day - Time2.hour / 2) return Math.round(ms / Time2.day) + "d";
    else if (abs >= Time2.hour - Time2.minute / 2) return Math.round(ms / Time2.hour) + "h";
    else if (abs >= Time2.minute - Time2.second / 2) return Math.round(ms / Time2.minute) + "m";
    else if (abs >= Time2.second) return Math.round(ms / Time2.second) + "s";
    return ms + "ms";
  }
  Time2.format = format;
  function toDigits(source, length = 2) {
    return source.toString().padStart(length, "0");
  }
  Time2.toDigits = toDigits;
  function template(template2, time = /* @__PURE__ */ new Date()) {
    return template2.replace("yyyy", time.getFullYear().toString()).replace("yy", time.getFullYear().toString().slice(2)).replace("MM", toDigits(time.getMonth() + 1)).replace("dd", toDigits(time.getDate())).replace("hh", toDigits(time.getHours())).replace("mm", toDigits(time.getMinutes())).replace("ss", toDigits(time.getSeconds())).replace("SSS", toDigits(time.getMilliseconds(), 3));
  }
  Time2.template = template;
})(Time || (Time = {}));

// C:/Users/Administrator/.dsh/profiles/desktop/node_modules/@deepseek-ai/schemastery/lib/index.mjs
var kSchema = /* @__PURE__ */ Symbol.for("schemastery");
var kValidationError = /* @__PURE__ */ Symbol.for("ValidationError");
globalThis.__schemastery_index__ ??= 0;
globalThis.__schemastery_refs__ = void 0;
var ValidationError = class extends TypeError {
  options;
  name = "ValidationError";
  constructor(message, options) {
    let prefix = "$";
    for (const segment of options.path || []) if (typeof segment === "string") prefix += "." + segment;
    else if (typeof segment === "number") prefix += "[" + segment + "]";
    else if (typeof segment === "symbol") prefix += `[Symbol(${segment.toString()})]`;
    if (prefix.startsWith(".")) prefix = prefix.slice(1);
    super((prefix === "$" ? "" : `${prefix} `) + message);
    this.options = options;
  }
  static is(error) {
    return !!error?.[kValidationError];
  }
};
Object.defineProperty(ValidationError.prototype, kValidationError, { value: true });
var Schema = function(options) {
  const schema = function(data, options2 = {}) {
    return Schema.resolve(data, schema, options2)[0];
  };
  if (options.refs) {
    const refs = mapValues(options.refs, (options2) => new Schema(options2));
    const getRef = (uid) => refs[uid];
    for (const key in refs) {
      const options2 = refs[key];
      options2.sKey = getRef(options2.sKey);
      options2.inner = getRef(options2.inner);
      options2.list = options2.list && options2.list.map(getRef);
      options2.dict = options2.dict && mapValues(options2.dict, getRef);
    }
    return refs[options.uid];
  }
  Object.assign(schema, options);
  if (typeof schema.callback === "string") try {
    schema.callback = new Function("return " + schema.callback)();
  } catch {
  }
  Object.defineProperty(schema, "uid", { value: globalThis.__schemastery_index__++ });
  Object.setPrototypeOf(schema, Schema.prototype);
  schema.meta ||= {};
  schema.toString = schema.toString.bind(schema);
  return schema;
};
Schema.prototype = Object.create(Function.prototype);
Schema.prototype[kSchema] = true;
Object.defineProperty(Schema.prototype, "~standard", { get() {
  return {
    version: 1,
    vendor: "schemastery",
    validate: (value) => {
      try {
        return { value: Schema.resolve(value, this, {})[0] };
      } catch (error) {
        if (ValidationError.is(error)) return { issues: [{
          message: error.message,
          path: error.options.path
        }] };
        throw error;
      }
    }
  };
} });
Schema.ValidationError = ValidationError;
Schema.prototype.toJSON = function toJSON() {
  if (globalThis.__schemastery_refs__) {
    globalThis.__schemastery_refs__[this.uid] ??= JSON.parse(JSON.stringify({ ...this }));
    return this.uid;
  }
  globalThis.__schemastery_refs__ = { [this.uid]: { ...this } };
  globalThis.__schemastery_refs__[this.uid] = JSON.parse(JSON.stringify({ ...this }));
  const result = {
    uid: this.uid,
    refs: globalThis.__schemastery_refs__
  };
  globalThis.__schemastery_refs__ = void 0;
  return result;
};
Schema.prototype.set = function set(key, value) {
  this.dict[key] = value;
  return this;
};
Schema.prototype.push = function push(value) {
  this.list.push(value);
  return this;
};
function mergeDesc(original, messages) {
  const result = typeof original === "string" ? { "": original } : { ...original };
  for (const locale in messages) {
    const value = messages[locale];
    if (value?.$description || value?.$desc) result[locale] = value.$description || value.$desc;
    else if (typeof value === "string") result[locale] = value;
  }
  return result;
}
function getInner(value) {
  return value?.$value ?? value?.$inner;
}
function extractKeys(data) {
  return filterKeys(data ?? {}, (key) => !key.startsWith("$"));
}
Schema.prototype.i18n = function i18n(messages) {
  const schema = Schema(this);
  const desc = mergeDesc(schema.meta.description, messages);
  if (Object.keys(desc).length) schema.meta.description = desc;
  if (schema.dict) schema.dict = mapValues(schema.dict, (inner, key) => {
    return inner.i18n(mapValues(messages, (data) => getInner(data)?.[key] ?? data?.[key]));
  });
  if (schema.list) schema.list = schema.list.map((inner, index) => {
    return inner.i18n(mapValues(messages, (data = {}) => {
      if (Array.isArray(getInner(data))) return getInner(data)[index];
      if (Array.isArray(data)) return data[index];
      return extractKeys(data);
    }));
  });
  if (schema.inner) schema.inner = schema.inner.i18n(mapValues(messages, (data) => {
    if (getInner(data)) return getInner(data);
    return extractKeys(data);
  }));
  if (schema.sKey) schema.sKey = schema.sKey.i18n(mapValues(messages, (data) => data?.$key));
  return schema;
};
Schema.prototype.extra = function extra(key, value) {
  const schema = Schema(this);
  schema.meta = {
    ...schema.meta,
    [key]: value
  };
  return schema;
};
for (const key of [
  "required",
  "disabled",
  "collapse",
  "hidden",
  "loose"
]) Object.assign(Schema.prototype, { [key](value = true) {
  const schema = Schema(this);
  schema.meta = {
    ...schema.meta,
    [key]: value
  };
  return schema;
} });
Schema.prototype.deprecated = function deprecated() {
  const schema = Schema(this);
  schema.meta.badges ||= [];
  schema.meta.badges.push({
    text: "deprecated",
    type: "danger"
  });
  return schema;
};
Schema.prototype.experimental = function experimental() {
  const schema = Schema(this);
  schema.meta.badges ||= [];
  schema.meta.badges.push({
    text: "experimental",
    type: "warning"
  });
  return schema;
};
Schema.prototype.pattern = function pattern(regexp) {
  const schema = Schema(this);
  const pattern2 = pick(regexp, ["source", "flags"]);
  schema.meta = {
    ...schema.meta,
    pattern: pattern2
  };
  return schema;
};
Schema.prototype.simplify = function simplify(value) {
  if (isVolatile(value)) value = value.get();
  if (deepEqual(value, this.meta.default, this.type === "dict")) return null;
  if (isNullable(value)) return value;
  if (this.type === "object" || this.type === "dict") {
    const result = {};
    for (const key in value) {
      const item = (this.type === "object" ? this.dict[key] : this.inner)?.simplify(value[key]);
      if (this.type === "dict" || !isNullable(item)) result[key] = item;
    }
    if (deepEqual(result, this.meta.default, this.type === "dict")) return null;
    return result;
  } else if (this.type === "array" || this.type === "tuple") {
    const result = [];
    value.forEach((value2, index) => {
      const schema = this.type === "array" ? this.inner : this.list[index];
      const item = schema ? schema.simplify(value2) : value2;
      result.push(item);
    });
    return result;
  } else if (this.type === "intersect") {
    const result = {};
    for (const item of this.list) Object.assign(result, item.simplify(value));
    return result;
  } else if (this.type === "union") for (const schema of this.list) try {
    Schema.resolve(value, schema, {});
    return schema.simplify(value);
  } catch {
  }
  return value;
};
Schema.prototype.toString = function toString(inline) {
  return formatters[this.type]?.(this, inline) ?? `Schema<${this.type}>`;
};
Schema.prototype.role = function role(role, extra2) {
  const schema = Schema(this);
  schema.meta = {
    ...schema.meta,
    role,
    extra: extra2
  };
  return schema;
};
for (const key of [
  "default",
  "link",
  "comment",
  "description",
  "max",
  "min",
  "step"
]) Object.assign(Schema.prototype, { [key](value) {
  const schema = Schema(this);
  schema.meta = {
    ...schema.meta,
    [key]: value
  };
  return schema;
} });
Schema.prototype.volatile = function volatile() {
  if (this.meta.volatile) throw new TypeError("volatile schema is already wrapped");
  return this.extra("volatile", true);
};
var resolvers = {};
var checkedVolatile = /* @__PURE__ */ Symbol("checked-volatile-schema");
function validateVolatileSchema(schema, path = [], blocked = false, seen = /* @__PURE__ */ new Map()) {
  const states = seen.get(schema) ?? /* @__PURE__ */ new Set();
  if (states.has(blocked)) return;
  states.add(blocked);
  seen.set(schema, states);
  if (schema.meta?.volatile && blocked) throw new ValidationError("volatile fields require a fixed object path without an enclosing volatile field", { path });
  const nested = blocked || !!schema.meta?.volatile;
  if (schema.dict) for (const [key, child] of Object.entries(schema.dict)) validateVolatileSchema(child, [...path, key], nested, seen);
  if (schema.sKey) validateVolatileSchema(schema.sKey, [...path, "<key>"], true, seen);
  if (schema.inner && (schema.type !== "lazy" || schema.inner[kSchema])) validateVolatileSchema(schema.inner, [...path, "*"], true, seen);
  if (schema.list) for (let index = 0; index < schema.list.length; index++) validateVolatileSchema(schema.list[index], [...path, String(index)], true, seen);
}
Schema.extend = function extend(type, resolve2) {
  resolvers[type] = resolve2;
};
Schema.resolve = function resolve(data, schema, options = {}, strict = false) {
  if (!schema) return [data];
  if (!options[checkedVolatile]) {
    validateVolatileSchema(schema, options.path);
    options = {
      ...options,
      [checkedVolatile]: true
    };
  }
  if (schema.meta?.volatile) {
    const inner = Schema(schema);
    inner.meta = {
      ...schema.meta,
      volatile: false
    };
    const [value, adapted] = Schema.resolve(data, inner, options, strict);
    try {
      return [createVolatile(value), adapted];
    } catch (error) {
      throw new ValidationError(error instanceof Error ? error.message : String(error), options);
    }
  }
  if (options.ignore?.(data, schema)) return [data];
  if (isNullable(data) && schema.type !== "lazy") {
    if (schema.meta.required) throw new ValidationError(`missing required value`, options);
    let current = schema;
    let fallback = schema.meta.default;
    while (current?.type === "intersect" && isNullable(fallback)) {
      current = current.list[0];
      fallback = current?.meta.default;
    }
    if (isNullable(fallback)) return [data];
    data = clone(fallback);
  }
  const callback = resolvers[schema.type];
  if (!callback) throw new ValidationError(`unsupported type "${schema.type}"`, options);
  try {
    return callback(data, schema, options, strict);
  } catch (error) {
    if (!schema.meta.loose) throw error;
    return [schema.meta.default];
  }
};
Schema.from = function from(source) {
  if (isNullable(source)) return Schema.any();
  else if ([
    "string",
    "number",
    "boolean"
  ].includes(typeof source)) return Schema.const(source).required();
  else if (source[kSchema]) return source;
  else if (typeof source === "function") switch (source) {
    case String:
      return Schema.string().required();
    case Number:
      return Schema.number().required();
    case Boolean:
      return Schema.boolean().required();
    case Function:
      return Schema.function().required();
    default:
      return Schema.is(source).required();
  }
  else throw new TypeError(`cannot infer schema from ${source}`);
};
Schema.lazy = function lazy(builder) {
  const toJSON2 = () => {
    if (!schema.inner[kSchema]) {
      schema.inner = schema.builder();
      schema.inner.meta = {
        ...schema.meta,
        ...schema.inner.meta
      };
    }
    return schema.inner.toJSON();
  };
  const schema = new Schema({
    type: "lazy",
    builder,
    inner: { toJSON: toJSON2 }
  });
  return schema;
};
Schema.natural = function natural() {
  return Schema.number().step(1).min(0);
};
Schema.percent = function percent() {
  return Schema.number().step(0.01).min(0).max(1).role("slider");
};
Schema.date = function date() {
  return Schema.union([Schema.is(Date), Schema.transform(Schema.string().role("datetime"), (value, options) => {
    const date2 = new Date(value);
    if (isNaN(+date2)) throw new ValidationError(`invalid date "${value}"`, options);
    return date2;
  }, true)]);
};
Schema.regExp = function regExp(flag = "") {
  return Schema.union([Schema.is(RegExp), Schema.transform(Schema.string().role("regexp", { flag }), (value, options) => {
    try {
      return new RegExp(value, flag);
    } catch (e) {
      throw new ValidationError(e.message, options);
    }
  }, true)]);
};
Schema.arrayBuffer = function arrayBuffer(encoding) {
  return Schema.union([
    Schema.is(ArrayBuffer),
    Schema.is(SharedArrayBuffer),
    Schema.transform(Schema.any(), (value, options) => {
      if (Binary.isSource(value)) return Binary.fromSource(value);
      throw new ValidationError(`expected ArrayBufferSource but got ${value}`, options);
    }, true),
    ...encoding ? [Schema.transform(Schema.string(), (value, options) => {
      try {
        return encoding === "base64" ? Binary.fromBase64(value) : Binary.fromHex(value);
      } catch (e) {
        throw new ValidationError(e.message, options);
      }
    }, true)] : []
  ]);
};
Schema.extend("lazy", (data, schema, options, strict) => {
  if (!schema.inner[kSchema]) {
    schema.inner = schema.builder();
    schema.inner.meta = {
      ...schema.meta,
      ...schema.inner.meta
    };
    validateVolatileSchema(schema.inner, options.path, true);
  }
  return Schema.resolve(data, schema.inner, options, strict);
});
Schema.extend("any", (data) => {
  return [data];
});
Schema.extend("never", (data, _, options) => {
  throw new ValidationError(`expected nullable but got ${data}`, options);
});
Schema.extend("const", (data, { value }, options) => {
  if (deepEqual(data, value)) return [value];
  throw new ValidationError(`expected ${value} but got ${data}`, options);
});
function checkWithinRange(data, meta, description, options, skipMin = false) {
  const { max = Infinity, min = -Infinity } = meta;
  if (data > max) throw new ValidationError(`expected ${description} <= ${max} but got ${data}`, options);
  if (data < min && !skipMin) throw new ValidationError(`expected ${description} >= ${min} but got ${data}`, options);
}
Schema.extend("string", (data, { meta }, options) => {
  if (typeof data !== "string") throw new ValidationError(`expected string but got ${data}`, options);
  if (meta.pattern) {
    const regexp = new RegExp(meta.pattern.source, meta.pattern.flags);
    if (!regexp.test(data)) throw new ValidationError(`expect string to match regexp ${regexp}`, options);
  }
  checkWithinRange(data.length, meta, "string length", options);
  return [data];
});
function decimalShift(data, digits) {
  const str = data.toString();
  if (str.includes("e")) return data * Math.pow(10, digits);
  const index = str.indexOf(".");
  if (index === -1) return data * Math.pow(10, digits);
  const frac = str.slice(index + 1);
  const integer = str.slice(0, index);
  if (frac.length <= digits) return +(integer + frac.padEnd(digits, "0"));
  return +(integer + frac.slice(0, digits) + "." + frac.slice(digits));
}
function isMultipleOf(data, min, step) {
  step = Math.abs(step);
  if (!/^\d+\.\d+$/.test(step.toString())) return (data - min) % step === 0;
  const index = step.toString().indexOf(".");
  const digits = step.toString().slice(index + 1).length;
  return Math.abs(decimalShift(data, digits) - decimalShift(min, digits)) % decimalShift(step, digits) === 0;
}
Schema.extend("number", (data, { meta }, options) => {
  if (typeof data !== "number") throw new ValidationError(`expected number but got ${data}`, options);
  checkWithinRange(data, meta, "number", options);
  const { step } = meta;
  if (step && !isMultipleOf(data, meta.min ?? 0, step)) throw new ValidationError(`expected number multiple of ${step} but got ${data}`, options);
  return [data];
});
Schema.extend("boolean", (data, _, options) => {
  if (typeof data === "boolean") return [data];
  throw new ValidationError(`expected boolean but got ${data}`, options);
});
Schema.extend("bitset", (data, { bits, meta }, options) => {
  let value = 0, keys = [];
  if (typeof data === "number") {
    value = data;
    for (const key in bits) if (data & bits[key]) keys.push(key);
  } else if (Array.isArray(data)) {
    keys = data;
    for (const key of keys) {
      if (typeof key !== "string") throw new ValidationError(`expected string but got ${key}`, options);
      if (key in bits) value |= bits[key];
    }
  } else throw new ValidationError(`expected number or array but got ${data}`, options);
  if (value === meta.default) return [value];
  return [value, keys];
});
Schema.extend("function", (data, _, options) => {
  if (typeof data === "function") return [data];
  throw new ValidationError(`expected function but got ${data}`, options);
});
Schema.extend("is", (data, { constructor }, options) => {
  if (typeof constructor === "function") {
    if (data instanceof constructor) return [data];
    throw new ValidationError(`expected ${constructor.name} but got ${data}`, options);
  } else {
    if (isNullable(data)) throw new ValidationError(`expected ${constructor} but got ${data}`, options);
    let prototype = Object.getPrototypeOf(data);
    while (prototype) {
      if (prototype.constructor?.name === constructor) return [data];
      prototype = Object.getPrototypeOf(prototype);
    }
    throw new ValidationError(`expected ${constructor} but got ${data}`, options);
  }
});
function property(data, key, schema, options) {
  try {
    const [value, adapted] = Schema.resolve(data[key], schema, {
      ...options,
      path: [...options.path || [], key]
    });
    if (adapted !== void 0) data[key] = adapted;
    return value;
  } catch (e) {
    if (!options?.autofix) throw e;
    delete data[key];
    return schema.meta.volatile ? createVolatile(schema.meta.default) : schema.meta.default;
  }
}
Schema.extend("array", (data, { inner, meta }, options) => {
  if (!Array.isArray(data)) throw new ValidationError(`expected array but got ${data}`, options);
  checkWithinRange(data.length, meta, "array length", options, !isNullable(inner.meta.default));
  return [data.map((_, index) => property(data, index, inner, options))];
});
Schema.extend("dict", (data, { inner, sKey }, options, strict) => {
  if (!isPlainObject(data)) throw new ValidationError(`expected object but got ${data}`, options);
  const result = {};
  for (const key in data) {
    let rKey;
    try {
      rKey = Schema.resolve(key, sKey, options)[0];
    } catch (error) {
      if (strict) continue;
      throw error;
    }
    result[rKey] = property(data, key, inner, options);
    data[rKey] = data[key];
    if (key !== rKey) delete data[key];
  }
  return [result];
});
Schema.extend("tuple", (data, { list }, options, strict) => {
  if (!Array.isArray(data)) throw new ValidationError(`expected array but got ${data}`, options);
  const result = list.map((inner, index) => property(data, index, inner, options));
  if (strict) return [result];
  result.push(...data.slice(list.length));
  return [result];
});
function merge(result, data) {
  for (const key in data) {
    if (key in result) continue;
    result[key] = data[key];
  }
}
Schema.extend("object", (data, { dict }, options, strict) => {
  if (!isPlainObject(data)) throw new ValidationError(`expected object but got ${data}`, options);
  const result = {};
  for (const key in dict) {
    const value = property(data, key, dict[key], options);
    if (!isNullable(value) || key in data) result[key] = value;
  }
  if (!strict) merge(result, data);
  return [result];
});
Schema.extend("union", (data, { list, toString: toString2 }, options, strict) => {
  const messages = [];
  for (const inner of list) try {
    return Schema.resolve(data, inner, options, strict);
  } catch (error) {
    messages.push(error);
  }
  throw new ValidationError(`expected ${toString2()} but got ${JSON.stringify(data)}`, options);
});
Schema.extend("intersect", (data, { list, toString: toString2 }, options, strict) => {
  if (!list.length) return [data];
  let result;
  for (const inner of list) {
    const value = Schema.resolve(data, inner, options, true)[0];
    if (isNullable(value)) continue;
    if (isNullable(result)) result = value;
    else if (typeof result !== typeof value) throw new ValidationError(`expected ${toString2()} but got ${JSON.stringify(data)}`, options);
    else if (typeof value === "object") merge(result ??= {}, value);
    else if (result !== value) throw new ValidationError(`expected ${toString2()} but got ${JSON.stringify(data)}`, options);
  }
  if (!strict && isPlainObject(data)) merge(result, data);
  return [result];
});
Schema.extend("transform", (data, { inner, callback, preserve }, options) => {
  const [result, adapted = data] = Schema.resolve(data, inner, options, true);
  if (preserve) return [callback(result)];
  else return [callback(result), callback(adapted)];
});
var formatters = {};
function defineMethod(name2, keys, format) {
  formatters[name2] = format;
  Object.assign(Schema, { [name2](...args) {
    const schema = new Schema({ type: name2 });
    keys.forEach((key, index) => {
      switch (key) {
        case "sKey":
          schema.sKey = args[index] ?? Schema.string();
          break;
        case "inner":
          schema.inner = Schema.from(args[index]);
          break;
        case "list":
          schema.list = args[index].map(Schema.from);
          break;
        case "dict":
          schema.dict = mapValues(args[index], Schema.from);
          break;
        case "bits":
          schema.bits = {};
          for (const key2 in args[index]) {
            if (typeof args[index][key2] !== "number") continue;
            schema.bits[key2] = args[index][key2];
          }
          break;
        case "callback": {
          const callback = schema.callback = args[index];
          callback["toJSON"] ||= () => callback.toString();
          break;
        }
        case "constructor": {
          const constructor = schema.constructor = args[index];
          if (typeof constructor === "function") constructor["toJSON"] ||= () => constructor["name"];
          break;
        }
        default:
          schema[key] = args[index];
      }
    });
    if (name2 === "object" || name2 === "dict") schema.meta.default = {};
    else if (name2 === "array" || name2 === "tuple") schema.meta.default = [];
    else if (name2 === "bitset") schema.meta.default = 0;
    return schema;
  } });
}
defineMethod("is", ["constructor"], ({ constructor }) => {
  if (typeof constructor === "function") return constructor.name;
  else return constructor;
});
defineMethod("any", [], () => "any");
defineMethod("never", [], () => "never");
defineMethod("const", ["value"], ({ value }) => typeof value === "string" ? JSON.stringify(value) : value);
defineMethod("string", [], () => "string");
defineMethod("number", [], () => "number");
defineMethod("boolean", [], () => "boolean");
defineMethod("bitset", ["bits"], () => "bitset");
defineMethod("function", [], () => "function");
defineMethod("array", ["inner"], ({ inner }) => `${inner.toString(true)}[]`);
defineMethod("dict", ["inner", "sKey"], ({ inner, sKey }) => `{ [key: ${sKey.toString()}]: ${inner.toString()} }`);
defineMethod("tuple", ["list"], ({ list }) => `[${list.map((inner) => inner.toString()).join(", ")}]`);
defineMethod("object", ["dict"], ({ dict }) => {
  if (Object.keys(dict).length === 0) return "{}";
  return `{ ${Object.entries(dict).map(([key, inner]) => {
    return `${key}${inner.meta.required ? "" : "?"}: ${inner.toString()}`;
  }).join(", ")} }`;
});
defineMethod("union", ["list"], ({ list }, inline) => {
  const result = list.map(({ toString: format }) => format()).join(" | ");
  return inline ? `(${result})` : result;
});
defineMethod("intersect", ["list"], ({ list }) => {
  return `${list.map((inner) => inner.toString(true)).join(" & ")}`;
});
defineMethod("transform", [
  "inner",
  "callback",
  "preserve"
], ({ inner }, isInner) => inner.toString(isInner));

// src/adapter.ts
import { randomUUID as randomUUID2 } from "node:crypto";
import { request as httpsRequest } from "node:https";

// src/constants.ts
var name = "dsh-connect-codearts";
var PROVIDER = "codearts";
var PROVIDER_DISPLAY_NAME = "CodeArts";
var PLUGIN_VERSION = "0.1.0";
var ROUTE_PREFIX = "/plugins/dsh-connect-codearts";
var SIGNING_ALGORITHM = "SDK-HMAC-SHA256";
var BASE_URL = "https://snap-access.cn-north-4.myhuaweicloud.com";
var RESOURCE_URL = "https://opengw.developer.huaweicloud.com";
var EMPTY_BODY_SHA256 = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";
var UPSTREAM_PLUGIN_NAME = "snap_vscode";
var UPSTREAM_PLUGIN_VERSION = "26.9.101";
var UPSTREAM_LANGUAGE = "en-us";
var CHAT_PATH = "/api/v2/chat/completions";
var STATISTICS_PATH = "/snap-manager/v1/statistics/plugin";
var WELFARE_DELIVERY_PATH = "/v1/ops/delivery?channel=IDE";
var WELFARE_CLAIM_PATH = "/v1/ops/claim";
var WELFARE_CONFIRM_PATH = "/v1/ops/confirm";
var BENEFIT_CONFIG_PATH = "/api/v1/gateway/config";
var REASONING_EFFORTS = [
  { id: "none", name: "\u5173\u95ED" },
  { id: "minimal", name: "\u6700\u4F4E" },
  { id: "low", name: "\u4F4E" },
  { id: "medium", name: "\u4E2D" },
  { id: "high", name: "\u9AD8" },
  { id: "xhigh", name: "\u6781\u9AD8" },
  { id: "max", name: "\u6700\u9AD8" }
];
var REASONING_EFFORT_IDS = REASONING_EFFORTS.map((effort) => effort.id);
var REASONING_EFFORT_LABELS = Object.fromEntries(REASONING_EFFORTS.map((effort) => [effort.id, effort.name]));
function normalizeEffortId(value) {
  const raw = String(value ?? "").trim().toLowerCase().replace(/[\s_-]+/g, "");
  if (!raw) return "";
  if (raw === "off" || raw === "none" || raw === "disabled") return "none";
  if (raw === "xhigh" || raw === "extrahigh") return "xhigh";
  if (REASONING_EFFORT_IDS.includes(raw)) return raw;
  return "";
}
var STREAM_IDLE_TIMEOUT_MS = 3e5;
var CREDIT_WINDOW_MS = 7 * 24 * 60 * 60 * 1e3;
var ESTIMATE_GUARD_MS = 60 * 1e3;
var MAX_TOKEN_LENGTH = 8192;
var MAX_OUTPUT_TOKENS = 65536;
var MAX_REQUEST_BYTES = 6 * 1024 * 1024;
var MAX_RESPONSE_BYTES = 4 * 1024 * 1024;
var MAX_CATALOG_BYTES = 16 * 1024 * 1024;
var THINKING_RESERVE = 1024;
var MAX_TOOL_CALLS = 64;
var CATALOG_TTL_MS = 5 * 60 * 1e3;
var CREDIT_CACHE_TTL_MS = 10 * 60 * 1e3;
var WELFARE_CACHE_TTL_MS = 5 * 60 * 1e3;
var WELFARE_DAY_OFFSET_MS = 8 * 60 * 60 * 1e3;
var WELFARE_MIN_GAP_MS = 10 * 60 * 1e3;
var WELFARE_MAX_ATTEMPTS = 6;
var WELFARE_LEDGER_VERSION = 2;
var STS_HOST = "https://sts.cn-north-4.myhuaweicloud.com";
var PORTAL_HOST = "https://codearts.huaweicloud.com/portal";
var OAUTH_CLIENT_ID = "codearts";
var OAUTH_PLUGIN_NAME = "snap_AIIDE";
var OAUTH_PLUGIN_VERSION = "5.1.0";
var OAUTH_REDIRECT_PATH = "/oauth/callback";
var OAUTH_TOKEN_PATH = "/v1/oauth2/tokens";
var OAUTH_STATE_TTL_MS = 10 * 60 * 1e3;

// src/signing.ts
import { createHash, createHmac } from "node:crypto";
var URI_UNRESERVED = /[A-Za-z0-9\-_.!~*'()]/;
var FORM_UNRESERVED = /[A-Za-z0-9\-_.~]/;
function pct(value, unreserved) {
  let out = "";
  for (const byte of Buffer.from(String(value), "utf8")) {
    const ch = String.fromCharCode(byte);
    if (unreserved.test(ch)) out += ch;
    else out += "%" + byte.toString(16).toUpperCase().padStart(2, "0");
  }
  return out;
}
function sha256Hex(value) {
  return createHash("sha256").update(value).digest("hex");
}
function hmacHex(secret, value) {
  return createHmac("sha256", secret).update(value).digest("hex");
}
function formEncode(value) {
  let out = "";
  for (const byte of Buffer.from(String(value), "utf8")) {
    const ch = String.fromCharCode(byte);
    if (FORM_UNRESERVED.test(ch)) out += ch;
    else if (ch === " ") out += "+";
    else out += "%" + byte.toString(16).toUpperCase().padStart(2, "0");
  }
  return out;
}
function decode(value) {
  try {
    return decodeURIComponent(String(value).replace(/\+/g, " "));
  } catch {
    return String(value).replace(/\+/g, " ");
  }
}
function canonicalUriOf(url) {
  const parsed = new URL(url);
  const path = parsed.pathname || "/";
  const segments = path.split("/").map((segment) => pct(decode(segment), URI_UNRESERVED));
  let out = segments.join("/");
  if (!out.startsWith("/")) out = "/" + out;
  if (!out.endsWith("/")) out += "/";
  return out;
}
function canonicalQueryOf(url) {
  const raw = new URL(url).search.replace(/^\?/, "");
  if (!raw) return "";
  const rows = [];
  for (const part of raw.split("&")) {
    if (!part || part.includes(";")) continue;
    const eq = part.indexOf("=");
    const key = eq < 0 ? part : part.slice(0, eq);
    const value = eq < 0 ? "" : part.slice(eq + 1);
    rows.push([pct(decode(key), URI_UNRESERVED), pct(decode(value), URI_UNRESERVED)]);
  }
  rows.sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0);
  return rows.map(([key, value]) => key + "=" + value).join("&");
}
function sdkDateOf(headers) {
  const found = headers.find(([k]) => k.toLowerCase() === "x-sdk-date");
  if (found && found[1]) return found[1];
  return (/* @__PURE__ */ new Date()).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}
function signRequest(method, url, headers, body, credential, includeHost = false, options = {}) {
  const out = headers.map(([k, v]) => [String(k), String(v)]);
  const upsert = (key, value) => {
    const i = out.findIndex(([k]) => k.toLowerCase() === key.toLowerCase());
    if (i >= 0) out[i][1] = value;
    else out.push([key, value]);
  };
  if (!options.domainless && credential.securityToken) upsert("X-Security-Token", credential.securityToken);
  if (!options.domainless && credential.domainId) upsert("X-Domain-Id", credential.domainId);
  const date2 = sdkDateOf(out);
  upsert("X-Sdk-Date", date2);
  if (includeHost) upsert("Host", new URL(url).host);
  const bodyBytes = Buffer.isBuffer(body) ? body : Buffer.from(typeof body === "string" ? body : JSON.stringify(body ?? {}), "utf8");
  const verb = String(method).toUpperCase();
  const override = out.find(([k]) => k.toLowerCase() === "x-sdk-content-sha256")?.[1];
  const payloadHash = override && String(override).length > 0 ? String(override) : verb === "POST" || verb === "PUT" || verb === "PATCH" ? sha256Hex(bodyBytes) : EMPTY_BODY_SHA256;
  upsert("X-Sdk-Content-Sha256", payloadHash);
  const signed = out.map(([k]) => k.toLowerCase()).sort().join(";");
  const canonicalHeaders = out.slice().sort((a, b) => a[0].toLowerCase().localeCompare(b[0].toLowerCase())).map(([k, v]) => k.toLowerCase() + ":" + String(v).trim().replace(/\s+/g, " ") + "\n").join("");
  const canonicalRequest = [
    verb,
    canonicalUriOf(url),
    canonicalQueryOf(url),
    canonicalHeaders,
    signed,
    payloadHash
  ].join("\n");
  const stringToSign = [SIGNING_ALGORITHM, date2, sha256Hex(canonicalRequest)].join("\n");
  const signature = hmacHex(credential.secretAccessKey, stringToSign);
  upsert(
    "Authorization",
    SIGNING_ALGORITHM + " Access=" + credential.accessKeyId + ", SignedHeaders=" + signed + ", Signature=" + signature
  );
  return out;
}

// src/store.ts
import { createDecipheriv, createHash as createHash3, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { homedir } from "node:os";

// src/oauth.ts
import { createHash as createHash2, generateKeyPairSync, randomBytes, sign as cryptoSign } from "node:crypto";
function base64url(input) {
  return Buffer.from(input).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function generatePkcePair() {
  const codeVerifier = base64url(randomBytes(32));
  const codeChallenge = base64url(createHash2("sha256").update(codeVerifier).digest());
  return { codeVerifier, codeChallenge, codeChallengeMethod: "S256" };
}
function generateDpopKeyPair() {
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  return {
    privateKey: privateKey.export({ format: "pem", type: "pkcs8" }).toString(),
    publicKey: publicKey.export({ format: "jwk" })
  };
}
function createDpopProof(dpopKeyPair, method, url) {
  const header = { alg: "ES256", typ: "dpop+jwt", jwk: dpopKeyPair.publicKey };
  const payload = {
    htm: method.toUpperCase(),
    htu: url,
    iat: Math.floor(Date.now() / 1e3),
    jti: randomBytes(16).toString("hex")
  };
  const signingInput = base64url(JSON.stringify(header)) + "." + base64url(JSON.stringify(payload));
  const signature = cryptoSign("sha256", Buffer.from(signingInput), {
    key: dpopKeyPair.privateKey,
    dsaEncoding: "ieee-p1363"
  });
  return signingInput + "." + base64url(signature);
}
function buildAuthorizeUrl(options = {}) {
  const clientId = options.clientId || OAUTH_CLIENT_ID;
  const params = new URLSearchParams({
    theme: "2",
    locale: "zh-cn",
    uri_scheme: clientId,
    client_id: clientId,
    port: String(options.port ?? 43123),
    code_challenge: options.codeChallenge,
    code_challenge_method: "SHA-256",
    ticket_id: options.ticketId,
    "plugin-name": options.pluginName || OAUTH_PLUGIN_NAME,
    "plugin-version": options.pluginVersion || OAUTH_PLUGIN_VERSION
  });
  return (options.portalHost || PORTAL_HOST) + "/authorize?" + params.toString();
}
function parseExpiryMs(value) {
  if (!value) return 0;
  const parsed = Date.parse(String(value));
  return Number.isFinite(parsed) ? parsed : 0;
}
function tokenToCredential(json3, context = {}) {
  const cred = json3?.credentials ?? {};
  const accessKeyId = String(cred.access_key_id ?? cred.AccessKeyID ?? "").trim();
  const secretAccessKey = String(cred.secret_access_key ?? cred.SecretAccessKey ?? "").trim();
  const securityToken = String(cred.security_token ?? cred.SecurityToken ?? "").trim();
  if (!accessKeyId || !secretAccessKey) {
    throw new Error("CodeArts \u4EE4\u724C\u54CD\u5E94\u7F3A\u5C11 AK/SK\uFF1A" + JSON.stringify(Object.keys(cred || {})));
  }
  return {
    accessKeyId,
    secretAccessKey,
    securityToken,
    expiresAt: parseExpiryMs(cred.expiration) || Date.now() + 2 * 60 * 60 * 1e3,
    refreshToken: String(json3?.refresh_token ?? json3?.RefreshToken ?? context.refreshToken ?? ""),
    userId: String(json3?.user_id ?? context.userId ?? ""),
    userName: String(json3?.user_name ?? context.userName ?? ""),
    domainId: String(json3?.domain_id ?? context.domainId ?? ""),
    clientId: context.clientId || OAUTH_CLIENT_ID,
    loginType: "oauth-web"
  };
}
async function postToken(params) {
  const url = STS_HOST + OAUTH_TOKEN_PATH;
  let lastError;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          DPoP: createDpopProof(params.dpopKeyPair, "POST", url)
        },
        body: new URLSearchParams(params.body).toString()
      });
      const text = await response.text();
      if (!response.ok) {
        const permanent = response.status === 400 || response.status === 401 || response.status === 403;
        lastError = new Error("CodeArts \u4EE4\u724C\u63A5\u53E3\u8FD4\u56DE HTTP " + response.status + "\uFF1A" + text.slice(0, 300));
        lastError.permanent = permanent;
        if (permanent) throw lastError;
        continue;
      }
      try {
        return JSON.parse(text);
      } catch {
        throw new Error("CodeArts \u4EE4\u724C\u63A5\u53E3\u8FD4\u56DE\u975E JSON\uFF1A" + text.slice(0, 200));
      }
    } catch (error) {
      lastError = error;
      if (error?.permanent) throw error;
      if (attempt === 2) break;
      await new Promise((resolve2) => setTimeout(resolve2, 250 * (attempt + 1)));
    }
  }
  throw lastError || new Error("CodeArts \u4EE4\u724C\u63A5\u53E3\u8BF7\u6C42\u5931\u8D25");
}
async function exchangeAuthorizationCode(options) {
  const json3 = await postToken({
    dpopKeyPair: options.dpopKeyPair,
    body: {
      client_id: options.clientId || OAUTH_CLIENT_ID,
      code: options.code,
      code_verifier: options.codeVerifier,
      grant_type: "authorization_code",
      redirect_uri: options.redirectUri || "http://127.0.0.1:" + (options.port ?? 43123) + OAUTH_REDIRECT_PATH
    }
  });
  return tokenToCredential(json3, {
    clientId: options.clientId || OAUTH_CLIENT_ID,
    refreshToken: ""
  });
}
async function refreshWithDpop(options) {
  const json3 = await postToken({
    dpopKeyPair: options.dpopKeyPair,
    body: {
      client_id: options.clientId || OAUTH_CLIENT_ID,
      code_verifier: options.codeVerifier,
      grant_type: "refresh_token",
      refresh_token: options.refreshToken
    }
  });
  return tokenToCredential(json3, {
    clientId: options.clientId || OAUTH_CLIENT_ID,
    refreshToken: options.refreshToken,
    userId: options.userId,
    userName: options.userName,
    domainId: options.domainId
  });
}
function extractCodeFromCallback(input) {
  const raw = String(input ?? "").trim();
  if (!raw) throw new Error("\u56DE\u8C03\u5730\u5740\u4E3A\u7A7A");
  if (!/^https?:\/\//i.test(raw) && !raw.includes("code=")) {
    if (/^[A-Za-z0-9._~-]{8,}$/.test(raw)) return raw;
    throw new Error("\u672A\u8BC6\u522B\u5230\u6388\u6743\u7801\uFF1A\u8BF7\u7C98\u8D34\u6D4F\u89C8\u5668\u5730\u5740\u680F\u91CC\u7684\u5B8C\u6574\u56DE\u8C03\u5730\u5740");
  }
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("\u56DE\u8C03\u5730\u5740\u4E0D\u662F\u5408\u6CD5 URL");
  }
  const code = url.searchParams.get("code");
  if (!code) {
    const error = url.searchParams.get("error");
    if (error) throw new Error("CodeArts \u6388\u6743\u88AB\u62D2\u7EDD\uFF1A" + error + " " + (url.searchParams.get("error_description") ?? ""));
    throw new Error("\u56DE\u8C03\u5730\u5740\u91CC\u6CA1\u6709 code \u53C2\u6570");
  }
  return code;
}
function cookieHeaderOf(cookies) {
  return cookies.map((cookie) => cookie.name + "=" + cookie.value).join("; ");
}
async function authorizeWithCookies(options) {
  const authorizeUrl = buildAuthorizeUrl({
    codeChallenge: options.codeChallenge,
    ticketId: options.ticketId,
    port: options.port ?? 43123,
    clientId: options.clientId,
    portalHost: options.portalHost,
    pluginName: options.pluginName,
    pluginVersion: options.pluginVersion
  });
  const cookieHeader = cookieHeaderOf(options.cookies);
  let current = authorizeUrl;
  for (let hop = 0; hop < 10; hop += 1) {
    const response = await fetch(current, {
      method: "GET",
      redirect: "manual",
      headers: {
        Cookie: cookieHeader,
        Accept: "text/html,application/json;q=0.9",
        "User-Agent": "CodeArts-DSH-OAuth/1.0"
      }
    });
    const location = response.headers.get("location");
    if (!location) {
      const body = (await response.text().catch(() => "")).slice(0, 200);
      throw new Error("CodeArts \u6388\u6743\u9875\u672A\u8DF3\u8F6C\uFF08HTTP " + response.status + "\uFF09\uFF1ACookie \u53EF\u80FD\u5DF2\u5931\u6548" + (body ? "\uFF1A" + body : ""));
    }
    const next = new URL(location, current).toString();
    if (next.includes("code=") || next.includes("error=")) {
      return { authorizeUrl, callbackUrl: next, code: extractCodeFromCallback(next) };
    }
    current = next;
  }
  throw new Error("CodeArts \u6388\u6743\u94FE\u8DF3\u8F6C\u6B21\u6570\u8FC7\u591A\uFF0CCookie \u53EF\u80FD\u5DF2\u5931\u6548");
}

// src/store.ts
function safeErrorMessage(error) {
  const raw = error instanceof Error ? error.message : String(error ?? "unknown error");
  return raw.replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, "[redacted-jwt]").replace(/(\b(?:token|access_token|refresh_token|accessToken|refreshToken|secretAccessKey|secretKey|authorization)\s*[:=]\s*)["']?[^\s"',}]+["']?/gi, "$1[redacted]");
}
function dshRootDir() {
  return process.env.DSH_STATE_DIR || process.env.XDG_STATE_HOME || join(homedir(), ".dsh");
}
function stateDir() {
  return join(dshRootDir(), "dsh-connect-codearts");
}
function credentialPath() {
  return join(stateDir(), "credential.json");
}
function accountsPath() {
  return join(stateDir(), "accounts.json");
}
function ledgerPath() {
  return join(stateDir(), "ledger.json");
}
function atomicWrite(file, value, mode = 384) {
  mkdirSync(dirname(file), { recursive: true });
  const tmp = file + ".tmp-" + process.pid + "-" + randomUUID();
  writeFileSync(tmp, JSON.stringify(value, null, 2), { encoding: "utf8", mode });
  renameSync(tmp, file);
}
function readJson(file, fallback) {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
}
function tokenTail(value) {
  const raw = String(value ?? "").trim();
  return raw.length > 8 ? raw.slice(-4) : raw.slice(-6);
}
function identityOf(credential) {
  const row = credential ?? {};
  if (row.id && typeof row.id === "string" && row.id.startsWith("codearts-web-")) return row.id;
  const domain = String(row.domainId ?? row.domain_id ?? "").trim();
  const user = String(row.userId ?? row.user_id ?? "").trim();
  if (domain || user) {
    return "codearts-" + domain + "-" + user;
  }
  return "codearts-ak-" + tokenTail(row.accessKeyId ?? row.access_key_id ?? row.accessKey);
}
function sessionIdentityOf(credential) {
  const row = credential ?? {};
  const domain = String(row.domainId ?? row.domain_id ?? "").trim();
  const user = String(row.userId ?? row.user_id ?? "").trim();
  if (domain || user) return domain + ":" + user;
  const name2 = String(row.userName ?? row.user_name ?? "").trim();
  if (name2) return name2;
  return String(row.accessKeyId ?? row.access_key_id ?? row.accessKey ?? "").trim();
}
function displayNameOf(credential) {
  if (!credential) return "";
  const name2 = String(credential.userName ?? credential.label ?? "").trim();
  if (name2) return name2;
  const tail = tokenTail(credential.accessKeyId);
  return tail ? "AK \xB7\xB7\xB7" + tail : identityOf(credential);
}
function redactCredential(credential) {
  if (!credential) return { configured: false };
  const expiresAt = credential.expiresAt || null;
  return {
    configured: true,
    identity: identityOf(credential),
    name: displayNameOf(credential),
    source: credential.source || "manual",
    tokenTail: tokenTail(credential.accessKeyId),
    expiresAt,
    expired: Boolean(expiresAt && expiresAt <= Date.now()),
    hasSecurityToken: Boolean(credential.securityToken),
    hasRefreshToken: Boolean(credential.refreshToken),
    hasDpop: Boolean(credential.oauthContext?.dpopKeyPair || credential.dpopPrivateKey),
    hasWebCookies: Array.isArray(credential.webCookies) && credential.webCookies.length > 0,
    cookieCount: Array.isArray(credential.webCookies) ? credential.webCookies.length : 0,
    canRefresh: Boolean(credential.refreshToken && credential.oauthContext?.pkcePair?.codeVerifier),
    needsRelogin: Boolean(credential.needsRelogin),
    needsReloginReason: credential.needsReloginReason ?? null,
    updatedAt: credential.updatedAt ?? null
  };
}
var COOKIE_IDENTITY_NAMES = {
  maskedUser: ["masked_user", "maskeduser"],
  maskedPhone: ["masked_phone", "maskedphone"],
  sessionId: ["SessionID", "sessionid", "session_id", "cftk", "hwssosec"],
  userName: ["user_name", "username", "login_name", "loginname"],
  userId: ["user_id", "userid", "hw_user_id"],
  domainId: ["domain_id", "domainid", "hw_domain_id"]
};
function isCookieRow(value) {
  return Boolean(
    value && typeof value === "object" && typeof value.name === "string" && value.name.trim() !== "" && typeof value.value === "string" && (typeof value.domain === "string" || typeof value.hostOnly === "boolean" || typeof value.path === "string" || typeof value.expirationDate === "number")
  );
}
function parseCookieExport(input) {
  let payload = input;
  if (typeof payload === "string") {
    const text = payload.trim();
    if (!text) throw new Error("Cookie \u5BFC\u5165\u5185\u5BB9\u4E3A\u7A7A");
    try {
      payload = JSON.parse(text);
    } catch {
      payload = parseNetscapeCookies(text);
      if (!payload.length) throw new Error("Cookie JSON \u89E3\u6790\u5931\u8D25\uFF1A\u65E2\u4E0D\u662F\u5408\u6CD5 JSON\uFF0C\u4E5F\u4E0D\u662F Netscape cookies.txt");
    }
  }
  let rows = [];
  if (Array.isArray(payload)) rows = payload;
  else if (payload && Array.isArray(payload.cookies)) rows = payload.cookies;
  else if (payload && typeof payload === "object") {
    const flat = payload.name && payload.value ? [payload] : Object.entries(payload).map(([name2, value]) => ({ name: name2, value }));
    rows = flat;
  }
  const cookies = rows.filter(isCookieRow).map((row) => {
    const out = {
      name: String(row.name),
      value: String(row.value ?? ""),
      domain: String(row.domain ?? ""),
      path: String(row.path ?? "/")
    };
    if (row.secure === true) out.secure = true;
    if (row.httpOnly === true) out.httpOnly = true;
    if (typeof row.expirationDate === "number" && Number.isFinite(row.expirationDate)) out.expirationDate = row.expirationDate;
    return out;
  });
  if (cookies.length === 0) {
    throw new Error("\u672A\u8BC6\u522B\u5230 Cookie\uFF1A\u8BF7\u7C98\u8D34 Cookie-Editor / EditThisCookie \u5BFC\u51FA\u7684 JSON \u6570\u7EC4");
  }
  return cookies;
}
function parseNetscapeCookies(text) {
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const parts = trimmed.split(/\t/);
    if (parts.length < 7) continue;
    const [domain, , cookiePath, secure, expiry, name2, value] = parts;
    out.push({
      domain: String(domain).replace(/^#HttpOnly_/, ""),
      path: cookiePath || "/",
      secure: String(secure).toUpperCase() === "TRUE",
      expirationDate: Number(expiry) > 0 ? Number(expiry) : void 0,
      name: name2,
      value
    });
  }
  return out;
}
function cookieValueOf(cookies, names) {
  for (const name2 of names) {
    const hit = cookies.find((c) => c.name.toLowerCase() === String(name2).toLowerCase() && c.value !== "");
    if (hit) return hit.value;
  }
  return "";
}
function cookieIdentityOf(cookies) {
  return {
    maskedUser: cookieValueOf(cookies, COOKIE_IDENTITY_NAMES.maskedUser),
    maskedPhone: cookieValueOf(cookies, COOKIE_IDENTITY_NAMES.maskedPhone),
    sessionId: cookieValueOf(cookies, COOKIE_IDENTITY_NAMES.sessionId),
    userName: cookieValueOf(cookies, COOKIE_IDENTITY_NAMES.userName),
    userId: cookieValueOf(cookies, COOKIE_IDENTITY_NAMES.userId),
    domainId: cookieValueOf(cookies, COOKIE_IDENTITY_NAMES.domainId)
  };
}
function normalizeCookieSession(input, meta = {}) {
  const cookies = parseCookieExport(input);
  const identity = cookieIdentityOf(cookies);
  const label = identity.maskedUser || identity.userName || identity.maskedPhone || "\u7F51\u9875\u4F1A\u8BDD";
  const seed = identity.sessionId || identity.userId || identity.domainId || JSON.stringify(cookies.map((c) => c.name));
  const id = "codearts-web-" + createHash3("sha256").update(seed).digest("hex").slice(0, 12);
  return {
    id,
    accessKeyId: "",
    secretAccessKey: "",
    securityToken: "",
    refreshToken: "",
    expiresAt: 0,
    domainId: identity.domainId,
    userId: identity.userId,
    userName: label,
    loginType: "web-cookie",
    clientId: "",
    oauthContext: null,
    webCookies: cookies,
    source: meta.source || "cookie",
    needsRelogin: false,
    needsReloginReason: null,
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
}
var ALIASES = {
  accessKeyId: ["access_key_id", "accesskeyid", "accesskey", "ak", "access key id", "access"],
  secretAccessKey: ["secret_access_key", "secretaccesskey", "secretkey", "sk", "secret key", "secret"],
  securityToken: ["security_token", "securitytoken", "sts", "token"],
  refreshToken: ["refresh_token", "refreshtoken"],
  expiresAt: ["expires_at", "expiration", "expiresat"],
  domainId: ["domain_id", "domainid", "domain"],
  userId: ["user_id", "userid"],
  userName: ["user_name", "username", "label"]
};
function normalizedKey(key) {
  return String(key ?? "").toLowerCase().replace(/[\s_-]/g, "");
}
function findAlias(input, aliases) {
  for (const alias of aliases) {
    const normalized = normalizedKey(alias);
    if (input[alias] !== void 0 && input[alias] !== "") return input[alias];
    const found = Object.keys(input).find((key) => normalizedKey(key) === normalized && input[key] !== "");
    if (found) return input[found];
  }
  return void 0;
}
function parseExpiry(value) {
  if (value === void 0 || value === null || value === "") return 0;
  if (typeof value === "number" && Number.isFinite(value)) return value < 1e12 ? value * 1e3 : value;
  const numeric = Number(value);
  if (Number.isFinite(numeric)) return numeric < 1e12 ? numeric * 1e3 : numeric;
  const parsed = Date.parse(String(value));
  return Number.isFinite(parsed) ? parsed : 0;
}
function normalizeCredential(input, meta = {}) {
  const row = input && typeof input === "object" ? input : String(input ?? "");
  let source = row;
  if (typeof row === "string") {
    const text = row.trim();
    if (text.startsWith("{")) {
      try {
        const parsed = JSON.parse(text);
        if (parsed && typeof parsed === "object") source = parsed;
      } catch {
      }
    }
    if (typeof source === "string") {
      const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
      source = {};
      for (const line of lines) {
        const match = line.match(/^([^:=]+)[:=]\s*(.+)$/);
        if (match) source[match[1].trim()] = match[2].trim();
        else {
          const parts = line.split(/\s+/);
          if (!source.accessKeyId) source.accessKeyId = parts.shift();
          if (!source.secretAccessKey && parts.length) source.secretAccessKey = parts.shift();
        }
      }
    }
  }
  if (source && typeof source === "object" && source.session && typeof source.session === "object") {
    source = {
      ...source.session,
      oauthContext: source.loginContext ?? source.oauthContext ?? source.oauth_context ?? null
    };
  }
  const rawOauth = source.oauthContext ?? source.oauth_context ?? null;
  const oauthContext = rawOauth && typeof rawOauth === "object" ? rawOauth : source.dpopPrivateKey || source.dpop_key_pair ? { dpopKeyPair: source.dpopPrivateKey ?? source.dpop_key_pair } : null;
  const credential = {
    id: String(source.id || "").trim() || void 0,
    accessKeyId: String(findAlias(source, ALIASES.accessKeyId) ?? "").trim(),
    secretAccessKey: String(findAlias(source, ALIASES.secretAccessKey) ?? "").trim(),
    securityToken: String(findAlias(source, ALIASES.securityToken) ?? "").trim(),
    refreshToken: String(findAlias(source, ALIASES.refreshToken) ?? "").trim(),
    expiresAt: parseExpiry(findAlias(source, ALIASES.expiresAt)),
    domainId: String(findAlias(source, ALIASES.domainId) ?? "").trim(),
    userId: String(findAlias(source, ALIASES.userId) ?? "").trim(),
    userName: String(findAlias(source, ALIASES.userName) ?? "").trim(),
    loginType: String(source.loginType ?? source.login_type ?? ""),
    clientId: String(source.clientId ?? source.client_id ?? "").trim(),
    oauthContext,
    source: meta.source || source.source || "manual",
    needsRelogin: false,
    needsReloginReason: null,
    createdAt: Number(source.createdAt) || Date.now(),
    updatedAt: Date.now()
  };
  credential.id = identityOf(credential);
  for (const key of ["accessKeyId", "secretAccessKey", "securityToken"]) {
    if (credential[key].length > MAX_TOKEN_LENGTH) throw new Error("CodeArts \u51ED\u636E\u5B57\u6BB5\u8D85\u8FC7 " + MAX_TOKEN_LENGTH + " \u5B57\u7B26");
  }
  if (!credential.accessKeyId || !credential.secretAccessKey) {
    throw new Error("Access Key ID and Secret Access Key are required");
  }
  return credential;
}
var dpapiMasterKeyCache = /* @__PURE__ */ new Map();
function windowsDpapiUnprotectBase64(blobB64) {
  if (process.platform !== "win32" || !blobB64) return null;
  if (!/^[A-Za-z0-9+/=]+$/.test(blobB64)) return null;
  const ps = [
    "Add-Type -AssemblyName System.Security;",
    '$blob=[Convert]::FromBase64String("' + blobB64 + '");',
    "$plain=[System.Security.Cryptography.ProtectedData]::Unprotect($blob,$null,[System.Security.Cryptography.DataProtectionScope]::CurrentUser);",
    "[Convert]::ToBase64String($plain)"
  ].join(" ");
  const out = execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", ps], {
    encoding: "utf8",
    windowsHide: true,
    timeout: 8e3
  }).trim();
  return out ? Buffer.from(out, "base64") : null;
}
function getElectronMasterKey(userDataDir) {
  const localStatePath = join(userDataDir, "Local State");
  if (!existsSync(localStatePath)) return null;
  const ls = readJson(localStatePath, null);
  const encKeyB64 = ls?.os_crypt?.encrypted_key;
  if (typeof encKeyB64 !== "string" || !encKeyB64) return null;
  const cached = dpapiMasterKeyCache.get(localStatePath);
  if (cached && cached.encKeyB64 === encKeyB64) return cached.key;
  const raw = Buffer.from(encKeyB64, "base64");
  if (raw.subarray(0, 5).toString("ascii") !== "DPAPI") return null;
  const key = windowsDpapiUnprotectBase64(raw.subarray(5).toString("base64"));
  if (key && key.length === 32) {
    dpapiMasterKeyCache.set(localStatePath, { encKeyB64, key });
    return key;
  }
  return null;
}
function decryptCodeArtsSecretFile(encPath, userDataDir) {
  const b64 = readFileSync(encPath, "utf8").trim();
  if (!b64) return null;
  const buf = Buffer.from(b64, "base64");
  if (buf.length < 20) return null;
  const magic = buf.subarray(0, 3).toString("ascii");
  if (magic === "v10" || magic === "v11") {
    const masterKey = getElectronMasterKey(userDataDir);
    if (!masterKey) return null;
    const nonce = buf.subarray(3, 15);
    const ct = buf.subarray(15, buf.length - 16);
    const tag = buf.subarray(buf.length - 16);
    const decipher = createDecipheriv("aes-256-gcm", masterKey, nonce);
    decipher.setAuthTag(tag);
    const plain = Buffer.concat([decipher.update(ct), decipher.final()]).toString("utf8");
    return JSON.parse(plain);
  }
  const plainBuf = windowsDpapiUnprotectBase64(buf.toString("base64"));
  return plainBuf ? JSON.parse(plainBuf.toString("utf8")) : null;
}
function codeArtsDesktopUserDataDirs() {
  const dirs = [];
  if (process.platform === "win32") {
    const appData = process.env.APPDATA || join(homedir(), "AppData", "Roaming");
    dirs.push(join(appData, "codearts"));
  } else if (process.platform === "darwin") {
    dirs.push(join(homedir(), "Library", "Application Support", "codearts"));
  } else {
    dirs.push(join(process.env.XDG_CONFIG_HOME || join(homedir(), ".config"), "codearts"));
  }
  return dirs.filter((d, i) => dirs.indexOf(d) === i);
}
function desktopEncCandidatePaths() {
  const knownKeys = ["authSession:cn-north-4", "authSession:default"];
  const preferredHashes = knownKeys.map((k) => createHash3("sha256").update(k).digest("hex") + ".enc");
  const results = [];
  for (const userDataDir of codeArtsDesktopUserDataDirs()) {
    const secretDir = join(userDataDir, "secretStorage");
    if (!existsSync(secretDir)) continue;
    let names = [];
    try {
      names = readdirSync(secretDir).filter((n) => n.endsWith(".enc"));
    } catch {
      continue;
    }
    names.sort((a, b) => {
      const ia = preferredHashes.indexOf(a);
      const ib = preferredHashes.indexOf(b);
      if (ia !== -1 || ib !== -1) return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
      return a.localeCompare(b);
    });
    for (const file of names) {
      const full = join(secretDir, file);
      try {
        if (statSync(full).size > 65536) continue;
      } catch {
        continue;
      }
      results.push({ file: full, userDataDir });
    }
  }
  return results;
}
function desktopJsonCandidatePaths() {
  const list = [join(dshRootDir(), ".codearts-auth.json")];
  const homeAuth = join(homedir(), ".dsh", ".codearts-auth.json");
  if (!list.includes(homeAuth)) list.push(homeAuth);
  return list;
}
var CodeArtsCredentialStore = class {
  constructor() {
    this.accounts = [];
    this.activeId = "";
    this.current = null;
    this.reloadFromDisk();
  }
  reloadFromDisk() {
    const legacy = readJson(credentialPath(), null);
    const vault = readJson(accountsPath(), null);
    if (vault && Array.isArray(vault.accounts)) {
      this.accounts = vault.accounts.filter((item) => item && item.accessKeyId && item.secretAccessKey);
      this.activeId = typeof vault.activeId === "string" ? vault.activeId : "";
    } else if (legacy && legacy.accessKeyId && legacy.secretAccessKey) {
      const normalized = { ...legacy, id: legacy.id || identityOf(legacy), source: legacy.source || "manual" };
      this.accounts = [normalized];
      this.activeId = normalized.id;
      atomicWrite(accountsPath(), { activeId: this.activeId, accounts: this.accounts });
    } else {
      this.accounts = [];
      this.activeId = "";
    }
    this.current = this.accounts.find((a) => a.id === this.activeId) || this.accounts[0] || legacy || null;
    if (this.current && !this.activeId) this.activeId = this.current.id || identityOf(this.current);
  }
  persistAll() {
    if (this.current) {
      atomicWrite(credentialPath(), this.current);
    }
    atomicWrite(accountsPath(), { activeId: this.activeId, accounts: this.accounts });
  }
  get() {
    return this.current;
  }
  getActiveId() {
    return this.activeId || (this.current ? identityOf(this.current) : "");
  }
  listAccounts() {
    const active = this.getActiveId();
    return this.accounts.map((acc) => {
      const id = acc.id || identityOf(acc);
      const expiresAt = acc.expiresAt || null;
      return {
        id,
        label: displayNameOf(acc),
        source: acc.source || "manual",
        accessKeyTail: tokenTail(acc.accessKeyId),
        domainId: acc.domainId || "",
        userId: acc.userId || "",
        userName: acc.userName || "",
        expiresAt: expiresAt || void 0,
        expired: Boolean(expiresAt && expiresAt <= Date.now()),
        canRefresh: Boolean(acc.refreshToken && acc.oauthContext?.pkcePair?.codeVerifier),
        hasWebCookies: Array.isArray(acc.webCookies) && acc.webCookies.length > 0,
        cookieCount: Array.isArray(acc.webCookies) ? acc.webCookies.length : 0,
        needsRelogin: Boolean(acc.needsRelogin),
        needsReloginReason: acc.needsReloginReason ?? null,
        updatedAt: acc.updatedAt || void 0,
        current: id === active
      };
    });
  }
  set(input, meta = {}) {
    const credential = normalizeCredential(input, meta);
    const id = credential.id || identityOf(credential);
    credential.id = id;
    const idx = this.accounts.findIndex((a) => (a.id || identityOf(a)) === id);
    if (idx >= 0) {
      credential.createdAt = this.accounts[idx].createdAt || credential.createdAt;
      this.accounts[idx] = credential;
    } else {
      this.accounts.push(credential);
    }
    this.activeId = id;
    this.current = credential;
    this.persistAll();
    return redactCredential(credential);
  }
  /**
   * 保存浏览器 Cookie 网页会话。与 AK/SK 账号分开存放，绝不冒充可签名账号。
   */
  setCookies(input, meta = {}) {
    const cookieSession = normalizeCookieSession(input, meta);
    const existing = this.accounts.findIndex((a) => (a.id || identityOf(a)) === cookieSession.id);
    if (existing >= 0) {
      cookieSession.createdAt = this.accounts[existing].createdAt || cookieSession.createdAt;
      this.accounts[existing] = cookieSession;
    } else {
      this.accounts.push(cookieSession);
    }
    this.persistAll();
    return {
      ok: true,
      kind: "web-cookie",
      identity: cookieSession.id,
      label: cookieSession.userName,
      cookieCount: cookieSession.webCookies.length,
      cookieNames: cookieSession.webCookies.map((c) => c.name),
      signingReady: false,
      message: "\u5DF2\u4FDD\u5B58\u7F51\u9875 Cookie \u4F1A\u8BDD\uFF08\u4EC5\u7528\u4E8E\u8EAB\u4EFD\u4E0E\u7F51\u9875\u4FA7\u67E5\u8BE2\uFF1B\u5BF9\u8BDD\u4ECD\u9700 AK/SK \u6216\u684C\u9762\u7AEF\u51ED\u636E\uFF09"
    };
  }
  selectAccount(id) {
    const target = this.accounts.find((a) => (a.id || identityOf(a)) === id);
    if (!target) throw new Error("\u672A\u627E\u5230\u6307\u5B9A\u7684 CodeArts \u8D26\u53F7");
    this.activeId = target.id || identityOf(target);
    this.current = target;
    this.persistAll();
    return redactCredential(target);
  }
  removeAccount(id) {
    const targetId = String(id || this.getActiveId() || "").trim();
    if (!targetId) return this.listAccounts();
    this.accounts = this.accounts.filter((a) => (a.id || identityOf(a)) !== targetId);
    if (this.activeId === targetId || !this.accounts.some((a) => (a.id || identityOf(a)) === this.activeId)) {
      this.current = this.accounts[0] || null;
      this.activeId = this.current ? this.current.id || identityOf(this.current) : "";
    } else {
      this.current = this.accounts.find((a) => (a.id || identityOf(a)) === this.activeId) || null;
    }
    if (this.current) {
      atomicWrite(credentialPath(), this.current);
    } else {
      atomicWrite(credentialPath(), null);
    }
    atomicWrite(accountsPath(), { activeId: this.activeId, accounts: this.accounts });
    return this.listAccounts();
  }
  orderedAccounts(poolFailoverEnabled = false) {
    if (!this.accounts.length) return this.current ? [this.current] : [];
    const active = this.current || this.accounts[0];
    if (!poolFailoverEnabled) return active ? [active] : [];
    const activeId = active.id || identityOf(active);
    return [active, ...this.accounts.filter((a) => (a.id || identityOf(a)) !== activeId)];
  }
  discoverDesktopCandidates() {
    const out = [];
    const pushCandidate = (raw, key, source) => {
      if (!raw || typeof raw !== "object") return;
      try {
        const norm = normalizeCredential(raw, { source: "desktop" });
        const id = norm.id || identityOf(norm);
        const alreadyAdded = this.accounts.some((a) => (a.id || identityOf(a)) === id && a.accessKeyId === norm.accessKeyId);
        out.push({
          key,
          source,
          label: displayNameOf(norm),
          accessKeyTail: tokenTail(norm.accessKeyId),
          expiresAt: norm.expiresAt || void 0,
          expired: Boolean(norm.expiresAt && norm.expiresAt <= Date.now()),
          canRefresh: Boolean(norm.refreshToken && norm.oauthContext?.pkcePair?.codeVerifier),
          hasDpop: Boolean(norm.oauthContext?.dpopKeyPair),
          alreadyAdded
        });
      } catch {
      }
    };
    for (const item of desktopEncCandidatePaths()) {
      try {
        const raw = decryptCodeArtsSecretFile(item.file, item.userDataDir);
        pushCandidate(raw, item.file, "CodeArts \u684C\u9762\u7AEF (secretStorage)");
      } catch {
      }
    }
    for (const file of desktopJsonCandidatePaths()) {
      if (!existsSync(file)) continue;
      const raw = readJson(file, null);
      pushCandidate(raw, file, "~/.dsh/.codearts-auth.json");
    }
    out.sort((a, b) => Number(a.expired) - Number(b.expired));
    return out;
  }
  importDesktopAuth(candidateKey) {
    if (candidateKey) {
      if (!existsSync(candidateKey)) {
        throw new Error("\u9009\u4E2D\u7684\u672C\u673A\u51ED\u636E\u6587\u4EF6\u4E0D\u5B58\u5728\uFF1A" + candidateKey);
      }
      if (candidateKey.endsWith(".enc")) {
        const userDataDir = dirname(dirname(candidateKey));
        const raw2 = decryptCodeArtsSecretFile(candidateKey, userDataDir);
        if (!raw2) throw new Error("\u672A\u80FD\u89E3\u5BC6 CodeArts \u684C\u9762\u7AEF\u51ED\u636E\u6587\u4EF6");
        return this.set(raw2, { source: "desktop" });
      }
      const raw = readJson(candidateKey, null);
      if (!raw || typeof raw !== "object") throw new Error("\u672C\u673A JSON \u51ED\u636E\u6587\u4EF6\u683C\u5F0F\u65E0\u6548");
      return this.set(raw, { source: "desktop" });
    }
    for (const item of desktopEncCandidatePaths()) {
      try {
        const raw = decryptCodeArtsSecretFile(item.file, item.userDataDir);
        if (raw) return this.set(raw, { source: "desktop" });
      } catch {
      }
    }
    for (const file of desktopJsonCandidatePaths()) {
      if (!existsSync(file)) continue;
      const raw = readJson(file, null);
      if (raw && typeof raw === "object") return this.set(raw, { source: "desktop" });
    }
    throw new Error("\u672C\u673A\u672A\u68C0\u6D4B\u5230\u53EF\u7528\u7684 CodeArts \u5BA2\u6237\u7AEF\u51ED\u636E\uFF08\u5DF2\u626B\u63CF CodeArts \u684C\u9762\u7AEF secretStorage \u4E0E ~/.dsh/.codearts-auth.json\uFF09");
  }
  canRefresh(credential = this.get()) {
    return Boolean(credential?.refreshToken && credential?.oauthContext?.pkcePair?.codeVerifier);
  }
  needsRefresh(leadMs = 15 * 60 * 1e3, at = Date.now(), credential = this.get()) {
    if (!credential?.securityToken) return false;
    if (!credential.expiresAt) return false;
    if (!Number.isFinite(credential.expiresAt)) return true;
    return credential.expiresAt <= at + leadMs;
  }
  async ensure() {
    let credential = this.get();
    if (!credential?.accessKeyId || !credential?.secretAccessKey) {
      throw new Error("CodeArts \u8D26\u53F7\u7F3A\u5C11\u53EF\u7528\u7684\u4E34\u65F6\u51ED\u636E\uFF0C\u8BF7\u91CD\u65B0\u767B\u5F55");
    }
    if (credential.needsRelogin) throw new Error(credential.needsReloginReason || "CodeArts \u51ED\u636E\u9700\u8981\u91CD\u65B0\u767B\u5F55");
    if (this.needsRefresh(15 * 60 * 1e3, Date.now(), credential)) {
      await this.refresh();
      credential = this.get();
    }
    return credential;
  }
  async refresh() {
    const credential = this.get();
    if (!credential) throw new Error("CodeArts \u8D26\u53F7\u7F3A\u5C11\u53EF\u7528\u7684\u4E34\u65F6\u51ED\u636E\uFF0C\u8BF7\u91CD\u65B0\u767B\u5F55");
    const relogin = (reason) => {
      credential.needsRelogin = true;
      credential.needsReloginReason = reason || "CodeArts \u51ED\u636E\u7F3A\u5C11 refresh token \u6216 OAuth \u4E0A\u4E0B\u6587\uFF08PKCE/DPoP\uFF09\uFF0C\u65E0\u6CD5\u7EED\u671F\uFF0C\u8BF7\u91CD\u65B0\u767B\u5F55";
      this.persistAll();
      throw new Error(credential.needsReloginReason);
    };
    if (!this.canRefresh(credential)) relogin();
    const hostRefresh = globalThis.__codeartsHostCredentialRefresh;
    const directReady = Boolean(
      credential.refreshToken && credential.oauthContext?.pkcePair?.codeVerifier && credential.oauthContext?.dpopKeyPair?.privateKey
    );
    let next;
    if (typeof hostRefresh === "function") {
      try {
        next = await hostRefresh({});
      } catch {
        if (!directReady) relogin();
      }
    }
    if (next === void 0 && directReady) {
      next = await refreshWithDpop({
        clientId: credential.clientId || credential.oauthContext?.clientId,
        refreshToken: credential.refreshToken,
        codeVerifier: credential.oauthContext.pkcePair.codeVerifier,
        dpopKeyPair: credential.oauthContext.dpopKeyPair,
        userId: credential.userId,
        userName: credential.userName,
        domainId: credential.domainId
      });
    }
    if (next === void 0) relogin();
    const before = JSON.stringify(credential);
    if (typeof next === "string") {
      if (!next) throw new Error("CodeArts \u6362\u8BC1\u6CA1\u6709\u8FD4\u56DE\u65B0\u7684 access key");
      credential.securityToken = next;
      if (!credential.expiresAt || credential.expiresAt < Date.now()) {
        credential.expiresAt = Date.now() + 2 * 60 * 60 * 1e3;
      }
    } else if (next && typeof next === "object") {
      for (const key of ["accessKeyId", "secretAccessKey", "securityToken", "expiresAt", "domainId", "userId", "userName", "refreshToken"]) {
        if (next[key] !== void 0 && next[key] !== "") credential[key] = next[key];
      }
      if ("accessKeyId" in next && next.accessKeyId) {
        if (!credential.expiresAt || credential.expiresAt < Date.now()) {
          credential.expiresAt = Date.now() + 2 * 60 * 60 * 1e3;
        }
      }
    } else {
      throw new Error("CodeArts \u6362\u8BC1\u6CA1\u6709\u8FD4\u56DE\u65B0\u7684 access key");
    }
    credential.updatedAt = Date.now();
    credential.needsRelogin = false;
    credential.needsReloginReason = null;
    if (JSON.stringify(credential) === before) {
    }
    const id = credential.id || identityOf(credential);
    const idx = this.accounts.findIndex((a) => (a.id || identityOf(a)) === id);
    if (idx >= 0) this.accounts[idx] = credential;
    this.current = credential;
    this.persistAll();
    return redactCredential(credential);
  }
  view() {
    return redactCredential(this.get());
  }
};

// src/adapter.ts
function stripThinking(messages, includeCurrent = false) {
  if (!Array.isArray(messages)) return [];
  return messages.map((message, index) => {
    const copy = { ...message };
    if (includeCurrent && index === messages.length - 1) return copy;
    delete copy.reasoning_content;
    delete copy.reasoning;
    delete copy.thinking;
    if (Array.isArray(copy.content)) {
      copy.content = copy.content.filter((part) => !["thinking", "redacted_thinking"].includes(part?.type));
    }
    return copy;
  });
}
function deriveSessionId(chatId) {
  return sha256Hex("codearts-session:" + chatId).slice(0, 32);
}
function shortenToolName(name2) {
  const raw = String(name2 ?? "tool");
  return raw.length > 64 ? "t_" + sha256Hex(raw).slice(0, 16) : raw;
}
var HOST_ONLY_KEYS = [
  "provider",
  "credential",
  "headers",
  "signal",
  "purpose",
  "toolHistory",
  "chatId",
  "chat_id",
  "sessionId",
  "conversationId",
  "apiKey",
  "api_key"
];
function firstDefinedValue(...values) {
  for (const value of values) if (value !== void 0 && value !== null) return value;
  return void 0;
}
function buildUpstreamPayload(request, modelInfo) {
  const body = { ...request ?? {} };
  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    throw new Error("CodeArts chat requires messages");
  }
  body.model = String(body.model ?? "").trim();
  if (!body.model) throw new Error("CodeArts chat requires a model id");
  body.messages = stripThinking(body.messages);
  const rawEffort = firstDefinedValue(body.reasoning_effort, body.reasoningEffort, body.effort, body.reasoning);
  delete body.reasoningEffort;
  delete body.effort;
  delete body.reasoning;
  const off = body.enable_thinking === false;
  if (off) {
    delete body.reasoning_effort;
    delete body.enable_thinking;
  } else {
    const effort = normalizeEffortId(rawEffort);
    if (effort) body.reasoning_effort = effort;
    else delete body.reasoning_effort;
  }
  delete body.thinking_off;
  if (body.max_tokens === void 0 && body.max_completion_tokens === void 0 && body.maxTokens !== void 0) {
    body.max_tokens = body.maxTokens;
  }
  delete body.maxTokens;
  for (const key of HOST_ONLY_KEYS) delete body[key];
  if (Array.isArray(body.tools)) {
    body.tools = body.tools.map((tool) => ({
      ...tool,
      function: { ...tool?.function ?? {}, name: shortenToolName(tool?.function?.name) }
    }));
  }
  if (body.tool_choice === "required") body.tool_choice = "auto";
  if (body.tool_choice?.type === "function" && body.tool_choice?.function?.name) body.tool_choice = "required";
  const maxKey = body.max_tokens !== void 0 ? "max_tokens" : body.max_completion_tokens !== void 0 ? "max_completion_tokens" : null;
  const max = finiteNumber(body[maxKey ?? "max_tokens"], 0);
  if (max < 0) delete body[maxKey ?? "max_tokens"];
  else {
    const reserve = max > 0 && max < THINKING_RESERVE ? THINKING_RESERVE : 0;
    const ceiling = Number(modelInfo?.maxOutputTokens ?? MAX_OUTPUT_TOKENS);
    body[maxKey ?? "max_tokens"] = Math.min(MAX_OUTPUT_TOKENS, ceiling, max + reserve);
    if (maxKey === "max_completion_tokens") delete body.max_tokens;
  }
  body.stream = true;
  body.stream_options = { ...body.stream_options ?? {}, include_usage: true };
  return body;
}
function openUpstreamStream(targetUrl, headerRecord, body, signal) {
  return new Promise((resolve2, reject) => {
    const url = new URL(targetUrl);
    const headers = { ...headerRecord, "content-length": String(Buffer.byteLength(body, "utf8")) };
    const req = httpsRequest(
      {
        method: "POST",
        protocol: url.protocol,
        hostname: url.hostname,
        port: url.port || 443,
        path: url.pathname + url.search,
        headers,
        ...signal ? { signal } : {}
      },
      (res) => resolve2(res)
    );
    req.on("error", reject);
    req.setTimeout(STREAM_IDLE_TIMEOUT_MS, () => {
      req.destroy(new Error("CodeArts \u4E0A\u6E38\u8FDE\u63A5\u8D85\u65F6"));
    });
    req.end(body);
  });
}
function readStreamText(stream, limit = 8192) {
  return new Promise((resolve2) => {
    const chunks = [];
    let total = 0;
    stream.on("data", (chunk) => {
      if (total >= limit) return;
      chunks.push(chunk);
      total += chunk.length;
    });
    stream.on("end", () => resolve2(Buffer.concat(chunks).toString("utf8").slice(0, limit)));
    stream.on("error", () => resolve2(Buffer.concat(chunks).toString("utf8").slice(0, limit)));
  });
}
function finiteNumber(value, fallback = 0) {
  const parsed = typeof value === "string" ? Number(value.trim()) : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}
var CodeArtsAdapter = class {
  constructor(client, options = {}) {
    this.client = client;
    this.options = options;
    this.models = [];
  }
  setModels(models) {
    this.models = Array.isArray(models) ? models : [];
  }
  prefs() {
    if (typeof this.options.getPreferences === "function") {
      try {
        return this.options.getPreferences() ?? {};
      } catch {
      }
    }
    return {};
  }
  decorateModel(model) {
    const prefs = this.prefs();
    const imageIds = Array.isArray(prefs.imageModelIds) ? prefs.imageModelIds : [];
    const supportsImages = prefs.imageSelectionExplicit ? imageIds.includes(model.id) : Boolean(model.supportsImages);
    const rawCtx = finiteNumber(model.contextWindow, 0);
    const overrideCtx = prefs.contextOverrides?.[model.id];
    const contextWindow = typeof overrideCtx === "number" && overrideCtx > 0 ? rawCtx > 0 ? Math.min(rawCtx, overrideCtx) : overrideCtx : rawCtx > 0 ? rawCtx : void 0;
    const defaultEffort = normalizeEffortId(prefs.defaultEfforts?.[model.id]);
    const maxOutputTokens = finiteNumber(model.maxOutputTokens, 0);
    return {
      id: model.id,
      name: model.name,
      provider: PROVIDER,
      description: model.description,
      // 下面三项是旧宿主字段，留给自家快照/设置页用；宿主只认 context / defaultMaxTokens / inputModalities。
      contextWindow,
      maxOutputTokens,
      supportsImages,
      supportsToolCall: model.supportsToolCall,
      source: model.source,
      benefit: model.benefit,
      credits: model.credits,
      // 宿主 normalizeModelInfo 只保留这三组能力字段：少了 reasoning，对话窗口就不出档位控件。
      ...contextWindow > 0 ? { context: { contextWindow } } : {},
      ...maxOutputTokens > 0 ? { defaultMaxTokens: Math.min(maxOutputTokens, MAX_OUTPUT_TOKENS) } : {},
      inputModalities: supportsImages ? ["text", "image"] : ["text"],
      reasoning: {
        efforts: REASONING_EFFORTS.map((effort) => ({ id: effort.id, name: effort.name })),
        ...defaultEffort ? { defaultEffort } : {}
      },
      ...defaultEffort ? { defaultEffort } : {}
    };
  }
  providerInfo(provider) {
    return { id: provider, name: PROVIDER_DISPLAY_NAME };
  }
  providerRetryPolicy() {
    return void 0;
  }
  imageRequestPricing() {
    return void 0;
  }
  imageRequestTarget(provider, model, image) {
    return { width: image.width, height: image.height, maxBytes: image.bytes };
  }
  async listModels() {
    const prefs = this.prefs();
    if (prefs.enabled === false) return [];
    const baseList = this.client.models.filter((model) => model.display_enabled !== false);
    const filtered = prefs.visibleModelsExplicit && Array.isArray(prefs.visibleModelIds) ? baseList.filter((model) => prefs.visibleModelIds.includes(model.id)) : baseList;
    return filtered.map((model) => this.decorateModel(model));
  }
  async resolveModel(provider, model) {
    if (typeof model !== "string" || model === "") throw new Error("model_not_found");
    const exact = this.client.models.find((row) => row.id === model);
    const found = exact ?? this.client.models.find((row) => row.id.toLowerCase() === model.toLowerCase());
    if (!found) throw new Error("model_not_found");
    return { provider, ...found, ...this.decorateModel(found), id: found.id, name: found.name };
  }
  async prepareCall(provider, model, signal) {
    const resolved = await this.resolveModel(provider, model, signal);
    return { model: resolved, stream: (options) => this.stream({ ...options, model: resolved.id }) };
  }
  async *stream(options) {
    const resolved = await this.resolveModel(PROVIDER, options.model);
    const callOptions = { ...options };
    const requestedEffort = normalizeEffortId(firstDefinedValue(
      callOptions.reasoningEffort,
      callOptions.reasoning_effort,
      callOptions.effort,
      callOptions.reasoning
    )) || normalizeEffortId(callOptions.enable_thinking === false ? "none" : resolved.reasoning?.defaultEffort);
    if (requestedEffort) callOptions.reasoning_effort = requestedEffort;
    const payload = buildUpstreamPayload(callOptions, resolved);
    const credential = options.credential ?? await this.client.store.ensure();
    const sessionIdentity = sessionIdentityOf(credential);
    const endpoint = this.client.baseUrl + CHAT_PATH;
    const headers = [
      ["Content-Type", "application/json"],
      ["Accept", "text/event-stream"],
      ["client_version", "Vscode_" + UPSTREAM_PLUGIN_VERSION],
      ["Agent-Type", "ChatAgent"],
      ["X-Language", UPSTREAM_LANGUAGE],
      ["is_confidential", "false"],
      ["plugin-name", UPSTREAM_PLUGIN_NAME],
      ["plugin-version", UPSTREAM_PLUGIN_VERSION],
      ["model-id", resolved.id],
      ["model-name", resolved.name],
      ["x-model-id", resolved.id]
    ];
    if (resolved.benefit || resolved.source === "benefit") headers.push(["maas_type", "benefit"]);
    if (this.options.stripHarnessIdentity !== false) headers.push(["user-agent", "CodeArts-DSH/" + PLUGIN_VERSION]);
    const chatId = String(callOptions.chatId ?? callOptions.chat_id ?? callOptions.sessionId ?? callOptions.conversationId ?? "") || "dsh-" + randomUUID2();
    const hostSessionId = await this.client.openSession({ identity: sessionIdentity, model: resolved.id, chatId });
    const sessionId = hostSessionId || deriveSessionId(chatId);
    headers.push(["User-Session-Id", sessionId]);
    headers.push(["Session-Id", sessionId]);
    headers.push(["Chat-Id", chatId]);
    const body = JSON.stringify(payload);
    if (Buffer.byteLength(body, "utf8") > MAX_REQUEST_BYTES) {
      await this.client.closeSession({ sessionId, identity: sessionIdentity });
      throw new Error("CodeArts \u5BF9\u8BDD\u8BF7\u6C42\u8D85\u8FC7 6 MiB");
    }
    const signingHeaders = headers.filter(([key]) => !["Chat-Id", "Session-Id", "User-Session-Id"].includes(key));
    const signed = signRequest("POST", endpoint, signingHeaders, body, credential, false);
    const outgoingHeaders = new Headers(Object.fromEntries(signed));
    outgoingHeaders.set("User-Session-Id", sessionId);
    outgoingHeaders.set("Session-Id", sessionId);
    outgoingHeaders.set("Chat-Id", chatId);
    if (this.options.stripHarnessIdentity === false) {
      outgoingHeaders.set("user-agent", options.headers?.["user-agent"] ?? options.headers?.["User-Agent"] ?? "CodeArts-DSH/" + PLUGIN_VERSION);
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), STREAM_IDLE_TIMEOUT_MS);
    let response;
    try {
      response = await openUpstreamStream(endpoint, Object.fromEntries(outgoingHeaders), body, controller.signal);
      const status = Number(response.statusCode ?? 0);
      if (status < 200 || status >= 300) {
        const text = safeErrorMessage(new Error(await readStreamText(response))).slice(0, 8192);
        throw new Error("CodeArts \u5BF9\u8BDD\u63A5\u53E3\u8FD4\u56DE HTTP " + status + "\uFF1A" + text);
      }
      if (/text\/html/i.test(String(response.headers["content-type"] ?? ""))) {
        throw new Error("CodeArts \u4E0A\u6E38\u8FD4\u56DE\u4E86 HTML \u9875\u9762");
      }
      const decoder = new TextDecoder();
      let buffer = "";
      let sawContent = false;
      let sawDone = false;
      let metadataEvents = 0;
      let metadataBytes = 0;
      for await (const value of response) {
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.startsWith("data:")) continue;
          const raw = line.slice(5).trim();
          if (!raw) continue;
          if (raw === "[DONE]") {
            sawDone = true;
            continue;
          }
          let event;
          try {
            event = JSON.parse(raw);
          } catch {
            continue;
          }
          if (!sawContent) {
            metadataEvents += 1;
            metadataBytes += Buffer.byteLength(raw, "utf8");
            if (metadataEvents > 128 || metadataBytes > 64 * 1024) {
              throw new Error("CodeArts \u4E0A\u6E38\u5728\u7ED9\u51FA\u5185\u5BB9\u524D\u5DF2\u53D1\u9001\u8D85\u8FC7 64 KiB \u7684\u5143\u6570\u636E");
            }
          }
          const delta = event?.choices?.[0]?.delta ?? {};
          if (typeof delta.content === "string" && delta.content) {
            sawContent = true;
            yield { type: "text", text: delta.content };
          }
          if (typeof delta.reasoning_content === "string" && delta.reasoning_content) {
            sawContent = true;
            yield { type: "reasoning", text: delta.reasoning_content };
          }
          if (Array.isArray(delta.tool_calls)) {
            for (const call of delta.tool_calls.slice(0, MAX_TOOL_CALLS)) {
              const args = typeof call.function?.arguments === "string" ? call.function.arguments : "";
              if (call.function?.name || args) {
                sawContent = true;
                yield { type: "tool-call", id: call.id || randomUUID2(), name: call.function?.name ?? "", arguments: args };
              }
            }
          }
          if (event?.usage) yield { type: "usage", usage: event.usage };
        }
      }
      if (!sawContent) throw new Error("CodeArts \u4E0A\u6E38\u6D41\u7ED3\u675F\u4F46\u672A\u8FD4\u56DE\u4EFB\u4F55\u5185\u5BB9\uFF08\u7A7A\u56DE\u7B54\u6309\u5931\u8D25\u5904\u7406\uFF0C\u4EE5\u4FBF\u6362\u8D26\u53F7\u91CD\u8BD5\uFF09");
      if (!sawDone) throw new Error("CodeArts \u4E0A\u6E38\u6D41\u5728 [DONE] \u524D\u4E2D\u65AD");
    } catch (error) {
      throw new Error(safeErrorMessage(error));
    } finally {
      clearTimeout(timer);
      await this.client.closeSession({ sessionId, identity: sessionIdentity });
    }
  }
  async probeModel(modelId, speedtest = false) {
    const startedAt = Date.now();
    let firstTokenAt;
    let outputChars = 0;
    let completionTokens = 0;
    try {
      for await (const chunk of this.stream({
        model: modelId,
        messages: [
          {
            role: "user",
            content: speedtest ? "Write numbers 1 to 30 separated by spaces on one line." : "Reply with OK."
          }
        ],
        max_tokens: speedtest ? 128 : 16
      })) {
        if (chunk.type === "text" || chunk.type === "reasoning") {
          if (firstTokenAt === void 0) firstTokenAt = Date.now();
          outputChars += String(chunk.text ?? "").length;
        }
        if (chunk.type === "usage" && typeof chunk.usage?.completion_tokens === "number") {
          completionTokens = chunk.usage.completion_tokens;
        }
      }
      const endedAt = Date.now();
      const latencyMs = Math.max(1, endedAt - startedAt);
      const ttftMs = firstTokenAt ? Math.max(1, firstTokenAt - startedAt) : void 0;
      const genMs = firstTokenAt && endedAt > firstTokenAt ? endedAt - firstTokenAt : latencyMs;
      const estTokens = completionTokens > 0 ? completionTokens : Math.max(1, Math.round(outputChars / 4));
      const tokensPerSec = speedtest && genMs > 0 ? Number((estTokens / (genMs / 1e3)).toFixed(1)) : void 0;
      return {
        modelId,
        ok: true,
        atMs: endedAt,
        latencyMs,
        ...ttftMs !== void 0 ? { ttftMs } : {},
        ...tokensPerSec !== void 0 ? { tokensPerSec } : {},
        outputChars
      };
    } catch (error) {
      return {
        modelId,
        ok: false,
        atMs: Date.now(),
        latencyMs: Math.max(1, Date.now() - startedAt),
        error: safeErrorMessage(error)
      };
    }
  }
};
function hostIsLoopback(host) {
  if (!host) return true;
  const value = String(host).split(":")[0].toLowerCase();
  return value === "localhost" || value === "127.0.0.1" || value === "::1" || value === "[::1]";
}
function originIsLoopback(origin) {
  if (!origin) return true;
  try {
    const url = new URL(origin);
    return url.protocol === "http:" && hostIsLoopback(url.hostname);
  } catch {
    return false;
  }
}
function json(res, status, value) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(value));
}
async function handleLoopbackRequest(req, res, deps) {
  if (!hostIsLoopback(req.headers.host)) return json(res, 403, { error: { message: "host_not_allowed" } });
  if (!originIsLoopback(req.headers.origin)) return json(res, 403, { error: { message: "origin_not_allowed" } });
  const bearer = String(req.headers.authorization ?? "").replace(/^Bearer\s+/i, "");
  if (!deps.bearerToken || bearer !== deps.bearerToken) return json(res, 401, { error: { message: "unauthorized" } });
  const url = new URL(req.url ?? "/", "http://127.0.0.1");
  const shimBase = ROUTE_PREFIX + "/shim";
  const pathname = url.pathname.startsWith(shimBase) ? url.pathname.slice(shimBase.length) : url.pathname;
  if (pathname === "/v1/models" && req.method === "GET") {
    const models = await deps.adapter.listModels();
    return json(res, 200, { object: "list", data: models.map((model) => ({ id: model.id, object: "model" })) });
  }
  if (pathname !== "/v1/chat/completions" || req.method !== "POST") return json(res, 404, { error: { message: "not_found" } });
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  let payload;
  try {
    payload = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return json(res, 400, { error: { message: "invalid_json" } });
  }
  if (payload.stream === false) {
    let content = "";
    let reasoning = "";
    const toolCalls = [];
    for await (const chunk of deps.adapter.stream(payload)) {
      if (chunk.type === "text") content += chunk.text;
      if (chunk.type === "reasoning") reasoning += chunk.text;
      if (chunk.type === "tool-call") toolCalls.push(chunk);
    }
    return json(res, 200, { choices: [{ message: { role: "assistant", content, reasoning_content: reasoning, tool_calls: toolCalls }, finish_reason: toolCalls.length ? "tool_calls" : "stop" }] });
  }
  res.statusCode = 200;
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache");
  try {
    for await (const chunk of deps.adapter.stream(payload)) {
      if (chunk.type !== "text" && chunk.type !== "reasoning" && chunk.type !== "tool-call") continue;
      res.write("data: " + JSON.stringify({ choices: [{ delta: chunk }] }) + "\n\n");
    }
    res.write("data: [DONE]\n\n");
  } catch (error) {
    res.write("data: " + JSON.stringify({ error: { message: safeErrorMessage(error) } }) + "\n\n");
  }
  res.end();
}

// src/logger.ts
var logs = [];
var failures = [];
var MAX_LOGS = 200;
var MAX_FAILURES = 20;
function logInfo(...args) {
  const rendered = args.map((x) => typeof x === "string" ? x : JSON.stringify(x)).join(" ");
  const line = (/* @__PURE__ */ new Date()).toISOString() + " " + safeErrorMessage(rendered).slice(0, 600);
  logs.push(line);
  if (logs.length > MAX_LOGS) logs.splice(0, logs.length - MAX_LOGS);
  console.log("[dsh-connect-codearts]", safeErrorMessage(rendered));
}
function logWarn(...args) {
  logInfo("WARN", ...args);
}
function recordFailure(error) {
  const clean = safeErrorMessage(error).trim().slice(0, 240);
  if (!clean) return;
  failures.unshift((/* @__PURE__ */ new Date()).toLocaleTimeString() + " " + clean);
  if (failures.length > MAX_FAILURES) failures.length = MAX_FAILURES;
  logWarn(clean);
}
function readLogs(limit = 80) {
  return logs.slice(-Math.max(1, Math.min(MAX_LOGS, limit)));
}
function readFailures() {
  return [...failures];
}

// src/upstream.ts
function asArray(value) {
  return Array.isArray(value) ? value : [];
}
function firstDefined(...values) {
  for (const value of values) if (value !== void 0 && value !== null && value !== "") return value;
  return void 0;
}
function finiteNumber2(value, fallback = 0) {
  const parsed = typeof value === "string" ? Number(value.trim()) : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}
function finiteOptional(value) {
  if (value === void 0 || value === null || value === "") return void 0;
  const parsed = typeof value === "string" ? Number(value.trim()) : Number(value);
  return Number.isFinite(parsed) ? parsed : void 0;
}
function parseDateMs(value) {
  if (value === void 0 || value === null || value === "") return void 0;
  if (typeof value === "number" && Number.isFinite(value)) return value < 1e12 ? value * 1e3 : value;
  const raw = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const parsed2 = Date.parse(raw + "T00:00:00.000Z");
    return Number.isFinite(parsed2) ? parsed2 + 24 * 60 * 60 * 1e3 : void 0;
  }
  const numeric = Number(raw);
  if (Number.isFinite(numeric)) return numeric < 1e12 ? numeric * 1e3 : numeric;
  let normalized = raw.replace(" ", "T");
  if (!/[zZ]|[+-]\d\d:?\d\d$/.test(normalized)) normalized += "+08:00";
  const parsed = Date.parse(normalized);
  return Number.isFinite(parsed) ? parsed : void 0;
}
function validExpiry(value, now = Date.now()) {
  return typeof value === "number" && value > now && value <= now + CREDIT_WINDOW_MS;
}
function compact(value) {
  const number = finiteNumber2(value);
  if (!Number.isFinite(number) || number === 0) return "0";
  if (Math.abs(number - Math.round(number)) < 1e-6) return String(Math.round(number));
  return number.toFixed(2).replace(/\.?0+$/, "");
}
function displayEnabled(row) {
  const params = row?.model_parameters;
  if (row?.enable === false || params?.enabled === false) return false;
  return row?.display_enabled !== false && row?.displayEnabled !== false && params?.display_enabled !== false;
}
function parseCredits(row) {
  const credits = asArray(row?.credit ?? row?.credits);
  const active = credits.find((item) => String(item?.status ?? "").trim() === "0" && Number(item?.input_from ?? -1) === 0) ?? credits.find((item) => String(item?.status ?? "").trim() === "0");
  return String(firstDefined(active?.ratio_display, active?.ratioDisplay, "") ?? "");
}
function modelRow(raw, source, benefit = false) {
  const params = raw?.model_parameters ?? {};
  const id = String(firstDefined(
    params?.model_id,
    raw?.model_alias,
    params?.model_alias,
    raw?.model_id,
    raw?.modelId,
    raw?.model,
    raw?.id,
    raw?.agent_id,
    raw?.original_id
  ) ?? "").trim();
  if (!id) return null;
  const name2 = String(firstDefined(raw?.model_name, params?.model_alias, raw?.name, raw?.title, id) ?? id).trim() || id;
  const contextWindow = finiteNumber2(firstDefined(params?.context_window, raw?.context_window, raw?.contextWindow, raw?.context_length), 0);
  const maxOutputTokens = Math.min(finiteNumber2(firstDefined(params?.max_tokens, raw?.max_tokens, raw?.maxTokens, raw?.max_output_tokens), 0), 65536);
  return {
    id,
    name: name2,
    providerModel: String(firstDefined(params?.model_id, raw?.model_id, id)),
    supportsImages: Boolean(firstDefined(params?.supports_images, raw?.supports_images, raw?.supportsImages, false)),
    supportsToolCall: true,
    source,
    benefit: benefit || source === "benefit",
    contextWindow: contextWindow > 0 ? contextWindow : void 0,
    maxOutputTokens: maxOutputTokens > 0 ? maxOutputTokens : void 0,
    description: String(firstDefined(params?.model_desc_en, params?.model_desc, raw?.model_desc_en, raw?.model_desc, raw?.description, "") ?? ""),
    credits: parseCredits(raw),
    display_enabled: displayEnabled(raw)
  };
}
function mergeModels(groups) {
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (const [source, rows] of groups) {
    for (const raw of asArray(rows)) {
      const row = modelRow(raw, source, source === "benefit");
      if (!row || !row.display_enabled || seen.has(row.id)) continue;
      seen.add(row.id);
      delete row.display_enabled;
      out.push(row);
    }
  }
  return out;
}
var METER_LABELS = {
  usageDataCodeCompletions: "\u4EE3\u7801\u8865\u5168\u989D\u5EA6",
  usageDataChatMessages: "\u5BF9\u8BDD\u6D88\u606F\u989D\u5EA6",
  usageTokenChatMessages: "\u5BF9\u8BDD token \u989D\u5EA6",
  usageTotalPackageCredit: "\u5957\u9910\u79EF\u5206",
  usageBasicPackageCredit: "\u57FA\u7840\u5305\u79EF\u5206",
  usageOnDemandPackageCredit: "\u6309\u9700\u4ED8\u8D39\u79EF\u5206",
  usageBonusPackageCredit: "\u8D60\u9001\u79EF\u5206"
};
var CodeArtsUpstreamClient = class {
  constructor(store, options = {}) {
    this.store = store;
    this.baseUrl = String(options.baseUrl ?? BASE_URL).replace(/\/$/, "");
    this.apiBase = String(options.apiBase ?? RESOURCE_URL).replace(/\/$/, "");
    this.models = [];
    this.modelsFetchedAt = 0;
    this.modelWarnings = [];
    this.usageCache = /* @__PURE__ */ new Map();
    this.welfareCache = void 0;
    this.sessionOpen = options.sessionOpen;
    this.sessionClose = options.sessionClose;
    this.clockNow = options.clockNow ?? (() => Date.now());
  }
  setBases(baseUrl, apiBase) {
    if (baseUrl) this.baseUrl = String(baseUrl).replace(/\/$/, "");
    if (apiBase) this.apiBase = String(apiBase).replace(/\/$/, "");
    this.modelsFetchedAt = 0;
  }
  catalogStatus() {
    return {
      refreshedAtMs: this.modelsFetchedAt || void 0,
      warnings: [...this.modelWarnings],
      count: this.models.length
    };
  }
  async signedFetch(url, init = {}, options = {}) {
    const credential = options.credential ?? await this.store.ensure();
    const headers = [
      ["Accept", "application/json"],
      ["X-Language", UPSTREAM_LANGUAGE],
      ["plugin-name", UPSTREAM_PLUGIN_NAME],
      ["plugin-version", UPSTREAM_PLUGIN_VERSION],
      ...Object.entries(init.headers ?? {})
    ];
    const signed = signRequest(init.method ?? "GET", url, headers, init.body ?? "", credential, Boolean(options.includeHost), options);
    const outgoing = new Headers(Object.fromEntries(signed));
    outgoing.set("user-agent", "CodeArts-DSH/" + PLUGIN_VERSION);
    return fetch(url, {
      ...init,
      headers: outgoing,
      signal: options.signal ?? init.signal
    });
  }
  async readJsonResponse(response, limit = MAX_RESPONSE_BYTES) {
    const text = await response.text();
    if (text.length > limit) throw new Error("CodeArts \u4E0A\u6E38\u54CD\u5E94\u8D85\u51FA\u9650\u5236");
    try {
      return JSON.parse(text);
    } catch {
      throw new Error("CodeArts \u4E0A\u6E38\u54CD\u5E94\u4E0D\u662F\u5408\u6CD5 JSON");
    }
  }
  async refreshModels(force = false) {
    const now = this.clockNow();
    if (!force && this.models.length && now - this.modelsFetchedAt < CATALOG_TTL_MS) return this.models;
    const warnings = [];
    const groups = [];
    const read = async (url, agentType = "", includeHost = false, domainless = false) => {
      const headers = {
        "Content-Type": "application/json",
        client_version: "Vscode_" + UPSTREAM_PLUGIN_VERSION,
        is_confidential: "false"
      };
      if (agentType) headers["Agent-Type"] = agentType;
      const response = await this.signedFetch(url, { method: "GET", headers }, { includeHost, domainless });
      if (!response.ok) {
        const errBody = (await response.text().catch(() => "")).trim().slice(0, 200);
        throw new Error("HTTP " + response.status + (errBody ? "\uFF1A" + errBody : ""));
      }
      return this.readJsonResponse(response, MAX_CATALOG_BYTES);
    };
    try {
      const escape = formEncode(UPSTREAM_PLUGIN_VERSION);
      const agentUrl = this.baseUrl + "/v1/agent-center/agents/useragents?offset=0&limit=100&is_primary_agent=true&supported_client=VSCODE&min_compatible_plugin_version=" + escape;
      const agentData = await read(agentUrl, "AgentCenter");
      const agents = asArray(firstDefined(agentData?.data?.agents, agentData?.agents, agentData?.data));
      const details = [];
      for (const agent of agents.slice(0, 100)) {
        const id = firstDefined(agent?.agent_id, agent?.original_id);
        if (!id) continue;
        try {
          const data = await read(this.baseUrl + "/v1/agent-center/agents/detail?agent_id=" + formEncode(id), "AgentCenter");
          details.push(...asArray(firstDefined(data?.data?.gpts?.models, data?.gpts?.models, data?.data?.models)));
        } catch (error) {
          warnings.push("agent \u76EE\u5F55 " + id + "\uFF1A" + String(error?.message ?? error));
        }
      }
      groups.push(["agent", details]);
    } catch (error) {
      warnings.push("agent \u5217\u8868\uFF1A" + String(error?.message ?? error));
    }
    try {
      const data = await read(this.baseUrl + "/v1/model/builtin", "PromptCenter");
      groups.push(["builtin", firstDefined(data?.payload?.builtinModels, data?.builtinModels, data?.data?.builtinModels)]);
    } catch (error) {
      warnings.push("builtin \u76EE\u5F55\uFF1A" + String(error?.message ?? error));
    }
    try {
      const gate = await read(this.baseUrl + "/v1/benefit-gateway-config", "PromptCenter");
      if (firstDefined(gate?.enabled, gate?.payload?.enabled, gate?.data?.enabled) === true) {
        const data = await read(this.apiBase + BENEFIT_CONFIG_PATH, "", true, true);
        if (String(firstDefined(data?.payload?.error_code, data?.error_code, "0000")) === "0000") {
          const rawBenefit = asArray(firstDefined(data?.payload?.result?.models, data?.result?.models, data?.data?.models));
          rawBenefit.sort((a, b) => finiteNumber2(a?.sort, 0) - finiteNumber2(b?.sort, 0));
          groups.push(["benefit", rawBenefit]);
        }
      }
    } catch (error) {
      warnings.push("\u798F\u5229\u76EE\u5F55\uFF1A" + String(error?.message ?? error));
    }
    const merged = mergeModels(groups);
    if (merged.length === 0) warnings.push("\u8BE5\u8D26\u53F7\u6CA1\u6709\u8FD4\u56DE\u4EFB\u4F55\u53EF\u7528\u6A21\u578B");
    this.models = merged;
    this.modelWarnings = warnings;
    this.modelsFetchedAt = merged.length ? this.clockNow() : 0;
    if (merged.length === 0 && warnings.length) throw new Error(warnings[0]);
    return this.models;
  }
  async listModels(force = false) {
    try {
      await this.refreshModels(force);
    } catch {
    }
    return this.models;
  }
  async openSession(context = {}) {
    if (typeof this.sessionOpen !== "function") return void 0;
    const result = await this.sessionOpen(context);
    const id = typeof result === "string" ? result : result?.id ?? result?.sessionId ?? result?.session_id;
    return id === void 0 || id === "" ? void 0 : String(id);
  }
  async closeSession(context = {}) {
    if (typeof this.sessionClose !== "function") return;
    try {
      await this.sessionClose(context);
    } catch {
    }
  }
  creditRows(root) {
    const now = this.clockNow();
    const rows = [];
    const seen = /* @__PURE__ */ new Set();
    const add = (name2, remain, total, used, expireAt, unit = "\u79EF\u5206") => {
      const value = finiteNumber2(remain);
      if (!(value > 0)) return;
      const totalValue = finiteOptional(total);
      const usedValue = finiteOptional(used);
      const row = {
        name: String(name2 ?? "\u79EF\u5206"),
        remain: value,
        startAt: null,
        expireAt: validExpiry(expireAt, now) ? expireAt : null,
        total: totalValue !== void 0 && totalValue > 0 ? totalValue : value,
        used: usedValue !== void 0 && usedValue >= 0 ? usedValue : totalValue && totalValue > value ? Math.max(0, totalValue - value) : 0,
        unit: String(unit || "\u79EF\u5206")
      };
      const key = row.name + ":" + compact(row.remain) + ":" + String(row.expireAt ?? "");
      if (seen.has(key)) return;
      seen.add(key);
      rows.push(row);
    };
    const metrics = asArray(root.metrics ?? root.metric ?? root.data?.metrics);
    const metricMap = /* @__PURE__ */ new Map();
    for (const metric of metrics) {
      const mName = String(firstDefined(metric?.name, metric?.key, metric?.code, "") ?? "").trim();
      const show = metric?.show !== false && metric?.show !== "false";
      if (mName && show) metricMap.set(mName, metric);
    }
    const endDate = parseDateMs(firstDefined(root.end_date, root.endDate, root.subscription?.endDate, root.subscription?.end_date));
    const fallbackExpiry = validExpiry(endDate, now) ? endDate : void 0;
    let partsSum = 0;
    let anyPart = false;
    let totalRow = null;
    for (const [mName, metric] of metricMap.entries()) {
      const label = METER_LABELS[mName] || mName;
      const remain = finiteOptional(firstDefined(metric.package_credit_remain, metric.remain, metric.creditRemaining, metric.value));
      if (remain === void 0 || !(remain > 0)) continue;
      const total = finiteOptional(firstDefined(metric.package_credit_amount, metric.total, metric.creditTotal));
      const used = finiteOptional(firstDefined(metric.package_credit_used, metric.used, metric.creditUsed));
      if (mName === "usageTotalPackageCredit") {
        totalRow = { label, total, used, remain };
        continue;
      }
      partsSum += remain;
      anyPart = true;
      add(label, remain, total, used, fallbackExpiry, "\u79EF\u5206");
    }
    const getRoot = (...keys) => {
      for (const key of keys) {
        const val = firstDefined(root[key], root[key.replace(/([a-z])([A-Z])/g, "$1_$2").toLowerCase()]);
        if (val !== void 0 && val !== "") return val;
      }
      return void 0;
    };
    if (!anyPart) {
      for (const [mName, label] of Object.entries(METER_LABELS)) {
        if (mName === "usageTotalPackageCredit") continue;
        const val = finiteOptional(getRoot(mName));
        if (val !== void 0 && val > 0) {
          partsSum += val;
          anyPart = true;
          add(label, val, void 0, void 0, fallbackExpiry, "\u79EF\u5206");
        }
      }
    }
    const totalRemain = totalRow ? totalRow.remain : finiteNumber2(getRoot("usageTotalPackageCredit", "package_credit_remain", "creditRemain"));
    const duplicateTotal = anyPart && totalRemain > 0 && Math.abs(partsSum - totalRemain) <= Math.max(Math.abs(totalRemain) * 1e-6, Number.EPSILON);
    const expiring = finiteNumber2(firstDefined(root.package_credit_expiring_amount, root.expiringAmount));
    if (!duplicateTotal && totalRemain > 0) {
      const expiry = expiring > 0 ? now + CREDIT_WINDOW_MS - ESTIMATE_GUARD_MS : fallbackExpiry;
      add(
        "\u5957\u9910\u79EF\u5206",
        totalRemain,
        totalRow?.total ?? firstDefined(root.package_credit_total, root.creditTotal),
        totalRow?.used,
        expiry,
        "\u79EF\u5206"
      );
    } else if (expiring > 0) {
      add("\u5373\u5C06\u5230\u671F\u79EF\u5206", expiring, expiring, 0, now + CREDIT_WINDOW_MS - ESTIMATE_GUARD_MS, "\u79EF\u5206");
    }
    for (const batch of asArray(root.creditBatches ?? root.credit_batches ?? root.batches ?? root.data?.creditBatches)) {
      const remain = finiteNumber2(firstDefined(batch.remain, batch.amount, batch.balance));
      const expireAt = parseDateMs(firstDefined(batch.expireAt, batch.expire_at, batch.endDate, batch.end_date));
      add(
        String(firstDefined(batch.name, batch.title, "\u79EF\u5206\u6279\u6B21")),
        remain,
        firstDefined(batch.total, batch.totalAmount),
        firstDefined(batch.used),
        expireAt,
        firstDefined(batch.unit, "\u79EF\u5206")
      );
    }
    return rows;
  }
  getCachedUsage(accountId) {
    if (!accountId) return void 0;
    return this.usageCache.get(accountId);
  }
  clearUsageCache(accountId) {
    if (accountId) this.usageCache.delete(accountId);
    else this.usageCache.clear();
  }
  async usage(options = {}) {
    const credential = options.credential ?? await this.store.ensure();
    const accountId = credential.id || identityOf(credential);
    const now = this.clockNow();
    const cached = this.usageCache.get(accountId);
    if (!options.force && cached && now - cached.atMs < CREDIT_CACHE_TTL_MS && cached.credits) {
      return cached.credits;
    }
    const url = this.baseUrl + STATISTICS_PATH;
    const response = await this.signedFetch(url, { method: "GET" }, { credential });
    if (!response.ok) {
      const text = (await response.text()).slice(0, 300);
      const err = "CodeArts \u7EDF\u8BA1\u63A5\u53E3\u8FD4\u56DE HTTP " + response.status + "\uFF1A" + text;
      this.usageCache.set(accountId, { atMs: now, error: err });
      throw new Error(err);
    }
    const data = await this.readJsonResponse(response);
    const root = data?.data ?? data ?? {};
    const credits = this.creditRows(root);
    const sumFromRows = credits.reduce((acc, row) => acc + finiteNumber2(row.remain), 0);
    const rawAvailable = finiteNumber2(firstDefined(
      root.package_credit_remain,
      root.creditRemain,
      root.available,
      asArray(root.metrics).find?.((m) => m?.key === "package_credit_remain" || m?.name === "usageTotalPackageCredit")?.package_credit_remain,
      asArray(root.metrics).find?.((m) => m?.key === "package_credit_remain")?.value
    ));
    const available = sumFromRows > 0 ? sumFromRows : rawAvailable;
    const pkg = root.package && typeof root.package === "object" ? root.package : null;
    const planName = String(firstDefined(
      pkg?.package_name_en,
      pkg?.package_name_cn,
      root.plan_name,
      root.planName,
      root.subscription?.planName
    ) ?? "").trim();
    const wallets = [];
    for (const metric of asArray(root.metrics)) {
      const mName = String(firstDefined(metric?.name, metric?.key, "") ?? "").trim();
      if (!mName || metric?.show === false || metric?.show === "false") continue;
      const remain = finiteOptional(metric.package_credit_remain);
      const total = finiteOptional(metric.package_credit_amount);
      const used = finiteOptional(metric.package_credit_used);
      const usedTokens = finiteNumber2(metric.usage_token_num);
      const allowance = finiteNumber2(metric.package_token_amount);
      if (remain === void 0 && total === void 0 && usedTokens <= 0 && allowance <= 1) continue;
      wallets.push({
        name: mName,
        label: METER_LABELS[mName] || mName,
        remain: remain ?? Math.max(0, allowance - usedTokens),
        total: total ?? (allowance > 1 ? allowance : void 0),
        used: used ?? (usedTokens > 0 ? usedTokens : void 0),
        unit: remain !== void 0 ? "\u79EF\u5206" : "token"
      });
    }
    const expiringRows = credits.filter((r) => typeof r.expireAt === "number" && validExpiry(r.expireAt, now));
    const expiring7dAmount = expiringRows.reduce((acc, r) => acc + finiteNumber2(r.remain), 0);
    const nearestExpireAt = expiringRows.length ? Math.min(...expiringRows.map((r) => r.expireAt)) : null;
    const snapshot2 = {
      available,
      availableView: available > 0 ? "\u53EF\u7528 " + compact(available) + " \u79EF\u5206" : "\u6682\u65E0\u53EF\u7528\u79EF\u5206",
      planName,
      source: "account",
      credits,
      sources: [{ name: "account", label: "\u8D26\u53F7\u4E3B\u989D\u5EA6", remain: available, unit: "\u79EF\u5206" }],
      wallets,
      subscription: {
        planName,
        planCode: String(pkg?.spec_code ?? ""),
        resetDate: String(root.end_date ?? "")
      },
      ...expiring7dAmount > 0 ? { expiring7dAmount } : {},
      nearestExpireAt
    };
    this.usageCache.set(accountId, { atMs: now, credits: snapshot2 });
    return snapshot2;
  }
  async welfareCampaigns(force = false) {
    const now = this.clockNow();
    if (!force && this.welfareCache && now - this.welfareCache.atMs < WELFARE_CACHE_TTL_MS) {
      return this.welfareCache.value;
    }
    const url = this.apiBase + WELFARE_DELIVERY_PATH;
    const response = await this.signedFetch(url, {
      method: "GET",
      headers: { "Content-Type": "application/json", "Agent-Type": "PromptCenter" }
    }, { includeHost: true, domainless: true });
    if (!response.ok) return this.welfareCache?.value ?? [];
    const data = await this.readJsonResponse(response).catch(() => ({}));
    if (finiteNumber2(data?.code, -1) !== 0) return this.welfareCache?.value ?? [];
    const rows = asArray(firstDefined(data?.data?.items, data?.data?.campaigns, data?.campaigns, data?.data));
    const mapped = rows.map((row) => {
      const id = String(firstDefined(row.campaignId, row.id) ?? "");
      const kind = String(firstDefined(row.type, row.kind) ?? "");
      return {
        id,
        campaignId: id,
        kind,
        type: kind,
        title: String(firstDefined(row.title, row.name) ?? ""),
        claimable: Boolean(firstDefined(row.claimable, false)),
        status: String(firstDefined(row.status, "")),
        benefitAmount: finiteNumber2(firstDefined(row.benefitAmount, row.benefit_amount)),
        benefitUnit: String(firstDefined(row.benefitUnit, row.benefit_unit, ""))
      };
    }).filter((row) => row.id);
    this.welfareCache = { atMs: now, value: mapped };
    return mapped;
  }
  welfareLedgerSummary() {
    const now = this.clockNow();
    const dayKey = String(Math.floor((now + WELFARE_DAY_OFFSET_MS) / 864e5));
    const ledger = readJson(ledgerPath(), null);
    if (!ledger || ledger.version !== WELFARE_LEDGER_VERSION) {
      return { todayAttempts: 0, maxAttempts: WELFARE_MAX_ATTEMPTS, day: dayKey };
    }
    const attempt = ledger.attempts?.[dayKey];
    const lastAt = finiteNumber2(attempt?.lastAt || ledger.lastAttemptMs);
    const nextEligibleAtMs = lastAt > 0 && now - lastAt < WELFARE_MIN_GAP_MS ? lastAt + WELFARE_MIN_GAP_MS : void 0;
    return {
      todayAttempts: finiteNumber2(attempt?.count),
      maxAttempts: WELFARE_MAX_ATTEMPTS,
      ...nextEligibleAtMs ? { nextEligibleAtMs } : {},
      day: dayKey,
      lastOutcome: ledger.lastOutcome || (ledger.accepted ? "Confirmed" : void 0)
    };
  }
  async claim(campaignId) {
    const id = String(campaignId ?? "");
    if (!id) return "NotEligible";
    const now = this.clockNow();
    const dayKey = String(Math.floor((now + WELFARE_DAY_OFFSET_MS) / 864e5));
    const ledger = readJson(ledgerPath(), { version: WELFARE_LEDGER_VERSION, day: dayKey, attempts: {}, lastAttemptMs: 0, accepted: false, campaigns: {} });
    if (ledger.version !== WELFARE_LEDGER_VERSION || Number(ledger.day) > Number(dayKey)) {
      throw new Error("CodeArts \u798F\u5229\u53F0\u8D26\u7248\u672C\u65E0\u6548\uFF0C\u672A\u63D0\u4EA4\u9886\u53D6");
    }
    ledger.attempts ??= {};
    ledger.campaigns ??= {};
    const attempt = ledger.attempts[dayKey] ?? { count: 0, lastAt: 0 };
    if (finiteNumber2(attempt.count) >= WELFARE_MAX_ATTEMPTS || now - finiteNumber2(attempt.lastAt) < WELFARE_MIN_GAP_MS) {
      return "Skipped";
    }
    attempt.count = finiteNumber2(attempt.count) + 1;
    attempt.lastAt = now;
    ledger.attempts[dayKey] = attempt;
    ledger.day = dayKey;
    ledger.lastAttemptMs = now;
    ledger.accepted = false;
    ledger.lastOutcome = "Pending";
    const idempotentKey = "claim_" + id + "_" + now;
    ledger.campaigns[idempotentKey] = { campaignId: id, idempotentKey, claimed: false, confirmed: false, createdAt: now };
    atomicWrite(ledgerPath(), ledger);
    const claimResponse = await this.signedFetch(this.apiBase + WELFARE_CLAIM_PATH, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Agent-Type": "PromptCenter" },
      body: JSON.stringify({ campaignId: id, idempotentKey, channel: "IDE" })
    }, { includeHost: true, domainless: true });
    const claimJson = await this.readJsonResponse(claimResponse).catch(() => ({}));
    if (finiteNumber2(claimJson?.code, -1) !== 0 || String(claimJson?.data?.campaignId ?? id) !== id) {
      ledger.lastOutcome = "Skipped";
      atomicWrite(ledgerPath(), ledger);
      return "Skipped";
    }
    ledger.campaigns[idempotentKey].claimed = true;
    atomicWrite(ledgerPath(), ledger);
    const confirmResponse = await this.signedFetch(this.apiBase + WELFARE_CONFIRM_PATH, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Agent-Type": "PromptCenter" },
      body: JSON.stringify({ campaignId: id })
    }, { includeHost: true, domainless: true });
    const confirmJson = await this.readJsonResponse(confirmResponse).catch(() => ({}));
    if (finiteNumber2(confirmJson?.code, -1) !== 0) {
      ledger.lastOutcome = "Skipped";
      atomicWrite(ledgerPath(), ledger);
      return "Skipped";
    }
    ledger.campaigns[idempotentKey].confirmed = true;
    atomicWrite(ledgerPath(), ledger);
    const after = await this.welfareCampaigns();
    const row = after.find((item) => item.id === id);
    if (!row || row.claimable || !["CONFIRMED", "CONSUMED"].includes(row.status)) {
      ledger.lastOutcome = "Pending";
      atomicWrite(ledgerPath(), ledger);
      return "Pending";
    }
    ledger.accepted = true;
    ledger.lastOutcome = "Confirmed";
    atomicWrite(ledgerPath(), ledger);
    return "Confirmed";
  }
};

// src/index.ts
import { randomBytes as randomBytes2 } from "node:crypto";
var Config = Schema.object({
  enabled: Schema.boolean().default(true).description("Enable the CodeArts provider route").volatile(),
  baseUrl: Schema.string().default(BASE_URL).description("CodeArts gateway base URL").volatile(),
  apiBase: Schema.string().default(RESOURCE_URL).description("CodeArts resource API base URL").volatile(),
  showComposerCredits: Schema.boolean().default(true).description("Show a compact credit pill when credits are available").volatile(),
  composerDockPosition: Schema.string().default("composer").description("Where to show the composer credit pill: composer or dock").volatile(),
  pollIntervalSec: Schema.number().default(300).description("Credit status poll interval in seconds").volatile(),
  sidebarPanelEnabled: Schema.boolean().default(false).description("Show an independent CodeArts entry in the left sidebar").volatile(),
  iconStyle: Schema.string().default("color").description("Plugin icon style: color or mono").volatile(),
  stripHarnessIdentity: Schema.boolean().default(true).description("Avoid sending foreign agent identities to CodeArts").volatile(),
  poolFailoverEnabled: Schema.boolean().default(false).description("Try fallback saved accounts if active account stream fails").volatile(),
  sessionOpenCapability: Schema.string().default("").description("Optional host capability name used to open a CodeArts session").volatile(),
  sessionCloseCapability: Schema.string().default("").description("Optional host capability name used to close a CodeArts session").volatile(),
  credentialRefreshCapability: Schema.string().default("").description("Optional host capability name used to refresh CodeArts credentials").volatile(),
  shimToken: Schema.string().default("").description("Bearer token required by the loopback OpenAI-compatible shim").volatile(),
  visibleModelIds: Schema.array(Schema.string()).default([]).description("Explicit list of visible CodeArts model IDs").volatile(),
  visibleModelsExplicit: Schema.boolean().default(false).description("Whether visibleModelIds has been explicitly configured").volatile(),
  imageModelIds: Schema.array(Schema.string()).default([]).description("Model IDs with image input enabled").volatile(),
  imageSelectionExplicit: Schema.boolean().default(false).description("Whether imageModelIds has been explicitly configured").volatile(),
  defaultEfforts: Schema.dict(Schema.string()).default({}).description("Per-model default reasoning effort").volatile(),
  contextOverrides: Schema.dict(Schema.number()).default({}).description("Per-model context window budget overrides").volatile()
}).description("CodeArts connection settings");
var inject = ["llm", "settings"];
function settingsNamespaceOf(ctx) {
  const id = ctx?.fiber?.entry?.options?.id;
  if (typeof id === "string" && id !== "") return id;
  try {
    const row = ctx?.settings?.describe?.()?.find?.((item) => String(item?.ns ?? "").includes("codearts"));
    if (row?.ns) return String(row.ns);
  } catch {
  }
  return name;
}
function unwrap(value) {
  if (value && typeof value === "object" && typeof value.get === "function") return unwrap(value.get());
  if (Array.isArray(value)) return value.map(unwrap);
  if (value && typeof value === "object") {
    const out = {};
    for (const [key, item] of Object.entries(value)) out[key] = unwrap(item);
    return out;
  }
  return value;
}
function json2(res, status, value) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(value));
}
async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  if (chunks.length === 0) return {};
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}
function queryParam(req, key) {
  try {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    return url.searchParams.get(key) ?? "";
  } catch {
    return "";
  }
}
function capabilitiesFromConfig(cfg) {
  const rawEfforts = cfg.defaultEfforts && typeof cfg.defaultEfforts === "object" ? cfg.defaultEfforts : {};
  const defaultEfforts = {};
  for (const [k, v] of Object.entries(rawEfforts)) {
    if (typeof v === "string" && v.trim() !== "") {
      const norm = v.trim().toLowerCase();
      defaultEfforts[k] = norm === "none" ? "off" : norm;
    }
  }
  const rawCtx = cfg.contextOverrides && typeof cfg.contextOverrides === "object" ? cfg.contextOverrides : {};
  const contextOverrides = {};
  for (const [k, v] of Object.entries(rawCtx)) {
    const num = Number(v);
    if (Number.isFinite(num) && num > 0) contextOverrides[k] = Math.round(num);
  }
  return {
    showComposerCredits: cfg.showComposerCredits !== false,
    composerDockPosition: cfg.composerDockPosition === "dock" ? "dock" : "composer",
    pollIntervalSec: typeof cfg.pollIntervalSec === "number" && cfg.pollIntervalSec >= 30 ? cfg.pollIntervalSec : 300,
    sidebarPanelEnabled: cfg.sidebarPanelEnabled === true,
    iconStyle: cfg.iconStyle === "mono" ? "mono" : "color",
    stripHarnessIdentity: cfg.stripHarnessIdentity !== false,
    poolFailoverEnabled: cfg.poolFailoverEnabled === true,
    baseUrl: String(cfg.baseUrl || BASE_URL).replace(/\/$/, ""),
    apiBase: String(cfg.apiBase || RESOURCE_URL).replace(/\/$/, ""),
    sessionOpenCapability: String(cfg.sessionOpenCapability || ""),
    sessionCloseCapability: String(cfg.sessionCloseCapability || ""),
    credentialRefreshCapability: String(cfg.credentialRefreshCapability || ""),
    shimTokenConfigured: Boolean(cfg.shimToken || process.env.DSH_CODEARTS_SHIM_TOKEN),
    imageModelIds: Array.isArray(cfg.imageModelIds) ? cfg.imageModelIds.map(String) : [],
    defaultEfforts,
    contextOverrides
  };
}
function toPublicModels(rawModels, caps) {
  const imageIds = caps.imageModelIds;
  return (Array.isArray(rawModels) ? rawModels : []).map((model) => {
    const overrideCtx = caps.contextOverrides[model.id];
    const baseCtx = Number(model.contextWindow || 0);
    const contextWindow = typeof overrideCtx === "number" && overrideCtx > 0 ? baseCtx > 0 ? Math.min(baseCtx, overrideCtx) : overrideCtx : baseCtx;
    const defaultEffort = caps.defaultEfforts[model.id] ?? "";
    return {
      id: model.id,
      name: model.name || model.id,
      source: model.source || "builtin",
      benefit: Boolean(model.benefit || model.source === "benefit"),
      contextWindow,
      maxTokens: Number(model.maxOutputTokens || 0),
      vision: imageIds.length ? imageIds.includes(model.id) : Boolean(model.supportsImages),
      toolCall: model.supportsToolCall !== false,
      reasoning: true,
      efforts: [...REASONING_EFFORT_IDS],
      ...normalizeEffortId(defaultEffort) ? { defaultEffort: normalizeEffortId(defaultEffort) } : {},
      ...model.description ? { description: model.description } : {}
    };
  });
}
function apply(ctx, initialConfig) {
  let config = unwrap(initialConfig ?? {});
  const settingsNs = settingsNamespaceOf(ctx);
  const store = new CodeArtsCredentialStore();
  const probeStore = /* @__PURE__ */ new Map();
  const getSettings = () => {
    try {
      return ctx?.get?.("settings") ?? ctx?.settings;
    } catch {
      return void 0;
    }
  };
  const readLiveConfig = () => {
    try {
      const settings = getSettings();
      const row = settings?.describe?.()?.find?.((item) => item?.ns === settingsNs);
      if (row?.value && typeof row.value === "object") {
        config = { ...config, ...unwrap(row.value) };
      }
    } catch {
    }
    return config;
  };
  const writeConfigPatch = async (patch) => {
    const next = { ...readLiveConfig(), ...patch };
    const settings = getSettings();
    if (typeof settings?.update === "function") {
      await settings.update(settingsNs, patch);
    } else if (typeof settings?.mutate === "function") {
      await settings.mutate(settingsNs, (cur) => ({ ...cur && typeof cur === "object" ? cur : {}, ...patch }), void 0);
    } else if (typeof settings?.set === "function") {
      await settings.set(settingsNs, next);
    }
    config = next;
    return config;
  };
  const hostCall = async (capability, params) => {
    if (typeof capability !== "string" || capability === "") return void 0;
    const host = ctx?.host ?? ctx?.runtime ?? globalThis;
    const invoke = host?.[capability] ?? host?.call?.(capability);
    if (typeof invoke !== "function") return void 0;
    return invoke(params ?? {});
  };
  if (config.credentialRefreshCapability) {
    globalThis.__codeartsHostCredentialRefresh = (params) => hostCall(config.credentialRefreshCapability, params);
  }
  const client = new CodeArtsUpstreamClient(store, {
    baseUrl: config.baseUrl,
    apiBase: config.apiBase,
    clockNow: () => Date.now(),
    sessionOpen: () => hostCall(readLiveConfig().sessionOpenCapability, {}),
    sessionClose: () => hostCall(readLiveConfig().sessionCloseCapability, {})
  });
  const getPreferences = () => {
    const live = readLiveConfig();
    return {
      enabled: live.enabled !== false,
      visibleModelIds: Array.isArray(live.visibleModelIds) ? live.visibleModelIds.map(String) : [],
      visibleModelsExplicit: live.visibleModelsExplicit === true,
      imageModelIds: Array.isArray(live.imageModelIds) ? live.imageModelIds.map(String) : [],
      imageSelectionExplicit: live.imageSelectionExplicit === true,
      defaultEfforts: capabilitiesFromConfig(live).defaultEfforts,
      contextOverrides: capabilitiesFromConfig(live).contextOverrides,
      poolFailoverEnabled: live.poolFailoverEnabled === true
    };
  };
  const pendingOAuth = /* @__PURE__ */ new Map();
  const pruneOAuthState = () => {
    const now = Date.now();
    for (const [key, value] of pendingOAuth.entries()) {
      if (now - value.createdAt > OAUTH_STATE_TTL_MS) pendingOAuth.delete(key);
    }
  };
  const adapter = new CodeArtsAdapter(client, {
    stripHarnessIdentity: config.stripHarnessIdentity,
    getPreferences
  });
  const disposers = [];
  const refreshCatalogBackground = () => {
    if (!store.get()) return;
    void client.refreshModels().then(() => {
      adapter.setModels(client.models);
      refreshModelDiscovery();
    }).catch((error) => {
      recordFailure(error);
    });
  };
  const refreshModelDiscovery = () => {
    try {
      ctx.llm?.refreshModelDiscovery?.(settingsNs);
    } catch {
    }
    try {
      ctx.emit?.("llm/models-updated", { provider: PROVIDER });
    } catch {
    }
  };
  const disposeHandle = (handle) => {
    try {
      if (typeof handle === "function") handle();
      else handle?.dispose?.();
    } catch {
    }
  };
  let adapterHandle;
  if (config.enabled !== false && typeof ctx.llm?.registerAdapter === "function") {
    adapterHandle = ctx.llm.registerAdapter([PROVIDER], adapter);
  } else if (config.enabled !== false && typeof ctx.llm?.register === "function") {
    const dispose = ctx.llm.register(PROVIDER, adapter);
    if (typeof dispose === "function") disposers.push(dispose);
  }
  disposers.push(() => disposeHandle(adapterHandle));
  let directoryHandle;
  if (typeof ctx.llm?.registerConfigurableProviders === "function") {
    directoryHandle = ctx.llm.registerConfigurableProviders([{
      provider: PROVIDER,
      displayName: PROVIDER_DISPLAY_NAME,
      settingsNs,
      settingsPath: [],
      declared: false
    }]);
  }
  disposers.push(() => disposeHandle(directoryHandle));
  let discoveryHandle;
  if (typeof ctx.llm?.registerModelDiscovery === "function") {
    discoveryHandle = ctx.llm.registerModelDiscovery(settingsNs, async (request) => {
      const live = readLiveConfig();
      if (live.enabled === false) return [];
      if (request?.provider && request.provider !== PROVIDER) return [];
      if (store.get()) {
        await client.listModels();
      }
      const decorated = await adapter.listModels();
      return decorated.map((model) => ({
        id: model.id,
        name: model.name,
        ...model.contextWindow ? { contextWindow: model.contextWindow } : {},
        ...model.maxOutputTokens ? { maxTokens: model.maxOutputTokens } : {},
        inputModalities: model.inputModalities,
        ...model.benefit ? { badge: { text: "\u798F\u5229", tone: "info" } } : {}
      }));
    });
  }
  disposers.push(() => disposeHandle(discoveryHandle));
  const saveOAuthCredential = async (tokenFields, pkce, dpopKeyPair, extra2 = {}) => {
    const saved = store.set({
      ...tokenFields,
      oauthContext: {
        pkcePair: { codeVerifier: pkce.codeVerifier, codeChallenge: pkce.codeChallenge, codeChallengeMethod: pkce.codeChallengeMethod },
        dpopKeyPair,
        clientId: tokenFields.clientId || OAUTH_CLIENT_ID,
        ...extra2.port ? { redirectPort: extra2.port } : {}
      },
      source: "oauth-web"
    }, { source: "oauth-web" });
    client.clearUsageCache();
    try {
      await client.refreshModels(true);
      adapter.setModels(client.models);
    } catch {
    }
    refreshModelDiscovery();
    logInfo("oauth credential saved:", saved.identity);
    return saved;
  };
  let detailInflight = null;
  const runDetailFetch = (force) => {
    if (detailInflight) return detailInflight;
    detailInflight = Promise.allSettled([
      client.usage({ force }),
      client.listModels(force).then((list) => {
        adapter.setModels(client.models);
        return list;
      }),
      client.welfareCampaigns(force)
    ]).finally(() => {
      detailInflight = null;
    });
    return detailInflight;
  };
  const buildSnapshot = async (options = {}) => {
    const startedAtMs = Date.now();
    const live = readLiveConfig();
    const caps = capabilitiesFromConfig(live);
    const active = store.get();
    const activeId = active ? active.id || identityOf(active) : void 0;
    let credits;
    let creditsError;
    let campaigns = [];
    let campaignsError;
    if (active) {
      if (options.detail || options.refresh) {
        const [usageResult, modelsResult, welfareResult] = await runDetailFetch(Boolean(options.refresh));
        if (usageResult.status === "fulfilled") {
          credits = usageResult.value;
        } else {
          creditsError = safeErrorMessage(usageResult.reason);
          recordFailure(creditsError);
        }
        if (modelsResult.status === "rejected") recordFailure(modelsResult.reason);
        if (welfareResult.status === "fulfilled") {
          campaigns = welfareResult.value;
        } else {
          campaignsError = safeErrorMessage(welfareResult.reason);
        }
      } else {
        const cached = client.getCachedUsage(activeId);
        if (cached?.credits) credits = cached.credits;
        else if (cached?.error) creditsError = cached.error;
      }
    }
    const accounts = store.listAccounts().map((acc) => {
      const cached = client.getCachedUsage(acc.id);
      return {
        ...acc,
        ...acc.current && credits ? { credits } : cached?.credits ? { credits: cached.credits } : {},
        ...acc.current && creditsError ? { creditsError } : cached?.error ? { creditsError: cached.error } : {}
      };
    });
    const models = toPublicModels(client.models, caps);
    const visibleModelsExplicit = live.visibleModelsExplicit === true;
    const rawVisible = Array.isArray(live.visibleModelIds) ? live.visibleModelIds.map(String) : [];
    const visibleModelIds = visibleModelsExplicit ? rawVisible : models.map((m) => m.id);
    const statusValue = !active ? "signed-out" : creditsError || active.needsRelogin ? "error" : "signed-in";
    const cat = client.catalogStatus();
    const probes = {};
    for (const [k, v] of probeStore.entries()) probes[k] = v;
    return {
      plugin: name,
      version: PLUGIN_VERSION,
      providerId: PROVIDER,
      origin: caps.baseUrl,
      apiBase: caps.apiBase,
      enabled: live.enabled !== false,
      status: statusValue,
      ...activeId ? { activeAccountId: activeId } : {},
      ...active ? { activeAccountName: displayNameOf(active) } : {},
      accounts,
      desktopCandidates: store.discoverDesktopCandidates(),
      ...credits ? { credits } : {},
      ...creditsError ? { creditsError } : {},
      models,
      visibleModelIds,
      visibleModelsExplicit,
      imageSelectionExplicit: live.imageSelectionExplicit === true,
      ...cat.refreshedAtMs ? { catalogRefreshedAtMs: cat.refreshedAtMs } : {},
      catalogWarnings: cat.warnings,
      probes,
      welfare: {
        campaigns,
        ...campaignsError ? { campaignsError } : {},
        ...client.welfareLedgerSummary()
      },
      capabilities: caps,
      hostCapabilities: {
        sessionOpenConfigured: Boolean(caps.sessionOpenCapability),
        sessionCloseConfigured: Boolean(caps.sessionCloseCapability),
        credentialRefreshConfigured: Boolean(caps.credentialRefreshCapability)
      },
      recentFailures: readFailures(),
      logs: readLogs(60),
      snapshotMs: Date.now() - startedAtMs
    };
  };
  const status = () => ({
    plugin: name,
    version: PLUGIN_VERSION,
    provider: PROVIDER,
    enabled: readLiveConfig().enabled !== false,
    configured: Boolean(store.get()),
    credential: store.view(),
    models: client.models.map((model) => model.id)
  });
  if (typeof ctx.inject === "function") {
    const disposeWeb = ctx.inject(["webServer"], (injected) => {
      const server = injected.webServer;
      const routeDisposers = [];
      const register = (routePath, handler) => {
        if (typeof server?.register !== "function") return () => {
        };
        try {
          return server.register({ kind: "exact", path: routePath, handler });
        } catch (error) {
          if (!/duplicate exact route/i.test(String(error?.message ?? error))) throw error;
          return () => {
          };
        }
      };
      const jsonHandler = (fn) => async (req, res) => {
        try {
          json2(res, 200, await fn(req, res));
        } catch (error) {
          const msg = safeErrorMessage(error);
          recordFailure(msg);
          json2(res, 400, { error: msg, message: msg });
        }
      };
      const routes = [
        [ROUTE_PREFIX + "/status", jsonHandler(() => status())],
        [ROUTE_PREFIX + "/snapshot", jsonHandler(async (req) => {
          const detail = queryParam(req, "detail") === "1";
          const refresh = queryParam(req, "refresh") === "1";
          return buildSnapshot({ detail, refresh });
        })],
        [ROUTE_PREFIX + "/toggle", jsonHandler(async (req) => {
          const body = await readBody(req);
          const enabled = Boolean(body.enabled);
          await writeConfigPatch({ enabled });
          refreshModelDiscovery();
          logInfo("provider toggled:", enabled);
          return buildSnapshot({ detail: true });
        })],
        [ROUTE_PREFIX + "/credential", jsonHandler(async (req) => {
          if (req.method === "GET") return store.view();
          const saved = store.set(await readBody(req), { source: "manual" });
          client.clearUsageCache();
          refreshModelDiscovery();
          logInfo("credential saved:", saved.identity);
          return saved;
        })],
        [ROUTE_PREFIX + "/credential/refresh", jsonHandler(async () => {
          const refreshed = await store.refresh();
          client.clearUsageCache(refreshed.identity);
          logInfo("credential refreshed:", refreshed.identity);
          return { ok: true, credential: refreshed, snapshot: await buildSnapshot({ detail: true, refresh: true }) };
        })],
        [ROUTE_PREFIX + "/accounts/import", jsonHandler(async (req) => {
          const body = await readBody(req);
          const input = body.raw ?? body.text ?? body;
          const isCookieExport = Array.isArray(input) && input.length > 0 || Boolean(input && typeof input === "object" && Array.isArray(input.cookies));
          if (isCookieExport) {
            const saved2 = store.setCookies(input);
            refreshModelDiscovery();
            logInfo("web cookie session saved via import:", saved2.identity, saved2.cookieCount);
            return { ...saved2, snapshot: await buildSnapshot({ detail: true }) };
          }
          const saved = store.set(input, { source: "manual" });
          client.clearUsageCache(saved.identity);
          try {
            await client.refreshModels(true);
            adapter.setModels(client.models);
          } catch {
          }
          refreshModelDiscovery();
          logInfo("account imported:", saved.identity);
          return { ok: true, credential: saved, snapshot: await buildSnapshot({ detail: true, refresh: true }) };
        })],
        [ROUTE_PREFIX + "/oauth/start", jsonHandler(async (req) => {
          const body = await readBody(req);
          pruneOAuthState();
          const port = Number(body.port) > 0 ? Number(body.port) : 43123;
          const pkce = generatePkcePair();
          const dpopKeyPair = generateDpopKeyPair();
          const ticketId = randomBytes2(32).toString("hex");
          const state = randomBytes2(12).toString("hex");
          pendingOAuth.set(state, { pkce, dpopKeyPair, ticketId, port, createdAt: Date.now() });
          const authorizeUrl = buildAuthorizeUrl({
            codeChallenge: pkce.codeChallenge,
            ticketId,
            port,
            clientId: OAUTH_CLIENT_ID
          });
          logInfo("oauth authorize url generated:", state);
          return {
            state,
            port,
            authorizeUrl,
            expiresAt: Date.now() + OAUTH_STATE_TTL_MS,
            hint: "\u5728\u6D4F\u89C8\u5668\u6253\u5F00\u6388\u6743\u94FE\u63A5\u5B8C\u6210\u767B\u5F55\uFF0C\u7136\u540E\u7C98\u8D34\u5730\u5740\u680F\u91CC\u7684\u5B8C\u6574\u56DE\u8C03\u5730\u5740\uFF08\u542B code=\u2026\uFF09"
          };
        })],
        [ROUTE_PREFIX + "/oauth/finish", jsonHandler(async (req) => {
          const body = await readBody(req);
          pruneOAuthState();
          const state = String(body.state || "");
          const pending = pendingOAuth.get(state);
          if (!pending) throw new Error("\u6388\u6743\u4F1A\u8BDD\u5DF2\u8FC7\u671F\u6216\u4E0D\u5B58\u5728\uFF0C\u8BF7\u91CD\u65B0\u751F\u6210\u6388\u6743\u94FE\u63A5");
          const code = extractCodeFromCallback(body.callbackUrl ?? body.code ?? body.raw ?? "");
          const tokenFields = await exchangeAuthorizationCode({
            code,
            codeVerifier: pending.pkce.codeVerifier,
            dpopKeyPair: pending.dpopKeyPair,
            port: pending.port,
            clientId: OAUTH_CLIENT_ID
          });
          pendingOAuth.delete(state);
          const saved = await saveOAuthCredential(tokenFields, pending.pkce, pending.dpopKeyPair, { port: pending.port });
          return { ok: true, credential: saved, snapshot: await buildSnapshot({ detail: true, refresh: true }) };
        })],
        [ROUTE_PREFIX + "/oauth/cookies", jsonHandler(async (req) => {
          const body = await readBody(req);
          const cookies = parseCookieExport(body.cookies ?? body.raw ?? body.text ?? body);
          const pkce = generatePkcePair();
          const dpopKeyPair = generateDpopKeyPair();
          const ticketId = randomBytes2(32).toString("hex");
          const port = Number(body.port) > 0 ? Number(body.port) : 43123;
          const authorized = await authorizeWithCookies({
            cookies,
            pkce,
            codeChallenge: pkce.codeChallenge,
            ticketId,
            port,
            clientId: OAUTH_CLIENT_ID
          });
          const tokenFields = await exchangeAuthorizationCode({
            code: authorized.code,
            codeVerifier: pkce.codeVerifier,
            dpopKeyPair,
            port,
            clientId: OAUTH_CLIENT_ID
          });
          const saved = await saveOAuthCredential(tokenFields, pkce, dpopKeyPair, { port });
          return {
            ok: true,
            credential: saved,
            callbackUrl: authorized.callbackUrl,
            snapshot: await buildSnapshot({ detail: true, refresh: true })
          };
        })],
        [ROUTE_PREFIX + "/accounts/cookies", jsonHandler(async (req) => {
          const body = await readBody(req);
          const payload = body.cookies ?? body.raw ?? body.text ?? body;
          const saved = store.setCookies(payload);
          refreshModelDiscovery();
          logInfo("web cookie session saved:", saved.identity, saved.cookieCount);
          return { ...saved, snapshot: await buildSnapshot({ detail: true }) };
        })],
        [ROUTE_PREFIX + "/accounts/desktop", jsonHandler(async (req) => {
          const body = await readBody(req);
          const saved = store.importDesktopAuth(body.key);
          client.clearUsageCache(saved.identity);
          try {
            await client.refreshModels(true);
            adapter.setModels(client.models);
          } catch {
          }
          refreshModelDiscovery();
          logInfo("desktop account imported:", saved.identity);
          return { ok: true, credential: saved, snapshot: await buildSnapshot({ detail: true, refresh: true }) };
        })],
        [ROUTE_PREFIX + "/accounts/select", jsonHandler(async (req) => {
          const body = await readBody(req);
          const selected = store.selectAccount(String(body.id || ""));
          refreshModelDiscovery();
          logInfo("account selected:", selected.identity);
          return { ok: true, credential: selected, snapshot: await buildSnapshot({ detail: true, refresh: true }) };
        })],
        [ROUTE_PREFIX + "/accounts/remove", jsonHandler(async (req) => {
          const body = await readBody(req);
          const targetId = String(body.id || "");
          store.removeAccount(targetId);
          client.clearUsageCache(targetId);
          refreshModelDiscovery();
          logInfo("account removed:", targetId);
          return { ok: true, snapshot: await buildSnapshot({ detail: true }) };
        })],
        [ROUTE_PREFIX + "/models", jsonHandler(async (req) => {
          const body = await readBody(req);
          client.models = await client.listModels(Boolean(body.force));
          adapter.setModels(client.models);
          return client.models;
        })],
        [ROUTE_PREFIX + "/models/refresh", jsonHandler(async () => {
          await client.refreshModels(true);
          adapter.setModels(client.models);
          refreshModelDiscovery();
          logInfo("models refreshed:", client.models.length);
          return { ok: true, snapshot: await buildSnapshot({ detail: true }) };
        })],
        [ROUTE_PREFIX + "/models/save", jsonHandler(async (req) => {
          const body = await readBody(req);
          const patch = {};
          if (Array.isArray(body.visibleModelIds)) {
            patch.visibleModelIds = body.visibleModelIds.map(String);
            patch.visibleModelsExplicit = true;
          }
          if (Array.isArray(body.imageModelIds)) {
            patch.imageModelIds = body.imageModelIds.map(String);
            patch.imageSelectionExplicit = true;
          }
          if (body.defaultEfforts && typeof body.defaultEfforts === "object") {
            const clean = {};
            for (const [k, v] of Object.entries(body.defaultEfforts)) {
              if (typeof v === "string" && v.trim() !== "") clean[k] = v.trim().toLowerCase();
            }
            patch.defaultEfforts = clean;
          }
          if (body.contextOverrides && typeof body.contextOverrides === "object") {
            const cleanCtx = {};
            for (const [k, v] of Object.entries(body.contextOverrides)) {
              const num = Number(v);
              if (Number.isFinite(num) && num > 0) cleanCtx[k] = Math.round(num);
            }
            patch.contextOverrides = cleanCtx;
          }
          await writeConfigPatch(patch);
          refreshModelDiscovery();
          logInfo("models config saved");
          return { ok: true, snapshot: await buildSnapshot({ detail: true }) };
        })],
        [ROUTE_PREFIX + "/models/probe", jsonHandler(async (req) => {
          const body = await readBody(req);
          const modelId = String(body.modelId || "");
          if (!modelId) throw new Error("\u7F3A\u5C11 modelId");
          const result = await adapter.probeModel(modelId, body.speedtest === true);
          probeStore.set(modelId, result);
          if (!result.ok && result.error) recordFailure(modelId + ": " + result.error);
          return { ok: result.ok, probe: result, snapshot: await buildSnapshot() };
        })],
        [ROUTE_PREFIX + "/models/probe-batch", jsonHandler(async (req) => {
          const body = await readBody(req);
          const mode = String(body.mode || "enabled");
          const speedtest = mode === "speedtest" || body.speedtest === true;
          const live = readLiveConfig();
          const allIds = client.models.map((m) => m.id);
          const targetIds = mode === "all" ? allIds : live.visibleModelsExplicit && Array.isArray(live.visibleModelIds) ? allIds.filter((id) => live.visibleModelIds.includes(id)) : allIds;
          const results = [];
          for (const modelId of targetIds) {
            const resProbe = await adapter.probeModel(modelId, speedtest);
            probeStore.set(modelId, resProbe);
            if (!resProbe.ok && resProbe.error) recordFailure(modelId + ": " + resProbe.error);
            results.push(resProbe);
          }
          return { ok: true, results, snapshot: await buildSnapshot() };
        })],
        [ROUTE_PREFIX + "/usage", jsonHandler(() => client.usage({ force: true }))],
        [ROUTE_PREFIX + "/welfare", jsonHandler(async (req) => {
          if (req.method === "GET") {
            const campaigns = await client.welfareCampaigns();
            return { campaigns, ...client.welfareLedgerSummary() };
          }
          const body = await readBody(req);
          return client.claim(body.id ?? body.campaignId);
        })],
        [ROUTE_PREFIX + "/welfare/claim", jsonHandler(async (req) => {
          const body = await readBody(req);
          let targetId = String(body.campaignId ?? body.id ?? "");
          if (!targetId) {
            const list = await client.welfareCampaigns();
            const firstClaimable = list.find((item) => item.claimable) ?? list[0];
            targetId = firstClaimable?.id ?? "";
          }
          const outcome = await client.claim(targetId);
          client.clearUsageCache();
          logInfo("welfare claim outcome:", outcome);
          return { ok: outcome === "Confirmed", outcome, snapshot: await buildSnapshot({ detail: true, refresh: true }) };
        })],
        [ROUTE_PREFIX + "/capabilities/save", jsonHandler(async (req) => {
          const body = await readBody(req);
          const patch = {};
          if (typeof body.showComposerCredits === "boolean") patch.showComposerCredits = body.showComposerCredits;
          if (body.composerDockPosition === "dock" || body.composerDockPosition === "composer") patch.composerDockPosition = body.composerDockPosition;
          if (typeof body.pollIntervalSec === "number" && Number.isFinite(body.pollIntervalSec)) {
            patch.pollIntervalSec = Math.max(30, Math.min(3600, Math.round(body.pollIntervalSec)));
          }
          if (typeof body.sidebarPanelEnabled === "boolean") patch.sidebarPanelEnabled = body.sidebarPanelEnabled;
          if (body.iconStyle === "mono" || body.iconStyle === "color") patch.iconStyle = body.iconStyle;
          if (typeof body.stripHarnessIdentity === "boolean") patch.stripHarnessIdentity = body.stripHarnessIdentity;
          if (typeof body.poolFailoverEnabled === "boolean") patch.poolFailoverEnabled = body.poolFailoverEnabled;
          if (typeof body.baseUrl === "string" && body.baseUrl.trim()) patch.baseUrl = body.baseUrl.trim().replace(/\/$/, "");
          if (typeof body.apiBase === "string" && body.apiBase.trim()) patch.apiBase = body.apiBase.trim().replace(/\/$/, "");
          if (typeof body.sessionOpenCapability === "string") patch.sessionOpenCapability = body.sessionOpenCapability.trim();
          if (typeof body.sessionCloseCapability === "string") patch.sessionCloseCapability = body.sessionCloseCapability.trim();
          if (typeof body.credentialRefreshCapability === "string") patch.credentialRefreshCapability = body.credentialRefreshCapability.trim();
          if (typeof body.shimToken === "string") patch.shimToken = body.shimToken;
          const updated = await writeConfigPatch(patch);
          client.setBases(updated.baseUrl, updated.apiBase);
          if (updated.credentialRefreshCapability) {
            globalThis.__codeartsHostCredentialRefresh = (params) => hostCall(updated.credentialRefreshCapability, params);
          } else if (globalThis.__codeartsHostCredentialRefresh) {
            delete globalThis.__codeartsHostCredentialRefresh;
          }
          logInfo("capabilities saved");
          return buildSnapshot({ detail: true });
        })],
        [ROUTE_PREFIX + "/shim/v1/models", (req, res) => handleLoopbackRequest(req, res, { adapter, bearerToken: readLiveConfig().shimToken || process.env.DSH_CODEARTS_SHIM_TOKEN })],
        [ROUTE_PREFIX + "/shim/v1/chat/completions", (req, res) => handleLoopbackRequest(req, res, { adapter, bearerToken: readLiveConfig().shimToken || process.env.DSH_CODEARTS_SHIM_TOKEN })]
      ];
      for (const [routePath, handler] of routes) routeDisposers.push(register(routePath, handler));
      return () => {
        for (const handle of routeDisposers) disposeHandle(handle);
        routeDisposers.length = 0;
      };
    });
    if (disposeWeb !== void 0) disposers.push(() => disposeHandle(disposeWeb));
  }
  refreshCatalogBackground();
  ctx.effect?.(() => () => {
    for (const dispose of disposers.splice(0)) disposeHandle(dispose);
    if (globalThis.__codeartsHostCredentialRefresh) delete globalThis.__codeartsHostCredentialRefresh;
  });
  if (typeof ctx.on === "function") {
    ctx.on("loader/volatile-update", () => {
      try {
        const live = ctx.config?.get?.(settingsNs) ?? initialConfig;
        config = { ...config, ...unwrap(live ?? {}) };
        client.setBases(config.baseUrl, config.apiBase);
        if (config.credentialRefreshCapability) {
          globalThis.__codeartsHostCredentialRefresh = (params) => hostCall(config.credentialRefreshCapability, params);
        }
        refreshModelDiscovery();
      } catch {
      }
    });
    ctx.on("dispose", () => {
      for (const dispose of disposers.splice(0)) disposeHandle(dispose);
      if (globalThis.__codeartsHostCredentialRefresh) delete globalThis.__codeartsHostCredentialRefresh;
    });
  }
  return;
}
export {
  CodeArtsAdapter,
  CodeArtsCredentialStore,
  CodeArtsUpstreamClient,
  Config,
  REASONING_EFFORTS,
  REASONING_EFFORT_IDS,
  REASONING_EFFORT_LABELS,
  apply,
  buildAuthorizeUrl,
  buildUpstreamPayload,
  canonicalQueryOf,
  canonicalUriOf,
  createDpopProof,
  deriveSessionId,
  exchangeAuthorizationCode,
  extractCodeFromCallback,
  generateDpopKeyPair,
  generatePkcePair,
  hostIsLoopback,
  inject,
  name,
  normalizeCookieSession,
  normalizeCredential,
  normalizeEffortId,
  originIsLoopback,
  parseCookieExport,
  redactCredential,
  safeErrorMessage,
  signRequest,
  tokenToCredential
};
