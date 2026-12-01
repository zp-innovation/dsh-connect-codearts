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
import { request as httpRequest } from "node:http";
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
var CURRENT_USER_PATH = "/snap-manager/v1/current/user";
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
var REFRESH_SKEW_MS = 30 * 60 * 1e3;
var KEEP_ALIVE_INTERVAL_MS = 15 * 60 * 1e3;
var KEEPER_INTERVAL_MS = 20 * 60 * 1e3;
var REFRESH_TRANSIENT_COOLDOWN_MS = 60 * 1e3;
var REFRESH_USED_MAX_STREAK = 3;
var REFRESH_LOCK_STALE_MS = 90 * 1e3;
var DESKTOP_SYNC_TTL_MS = 10 * 1e3;
var USAGE_LEDGER_RETENTION_MS = 30 * 24 * 60 * 60 * 1e3;
var WELFARE_DAY_OFFSET_MS = 8 * 60 * 60 * 1e3;
var WELFARE_MIN_GAP_MS = 10 * 60 * 1e3;
var WELFARE_MAX_ATTEMPTS = 6;
var WELFARE_LEDGER_VERSION = 2;
var STS_HOST = "https://sts.cn-north-4.myhuaweicloud.com";
var PORTAL_HOST = "https://codearts.huaweicloud.com/portal";
var OAUTH_CLIENT_ID = "codearts";
var OAUTH_PLUGIN_NAME = "snap_AIIDE";
var OAUTH_PLUGIN_VERSION = "5.2.0";
var OAUTH_REDIRECT_PATH = "/oauth/callback";
var OAUTH_TOKEN_PATH = "/v1/oauth2/tokens";
var OAUTH_STATE_TTL_MS = 10 * 60 * 1e3;
var POOL_FAILOVER_GAP_MS = 250;
var POOL_AUTH_SUSPECT_COOLDOWN_MS = 10 * 1e3;
var POOL_CONCURRENCY_COOLDOWN_MS = 15 * 1e3;
var POOL_CONCURRENCY_MAX_MS = 120 * 1e3;
var POOL_RATE_LIMIT_BASE_MS = 30 * 1e3;
var POOL_RATE_LIMIT_MAX_MS = 300 * 1e3;
var POOL_OUT_OF_CREDIT_COOLDOWN_MS = 15 * 60 * 1e3;
var POOL_MODEL_BUSY_COOLDOWN_MS = 45 * 1e3;
var POOL_ERROR_BASE_MS = 3 * 1e3;
var POOL_ERROR_MAX_MS = 24 * 1e3;
function sortModelsByOrder(models, order) {
  const list = Array.isArray(models) ? [...models] : [];
  if (!Array.isArray(order) || order.length === 0) return list;
  const rank = /* @__PURE__ */ new Map();
  for (let i = 0; i < order.length; i += 1) {
    const key = String(order[i] ?? "").trim();
    if (key && !rank.has(key)) rank.set(key, i);
  }
  if (rank.size === 0) return list;
  return list.map((item, idx) => ({
    item,
    idx,
    rank: rank.has(item?.id) ? rank.get(item.id) : Number.MAX_SAFE_INTEGER
  })).sort((a, b) => a.rank !== b.rank ? a.rank - b.rank : a.idx - b.idx).map((entry) => entry.item);
}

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
  const out = [];
  const upsert = (key, value) => {
    const kStr = String(key);
    const vStr = String(value);
    const i = out.findIndex(([k]) => k.toLowerCase() === kStr.toLowerCase());
    if (i >= 0) out[i] = [kStr, vStr];
    else out.push([kStr, vStr]);
  };
  for (const [k, v] of headers) upsert(k, v);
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
  const canonicalHeaders = out.slice().sort((a, b) => {
    const ak = a[0].toLowerCase();
    const bk = b[0].toLowerCase();
    return ak < bk ? -1 : ak > bk ? 1 : 0;
  }).map(([k, v]) => k.toLowerCase() + ":" + String(v).trim().replace(/\s+/g, " ") + "\n").join("");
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
import { createDecipheriv, createHash as createHash4, randomUUID } from "node:crypto";
import { execFileSync as execFileSync2 } from "node:child_process";
import { existsSync, mkdirSync as mkdirSync2, readdirSync, readFileSync as readFileSync2, renameSync, statSync as statSync2, writeFileSync as writeFileSync2 } from "node:fs";
import { dirname as dirname2, join as join2 } from "node:path";
import { homedir } from "node:os";

// src/oauth.ts
import { createHash as createHash2, createPrivateKey, createPublicKey, generateKeyPairSync, randomBytes, sign as cryptoSign } from "node:crypto";
var P256_ORDER = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n;
var P256_HALF = P256_ORDER >> 1n;
function base64url(input) {
  return Buffer.from(input).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function tryParseJson(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed.startsWith("{")) return null;
  try {
    const parsed = JSON.parse(trimmed);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}
function toPublicJwkFields(raw) {
  if (!raw || typeof raw !== "object") return null;
  const kty = String(raw.kty ?? "");
  const crv = String(raw.crv ?? "");
  const x = String(raw.x ?? "");
  const y = String(raw.y ?? "");
  if (kty !== "EC" || !x || !y) return null;
  return { kty, crv: crv || "P-256", x, y };
}
function isUsablePrivateJwk(raw) {
  return Boolean(raw && typeof raw === "object" && raw.kty === "EC" && typeof raw.d === "string" && raw.d.length > 0);
}
function resolveDpopMaterial(input) {
  if (!input) return null;
  let rawPriv = null;
  let rawPub = null;
  if (typeof input === "string") {
    const asJson = tryParseJson(input);
    if (asJson) {
      if (asJson.privateKey || asJson.privateKeyJwk || asJson.dpopPrivateKey) {
        return resolveDpopMaterial(asJson);
      }
      rawPriv = asJson;
    } else {
      rawPriv = input;
    }
  } else if (typeof input === "object") {
    if (input.privateKey !== void 0 || input.privateKeyJwk !== void 0 || input.dpopPrivateKey !== void 0) {
      rawPriv = input.privateKey ?? input.privateKeyJwk ?? input.dpopPrivateKey;
      rawPub = input.publicKey ?? input.publicKeyJwk ?? null;
    } else if (isUsablePrivateJwk(input)) {
      rawPriv = input;
    }
  }
  if (!rawPriv) return null;
  if (typeof rawPriv === "string") {
    const parsed = tryParseJson(rawPriv);
    if (parsed) rawPriv = parsed;
  }
  if (typeof rawPub === "string") {
    const parsed = tryParseJson(rawPub);
    if (parsed) rawPub = parsed;
  }
  let privateKeyObj;
  if (typeof rawPriv === "string") {
    if (!rawPriv.includes("PRIVATE KEY")) return null;
    privateKeyObj = createPrivateKey(rawPriv);
  } else if (isUsablePrivateJwk(rawPriv)) {
    privateKeyObj = createPrivateKey({ key: rawPriv, format: "jwk" });
  } else {
    return null;
  }
  let publicJwk = toPublicJwkFields(rawPub);
  if (!publicJwk && isUsablePrivateJwk(rawPriv)) {
    publicJwk = toPublicJwkFields(rawPriv);
  }
  if (!publicJwk) {
    const exported = createPublicKey(privateKeyObj).export({ format: "jwk" });
    publicJwk = toPublicJwkFields(exported);
  }
  if (!publicJwk) return null;
  return { privateKey: privateKeyObj, publicJwk };
}
function hasDpopPrivateKey(credentialOrPair) {
  if (!credentialOrPair) return false;
  const candidate = credentialOrPair.oauthContext?.dpopKeyPair ?? credentialOrPair.dpopPrivateKey ?? credentialOrPair.dpop_key_pair ?? credentialOrPair;
  try {
    return resolveDpopMaterial(candidate) !== null;
  } catch {
    return false;
  }
}
function normalizeDpopKeyPair(input) {
  if (!input) return null;
  if (typeof input === "string") {
    const parsed = tryParseJson(input);
    return parsed ? normalizeDpopKeyPair(parsed) : input;
  }
  if (typeof input !== "object") return null;
  if (input.kty === "EC") {
    const copy = { ...input };
    return copy;
  }
  const privRaw = input.privateKey ?? input.privateKeyJwk ?? input.dpopPrivateKey;
  const pubRaw = input.publicKey ?? input.publicKeyJwk;
  const privParsed = typeof privRaw === "string" ? tryParseJson(privRaw) ?? privRaw : privRaw;
  const pubParsed = typeof pubRaw === "string" ? tryParseJson(pubRaw) ?? pubRaw : pubRaw;
  if (!privParsed && !pubParsed) return { ...input };
  const out = {};
  if (privParsed !== void 0) out.privateKey = privParsed;
  if (pubParsed !== void 0) out.publicKey = pubParsed;
  if (!out.publicKey && out.privateKey && typeof out.privateKey === "object") {
    const pub = toPublicJwkFields(out.privateKey);
    if (pub) out.publicKey = pub;
  }
  return out;
}
function normalizeLowS(sig) {
  if (sig.length !== 64) return sig;
  const sBuf = sig.subarray(32, 64);
  const s = BigInt("0x" + sBuf.toString("hex"));
  if (s <= P256_HALF) return sig;
  const lowS = (P256_ORDER - s).toString(16).padStart(64, "0");
  return Buffer.concat([sig.subarray(0, 32), Buffer.from(lowS, "hex")]);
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
  const material = resolveDpopMaterial(dpopKeyPair);
  if (!material) {
    throw new Error("CodeArts DPoP \u79C1\u94A5\u683C\u5F0F\u65E0\u6548\uFF08\u9700\u8981 PEM \u6216 EC P-256 JWK\uFF09");
  }
  const header = { alg: "ES256", typ: "dpop+jwt", jwk: material.publicJwk };
  const payload = {
    htm: method.toUpperCase(),
    htu: url,
    iat: Math.floor(Date.now() / 1e3),
    jti: randomBytes(16).toString("hex")
  };
  const signingInput = base64url(JSON.stringify(header)) + "." + base64url(JSON.stringify(payload));
  const rawSig = cryptoSign("sha256", Buffer.from(signingInput), {
    key: material.privateKey,
    dsaEncoding: "ieee-p1363"
  });
  return signingInput + "." + base64url(normalizeLowS(rawSig));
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
function classifyStsError(status, text) {
  let errorCode = "";
  try {
    const parsed = JSON.parse(text);
    errorCode = String(parsed?.error_code ?? parsed?.error ?? "");
  } catch {
  }
  const tokenUsed = errorCode === "STS5.1806" || /STS5\.1806/i.test(text) || /refresh[_ ]?token.*(?:already|used|consumed|rotated)/i.test(text);
  const permanent = !tokenUsed && status >= 400 && status < 500 && status !== 408 && status !== 429;
  const err = new Error("CodeArts \u4EE4\u724C\u63A5\u53E3\u8FD4\u56DE HTTP " + status + "\uFF1A" + text.slice(0, 300));
  err.status = status;
  err.errorCode = errorCode;
  err.tokenUsed = tokenUsed;
  err.permanent = permanent;
  return err;
}
async function postToken(params) {
  const url = STS_HOST + OAUTH_TOKEN_PATH;
  const fetchImpl = params.fetchImpl ?? fetch;
  let lastError;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetchImpl(url, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/x-www-form-urlencoded",
          DPoP: createDpopProof(params.dpopKeyPair, "POST", url),
          "plugin-name": OAUTH_PLUGIN_NAME,
          "plugin-version": OAUTH_PLUGIN_VERSION
        },
        body: new URLSearchParams(params.body).toString(),
        signal: params.signal ?? AbortSignal.timeout(15e3)
      });
      const text = await response.text();
      if (!response.ok) {
        const err = classifyStsError(response.status, text);
        lastError = err;
        if (err.permanent || err.tokenUsed) throw err;
        if (attempt < 2) {
          await new Promise((resolve2) => setTimeout(resolve2, 250 * (attempt + 1)));
          continue;
        }
        throw err;
      }
      try {
        return JSON.parse(text);
      } catch {
        throw new Error("CodeArts \u4EE4\u724C\u63A5\u53E3\u8FD4\u56DE\u975E JSON\uFF1A" + text.slice(0, 200));
      }
    } catch (error) {
      lastError = error;
      if (error?.permanent || error?.tokenUsed) throw error;
      if (attempt === 2) break;
      await new Promise((resolve2) => setTimeout(resolve2, 250 * (attempt + 1)));
    }
  }
  throw lastError || new Error("CodeArts \u4EE4\u724C\u63A5\u53E3\u8BF7\u6C42\u5931\u8D25");
}
async function exchangeAuthorizationCode(options) {
  const json3 = await postToken({
    dpopKeyPair: options.dpopKeyPair,
    fetchImpl: options.fetchImpl,
    signal: options.signal,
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
  const body = {
    client_id: options.clientId || OAUTH_CLIENT_ID,
    grant_type: "refresh_token",
    refresh_token: options.refreshToken
  };
  if (options.codeVerifier) {
    body.code_verifier = options.codeVerifier;
  }
  const json3 = await postToken({
    dpopKeyPair: options.dpopKeyPair,
    fetchImpl: options.fetchImpl,
    signal: options.signal,
    body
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

// src/refresh-lock.ts
import { createHash as createHash3 } from "node:crypto";
import { execFileSync } from "node:child_process";
import { closeSync, mkdirSync, openSync, readFileSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
function pidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  if (pid === process.pid) return true;
  if (process.platform === "win32") {
    try {
      const out = execFileSync("tasklist", ["/FI", "PID eq " + pid, "/NH", "/FO", "CSV"], {
        encoding: "utf8",
        windowsHide: true,
        timeout: 3e3
      });
      return out.includes('"' + pid + '"') || new RegExp("\\b" + pid + "\\b").test(out);
    } catch {
      return true;
    }
  }
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err?.code === "EPERM";
  }
}
function lockPathOf(baseDir, accountId) {
  const hash = createHash3("sha256").update(String(accountId || "default")).digest("hex").slice(0, 12);
  return join(baseDir, "refresh-" + hash + ".lock");
}
function readLockHolder(file) {
  try {
    const parsed = JSON.parse(readFileSync(file, "utf8"));
    if (parsed && typeof parsed === "object") {
      return { pid: Number(parsed.pid) || 0, at: Number(parsed.at) || 0 };
    }
  } catch {
  }
  try {
    const st = statSync(file);
    return { pid: 0, at: st.mtimeMs || 0 };
  } catch {
    return null;
  }
}
function sleep(ms) {
  return new Promise((resolve2) => setTimeout(resolve2, ms));
}
async function withRefreshLock(baseDir, accountId, fn, options = {}) {
  const file = lockPathOf(baseDir, accountId);
  const waitMs = options.waitMs ?? 15e3;
  const staleMs = options.staleMs ?? REFRESH_LOCK_STALE_MS;
  const deadline = Date.now() + waitMs;
  mkdirSync(dirname(file), { recursive: true });
  let acquired = false;
  let waited = false;
  while (Date.now() < deadline) {
    try {
      const fd = openSync(file, "wx", 384);
      try {
        writeFileSync(fd, JSON.stringify({ pid: process.pid, at: Date.now() }), "utf8");
      } finally {
        closeSync(fd);
      }
      acquired = true;
      break;
    } catch (err) {
      if (err?.code !== "EEXIST") throw err;
      const holder = readLockHolder(file);
      const isStale = !holder || holder.at > 0 && Date.now() - holder.at > staleMs || holder.pid > 0 && !pidAlive(holder.pid);
      if (isStale) {
        try {
          unlinkSync(file);
        } catch {
        }
        continue;
      }
      waited = true;
      await sleep(120 + Math.floor(Math.random() * 180));
    }
  }
  try {
    return await fn({ acquired, waited });
  } finally {
    if (acquired) {
      try {
        unlinkSync(file);
      } catch {
      }
    }
  }
}

// src/store.ts
function safeErrorMessage(error) {
  const raw = error instanceof Error ? error.message : String(error ?? "unknown error");
  return raw.replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, "[redacted-jwt]").replace(/(\b(?:token|access_token|refresh_token|accessToken|refreshToken|secretAccessKey|secretKey|authorization)\s*[:=]\s*)["']?[^\s"',}]+["']?/gi, "$1[redacted]");
}
function dshRootDir() {
  return process.env.DSH_STATE_DIR || process.env.XDG_STATE_HOME || join2(homedir(), ".dsh");
}
function stateDir() {
  return join2(dshRootDir(), "dsh-connect-codearts");
}
function credentialPath() {
  return join2(stateDir(), "credential.json");
}
function accountsPath() {
  return join2(stateDir(), "accounts.json");
}
function ledgerPath() {
  return join2(stateDir(), "ledger.json");
}
function atomicWrite(file, value, mode = 384) {
  mkdirSync2(dirname2(file), { recursive: true });
  const tmp = file + ".tmp-" + process.pid + "-" + randomUUID();
  writeFileSync2(tmp, JSON.stringify(value, null, 2), { encoding: "utf8", mode });
  renameSync(tmp, file);
}
function readJson(file, fallback) {
  try {
    return JSON.parse(readFileSync2(file, "utf8"));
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
function credentialCanRefresh(credential) {
  if (!credential?.refreshToken) return false;
  if (hasDpopPrivateKey(credential)) return true;
  return typeof globalThis.__codeartsHostCredentialRefresh === "function";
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
    hasDpop: hasDpopPrivateKey(credential),
    hasPkce: Boolean(credential.oauthContext?.pkcePair?.codeVerifier),
    hasWebCookies: Array.isArray(credential.webCookies) && credential.webCookies.length > 0,
    cookieCount: Array.isArray(credential.webCookies) ? credential.webCookies.length : 0,
    canRefresh: credentialCanRefresh(credential),
    needsRelogin: Boolean(credential.needsRelogin),
    needsReloginReason: credential.needsReloginReason ?? null,
    lastRefreshAt: credential.lastRefreshAt ?? null,
    lastRefreshError: credential.lastRefreshError ?? null,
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
  const id = "codearts-web-" + createHash4("sha256").update(seed).digest("hex").slice(0, 12);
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
  const clientId = String(source.clientId ?? source.client_id ?? source.oauthContext?.clientId ?? "").trim();
  const rawOauth = source.oauthContext ?? source.oauth_context ?? null;
  let oauthContext = rawOauth && typeof rawOauth === "object" ? { ...rawOauth } : null;
  const topLevelDpop = source.dpopPrivateKey ?? source.dpop_key_pair ?? source.dpopKeyPair;
  if (!oauthContext && topLevelDpop) {
    oauthContext = { dpopKeyPair: normalizeDpopKeyPair(topLevelDpop) };
  } else if (oauthContext) {
    const dpopSrc = oauthContext.dpopKeyPair ?? oauthContext.dpopPrivateKey ?? topLevelDpop;
    if (dpopSrc) {
      oauthContext.dpopKeyPair = normalizeDpopKeyPair(dpopSrc);
    }
    if (clientId && !oauthContext.clientId) {
      oauthContext.clientId = clientId;
    }
  }
  if (oauthContext && clientId && !oauthContext.clientId) {
    oauthContext.clientId = clientId;
  }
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
    clientId: clientId || (oauthContext?.clientId ? String(oauthContext.clientId) : ""),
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
  const out = execFileSync2("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", ps], {
    encoding: "utf8",
    windowsHide: true,
    timeout: 8e3
  }).trim();
  return out ? Buffer.from(out, "base64") : null;
}
function getElectronMasterKey(userDataDir) {
  const localStatePath = join2(userDataDir, "Local State");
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
  const b64 = readFileSync2(encPath, "utf8").trim();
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
    const appData = process.env.APPDATA || join2(homedir(), "AppData", "Roaming");
    dirs.push(join2(appData, "codearts"));
  } else if (process.platform === "darwin") {
    dirs.push(join2(homedir(), "Library", "Application Support", "codearts"));
  } else {
    dirs.push(join2(process.env.XDG_CONFIG_HOME || join2(homedir(), ".config"), "codearts"));
  }
  return dirs.filter((d, i) => dirs.indexOf(d) === i);
}
function desktopEncCandidatePaths() {
  const knownKeys = ["authSession:cn-north-4", "authSession:default"];
  const preferredHashes = knownKeys.map((k) => createHash4("sha256").update(k).digest("hex") + ".enc");
  const results = [];
  for (const userDataDir of codeArtsDesktopUserDataDirs()) {
    const secretDir = join2(userDataDir, "secretStorage");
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
      const full = join2(secretDir, file);
      try {
        if (statSync2(full).size > 65536) continue;
      } catch {
        continue;
      }
      results.push({ file: full, userDataDir });
    }
  }
  return results;
}
function desktopJsonCandidatePaths() {
  const list = [join2(dshRootDir(), ".codearts-auth.json")];
  const homeAuth = join2(homedir(), ".dsh", ".codearts-auth.json");
  if (!list.includes(homeAuth)) list.push(homeAuth);
  return list;
}
function isLegacyDpopBugReason(reason) {
  return /OPENSSL_internal|NO_START_LINE|PKCE|DPoP|PEM routines/i.test(String(reason || ""));
}
var CodeArtsCredentialStore = class {
  constructor(options = {}) {
    this.accounts = [];
    this.activeId = "";
    this.current = null;
    this.inflightRefresh = /* @__PURE__ */ new Map();
    this.cooldownUntil = /* @__PURE__ */ new Map();
    this.usedStreak = /* @__PURE__ */ new Map();
    this.lastDesktopSyncAttempt = 0;
    this.refreshFn = options.refreshFn ?? refreshWithDpop;
    this.onAfterRefresh = options.onAfterRefresh;
    this.onRefreshWarning = options.onRefreshWarning;
    this.reloadFromDisk({ healLegacyStale: true });
  }
  reloadFromDisk(options = {}) {
    const legacy = readJson(credentialPath(), null);
    const vault = readJson(accountsPath(), null);
    if (vault && Array.isArray(vault.accounts)) {
      this.accounts = vault.accounts.filter((item) => item && (item.accessKeyId || item.loginType === "web-cookie"));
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
    let healed = false;
    for (const acc of this.accounts) {
      if (acc.oauthContext?.dpopKeyPair) {
        acc.oauthContext.dpopKeyPair = normalizeDpopKeyPair(acc.oauthContext.dpopKeyPair);
      }
      if (options.healLegacyStale && acc.needsRelogin && isLegacyDpopBugReason(acc.needsReloginReason) && this.canRefresh(acc)) {
        acc.needsRelogin = false;
        acc.needsReloginReason = null;
        acc.lastRefreshError = null;
        healed = true;
      }
    }
    this.current = this.accounts.find((a) => (a.id || identityOf(a)) === this.activeId) || this.accounts[0] || legacy || null;
    if (this.current && !this.activeId) this.activeId = this.current.id || identityOf(this.current);
    if (healed) this.persistAll();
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
  findAccount(accountId) {
    if (!accountId) return this.get();
    return this.accounts.find((a) => (a.id || identityOf(a)) === accountId) || null;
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
        canRefresh: this.canRefresh(acc),
        hasDpop: hasDpopPrivateKey(acc),
        hasPkce: Boolean(acc.oauthContext?.pkcePair?.codeVerifier),
        loginType: acc.loginType || void 0,
        hasWebCookies: Array.isArray(acc.webCookies) && acc.webCookies.length > 0,
        cookieCount: Array.isArray(acc.webCookies) ? acc.webCookies.length : 0,
        needsRelogin: Boolean(acc.needsRelogin),
        needsReloginReason: acc.needsReloginReason ?? null,
        lastRefreshAt: acc.lastRefreshAt ?? null,
        lastRefreshError: acc.lastRefreshError ?? null,
        refreshCooldownUntil: this.cooldownUntil.get(id) ?? null,
        usedStreak: this.usedStreak.get(id) ?? 0,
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
      const prev = this.accounts[idx];
      credential.createdAt = prev.createdAt || credential.createdAt;
      if (credential.refreshToken && !hasDpopPrivateKey(credential) && hasDpopPrivateKey(prev)) {
        credential.oauthContext = prev.oauthContext;
        if (!credential.clientId && prev.clientId) credential.clientId = prev.clientId;
      }
      this.accounts[idx] = credential;
    } else {
      this.accounts.push(credential);
    }
    this.usedStreak.delete(id);
    this.cooldownUntil.delete(id);
    this.activeId = id;
    this.current = credential;
    this.persistAll();
    return redactCredential(credential);
  }
  updateAccountIdentity(accountId, info = {}) {
    const acc = this.findAccount(accountId);
    if (!acc) return null;
    const prevId = acc.id || identityOf(acc);
    if (info.domainId && !acc.domainId) acc.domainId = String(info.domainId).trim();
    if (info.userId && !acc.userId) acc.userId = String(info.userId).trim();
    if (info.userName && (!acc.userName || acc.userName.startsWith("AK "))) acc.userName = String(info.userName).trim();
    const nextId = identityOf(acc);
    if (nextId !== prevId) {
      const dupIdx = this.accounts.findIndex((a) => (a.id || identityOf(a)) === nextId && a !== acc);
      if (dupIdx >= 0) {
        const dup = this.accounts[dupIdx];
        if (!acc.oauthContext && dup.oauthContext) acc.oauthContext = dup.oauthContext;
        acc.createdAt = dup.createdAt || acc.createdAt;
        this.accounts.splice(dupIdx, 1);
      }
      acc.id = nextId;
      if (this.activeId === prevId) this.activeId = nextId;
    }
    acc.updatedAt = Date.now();
    this.current = this.accounts.find((a) => (a.id || identityOf(a)) === this.activeId) || this.current;
    this.persistAll();
    return redactCredential(acc);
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
    this.usedStreak.delete(targetId);
    this.cooldownUntil.delete(targetId);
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
    const usable = this.accounts.filter((a) => a && a.accessKeyId && a.secretAccessKey && a.loginType !== "web-cookie");
    if (!usable.length) return this.current?.accessKeyId ? [this.current] : [];
    const active = (this.current && this.current.accessKeyId ? this.current : null) || usable[0];
    if (!poolFailoverEnabled) return active ? [active] : [];
    const activeId = active.id || identityOf(active);
    return [active, ...usable.filter((a) => (a.id || identityOf(a)) !== activeId)];
  }
  readDesktopRawCandidates() {
    const out = [];
    for (const item of desktopEncCandidatePaths()) {
      try {
        const raw = decryptCodeArtsSecretFile(item.file, item.userDataDir);
        if (raw && typeof raw === "object") {
          out.push({ raw, key: item.file, source: "CodeArts \u684C\u9762\u7AEF (secretStorage)" });
        }
      } catch {
      }
    }
    for (const file of desktopJsonCandidatePaths()) {
      if (!existsSync(file)) continue;
      const raw = readJson(file, null);
      if (raw && typeof raw === "object") {
        out.push({ raw, key: file, source: "~/.dsh/.codearts-auth.json" });
      }
    }
    return out;
  }
  discoverDesktopCandidates() {
    const out = [];
    for (const item of this.readDesktopRawCandidates()) {
      try {
        const norm = normalizeCredential(item.raw, { source: "desktop" });
        const id = norm.id || identityOf(norm);
        const alreadyAdded = this.accounts.some((a) => (a.id || identityOf(a)) === id && a.accessKeyId === norm.accessKeyId);
        out.push({
          key: item.key,
          source: item.source,
          label: displayNameOf(norm),
          accessKeyTail: tokenTail(norm.accessKeyId),
          expiresAt: norm.expiresAt || void 0,
          expired: Boolean(norm.expiresAt && norm.expiresAt <= Date.now()),
          canRefresh: this.canRefresh(norm),
          hasDpop: hasDpopPrivateKey(norm),
          alreadyAdded
        });
      } catch {
      }
    }
    out.sort((a, b) => Number(a.expired) - Number(b.expired));
    return out;
  }
  /** 若本机桌面端或 .codearts-auth.json 出现了比当前更新的有效凭据，则热同步接管。 */
  trySyncDesktopForAccount(accountId, minExpiresAt = 0) {
    const now = Date.now();
    if (now - this.lastDesktopSyncAttempt < DESKTOP_SYNC_TTL_MS) return null;
    this.lastDesktopSyncAttempt = now;
    const currentAcc = this.findAccount(accountId);
    const floor = Math.max(now + 6e4, minExpiresAt || currentAcc?.expiresAt || 0);
    for (const item of this.readDesktopRawCandidates()) {
      try {
        const norm = normalizeCredential(item.raw, { source: currentAcc?.source || "desktop" });
        const normId = norm.id || identityOf(norm);
        const sameId = normId === accountId;
        const sameUser = Boolean(currentAcc?.userId && norm.userId && currentAcc.userId === norm.userId);
        if (!sameId && !sameUser) continue;
        if (!(norm.expiresAt > floor)) continue;
        const idx = this.accounts.findIndex((a) => (a.id || identityOf(a)) === accountId);
        if (idx >= 0) {
          norm.createdAt = this.accounts[idx].createdAt || norm.createdAt;
          norm.id = accountId;
          norm.lastRefreshAt = now;
          norm.lastRefreshError = null;
          this.accounts[idx] = norm;
          if (this.activeId === accountId) this.current = norm;
          this.usedStreak.delete(accountId);
          this.cooldownUntil.delete(accountId);
          this.persistAll();
          return norm;
        }
      } catch {
      }
    }
    return null;
  }
  importDesktopAuth(candidateKey) {
    if (candidateKey) {
      if (!existsSync(candidateKey)) {
        throw new Error("\u9009\u4E2D\u7684\u672C\u673A\u51ED\u636E\u6587\u4EF6\u4E0D\u5B58\u5728\uFF1A" + candidateKey);
      }
      if (candidateKey.endsWith(".enc")) {
        const userDataDir = dirname2(dirname2(candidateKey));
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
    return credentialCanRefresh(credential);
  }
  needsRefresh(leadMs = REFRESH_SKEW_MS, at = Date.now(), credential = this.get()) {
    if (!credential?.securityToken) return false;
    if (!credential.expiresAt) return false;
    if (!Number.isFinite(credential.expiresAt)) return true;
    return credential.expiresAt <= at + leadMs;
  }
  async ensure(accountId) {
    const targetId = accountId || this.getActiveId();
    let credential = targetId ? this.findAccount(targetId) : this.get();
    if (!credential?.accessKeyId || !credential?.secretAccessKey) {
      throw new Error("CodeArts \u8D26\u53F7\u7F3A\u5C11\u53EF\u7528\u7684\u4E34\u65F6\u51ED\u636E\uFF0C\u8BF7\u91CD\u65B0\u767B\u5F55");
    }
    const id = credential.id || identityOf(credential);
    if (credential.needsRelogin) {
      const synced = this.trySyncDesktopForAccount(id, credential.expiresAt || 0);
      if (synced) return synced;
      throw new Error(credential.needsReloginReason || "CodeArts \u51ED\u636E\u9700\u8981\u91CD\u65B0\u767B\u5F55");
    }
    const now = Date.now();
    if (this.needsRefresh(REFRESH_SKEW_MS, now, credential)) {
      const cooldown = this.cooldownUntil.get(id) ?? 0;
      const stillUsable = Boolean(credential.expiresAt && credential.expiresAt > now + 3e4);
      if (cooldown > now && stillUsable) {
        return credential;
      }
      if (!this.canRefresh(credential)) {
        const synced = this.trySyncDesktopForAccount(id, credential.expiresAt || 0);
        if (synced) return synced;
        if (stillUsable) return credential;
        await this.refresh(id);
        return this.findAccount(id) || this.get();
      }
      try {
        await this.refresh(id);
        credential = this.findAccount(id) || this.get();
      } catch (err) {
        const refreshedCred = this.findAccount(id);
        if (refreshedCred && !refreshedCred.needsRelogin && refreshedCred.expiresAt > Date.now() + 3e4) {
          this.onRefreshWarning?.(id, err);
          return refreshedCred;
        }
        const synced = this.trySyncDesktopForAccount(id, credential.expiresAt || 0);
        if (synced) return synced;
        throw err;
      }
    }
    return credential;
  }
  async forceRefresh(accountId, seenToken) {
    return this.refresh(accountId, { force: true, seenToken });
  }
  async refresh(accountId, options = {}) {
    const targetId = accountId || this.getActiveId();
    if (!targetId) throw new Error("CodeArts \u8D26\u53F7\u7F3A\u5C11\u53EF\u7528\u7684\u4E34\u65F6\u51ED\u636E\uFF0C\u8BF7\u91CD\u65B0\u767B\u5F55");
    const existingInflight = this.inflightRefresh.get(targetId);
    if (existingInflight) return existingInflight;
    const task = withRefreshLock(stateDir(), targetId, async () => {
      this.reloadFromDisk();
      let credential = this.findAccount(targetId);
      if (!credential) throw new Error("CodeArts \u8D26\u53F7\u7F3A\u5C11\u53EF\u7528\u7684\u4E34\u65F6\u51ED\u636E\uFF0C\u8BF7\u91CD\u65B0\u767B\u5F55");
      if (options.seenToken && credential.securityToken && credential.securityToken !== options.seenToken && credential.expiresAt > Date.now() + 5 * 60 * 1e3 && !credential.needsRelogin) {
        return redactCredential(credential);
      }
      if (!options.force && !this.needsRefresh(REFRESH_SKEW_MS, Date.now(), credential) && !credential.needsRelogin) {
        return redactCredential(credential);
      }
      const relogin = (reason) => {
        credential.needsRelogin = true;
        credential.needsReloginReason = reason || "CodeArts \u51ED\u636E\u7F3A\u5C11 refresh_token \u6216 DPoP \u79C1\u94A5\uFF0C\u65E0\u6CD5\u7EED\u671F\uFF0C\u8BF7\u91CD\u65B0\u767B\u5F55";
        credential.lastRefreshError = credential.needsReloginReason;
        this.persistAll();
        throw new Error(credential.needsReloginReason);
      };
      if (!this.canRefresh(credential)) {
        const synced = this.trySyncDesktopForAccount(targetId, credential.expiresAt || 0);
        if (synced) return redactCredential(synced);
        relogin();
      }
      const hostRefresh = globalThis.__codeartsHostCredentialRefresh;
      const directReady = Boolean(credential.refreshToken && hasDpopPrivateKey(credential));
      const dpopPair = credential.oauthContext?.dpopKeyPair ?? credential.dpopPrivateKey;
      let next;
      if (!options.skipHost && typeof hostRefresh === "function") {
        try {
          next = await hostRefresh({ accountId: targetId });
        } catch {
          if (!directReady) relogin();
        }
      }
      if (next === void 0 && directReady) {
        try {
          next = await this.refreshFn({
            clientId: credential.clientId || credential.oauthContext?.clientId,
            refreshToken: credential.refreshToken,
            codeVerifier: credential.oauthContext?.pkcePair?.codeVerifier || void 0,
            dpopKeyPair: dpopPair,
            userId: credential.userId,
            userName: credential.userName,
            domainId: credential.domainId
          });
        } catch (err) {
          if (err?.tokenUsed) {
            this.reloadFromDisk();
            const reloaded = this.findAccount(targetId);
            if (reloaded && reloaded.refreshToken !== credential.refreshToken && reloaded.expiresAt > Date.now() + 6e4) {
              this.usedStreak.delete(targetId);
              this.cooldownUntil.delete(targetId);
              return redactCredential(reloaded);
            }
            const synced = this.trySyncDesktopForAccount(targetId, credential.expiresAt || 0);
            if (synced) return redactCredential(synced);
            const streak = (this.usedStreak.get(targetId) ?? 0) + 1;
            this.usedStreak.set(targetId, streak);
            this.cooldownUntil.set(targetId, Date.now() + REFRESH_TRANSIENT_COOLDOWN_MS);
            if (streak >= REFRESH_USED_MAX_STREAK) {
              relogin("refresh_token \u5DF2\u88AB\u591A\u6B21\u6D88\u8D39\uFF08STS5.1806\uFF0C\u53EF\u80FD\u4E0E\u684C\u9762\u7AEF\u6216\u5176\u5B83\u5B9E\u4F8B\u5E76\u53D1\u51B2\u7A81\uFF09\uFF0C\u8BF7\u91CD\u65B0\u767B\u5F55\u6216\u91CD\u65B0\u540C\u6B65\u684C\u9762\u7AEF");
            }
            credential.lastRefreshError = "refresh_token \u5DF2\u88AB\u6D88\u8D39\uFF08\u7B2C " + streak + "/" + REFRESH_USED_MAX_STREAK + " \u6B21 STS5.1806\uFF09\uFF0C\u5DF2\u8FDB\u5165 60 \u79D2\u51B7\u5374";
            this.persistAll();
            throw new Error(credential.lastRefreshError);
          }
          if (err?.permanent) {
            const synced = this.trySyncDesktopForAccount(targetId, credential.expiresAt || 0);
            if (synced) return redactCredential(synced);
            relogin(safeErrorMessage(err));
          }
          this.cooldownUntil.set(targetId, Date.now() + REFRESH_TRANSIENT_COOLDOWN_MS);
          credential.lastRefreshError = safeErrorMessage(err);
          this.persistAll();
          throw err;
        }
      }
      if (next === void 0) relogin();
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
      const now = Date.now();
      credential.updatedAt = now;
      credential.lastRefreshAt = now;
      credential.lastRefreshError = null;
      credential.needsRelogin = false;
      credential.needsReloginReason = null;
      this.usedStreak.delete(targetId);
      this.cooldownUntil.delete(targetId);
      const id = credential.id || identityOf(credential);
      const idx = this.accounts.findIndex((a) => (a.id || identityOf(a)) === id);
      if (idx >= 0) this.accounts[idx] = credential;
      if (this.activeId === id || !this.current) this.current = credential;
      this.persistAll();
      if (typeof this.onAfterRefresh === "function") {
        try {
          await this.onAfterRefresh(credential);
        } catch {
        }
      }
      return redactCredential(credential);
    }).finally(() => {
      this.inflightRefresh.delete(targetId);
    });
    this.inflightRefresh.set(targetId, task);
    return task;
  }
  /**
   * 后台巡检全部账号：
   * - 若守护进程正在外部续期（skipStsRefresh=true），只重读磁盘并同步桌面端；
   * - 否则刷新所有可续期且即将过期/刚过期账号，并尝试复验未彻底失效的账号。
   */
  async reviveAndMaintainAll(options = {}) {
    this.reloadFromDisk({ healLegacyStale: true });
    const results = [];
    for (const acc of [...this.accounts]) {
      const id = acc.id || identityOf(acc);
      if (!acc.accessKeyId || acc.loginType === "web-cookie") continue;
      if (options.skipStsRefresh) {
        if (acc.needsRelogin || this.needsRefresh(REFRESH_SKEW_MS, Date.now(), acc)) {
          const synced = this.trySyncDesktopForAccount(id, acc.expiresAt || 0);
          if (synced) results.push({ id, ok: true, action: "desktop-sync" });
        }
        continue;
      }
      if (!this.canRefresh(acc)) {
        if (acc.needsRelogin || this.needsRefresh(REFRESH_SKEW_MS, Date.now(), acc)) {
          const synced = this.trySyncDesktopForAccount(id, acc.expiresAt || 0);
          if (synced) results.push({ id, ok: true, action: "desktop-sync" });
        }
        continue;
      }
      const hardDead = acc.needsRelogin && /invalid_grant|STS5\.1804|多次消费/i.test(String(acc.needsReloginReason || ""));
      if (hardDead) {
        const synced = this.trySyncDesktopForAccount(id, acc.expiresAt || 0);
        if (synced) results.push({ id, ok: true, action: "desktop-sync" });
        continue;
      }
      const cooldown = this.cooldownUntil.get(id) ?? 0;
      if (cooldown > Date.now()) continue;
      if (acc.needsRelogin || this.needsRefresh(REFRESH_SKEW_MS, Date.now(), acc)) {
        try {
          await this.refresh(id, { force: Boolean(acc.needsRelogin) });
          results.push({ id, ok: true, action: "refreshed" });
        } catch (err) {
          results.push({ id, ok: false, error: safeErrorMessage(err) });
        }
      }
    }
    return results;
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
function sleepWithSignal(ms, signal) {
  if (!ms || ms <= 0) return Promise.resolve();
  if (signal?.aborted) return Promise.resolve();
  return new Promise((resolve2) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener?.("abort", onAbort);
      resolve2();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      resolve2();
    };
    signal?.addEventListener?.("abort", onAbort, { once: true });
  });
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
    const transport = url.protocol === "http:" ? httpRequest : httpsRequest;
    const req = transport(
      {
        method: "POST",
        protocol: url.protocol,
        hostname: url.hostname,
        port: url.port || (url.protocol === "http:" ? 80 : 443),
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
    this.usageLedger = options.usageLedger;
    this.pool = options.pool;
  }
  recordLedger(entry) {
    try {
      this.usageLedger?.record?.(entry);
    } catch {
    }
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
    return sortModelsByOrder(filtered, prefs.modelOrder).map((model) => this.decorateModel(model));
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
    const prefs = this.prefs();
    const explicitCredential = options.credential;
    const candidates = explicitCredential ? [explicitCredential] : this.pool ? this.pool.selectCandidates({ modelId: options.model, advanceCursor: options.purpose !== "probe" }) : this.client.store.orderedAccounts(prefs.poolFailoverEnabled === true);
    const seenAccountIds = /* @__PURE__ */ new Set();
    let lastError;
    let attemptIndex = 0;
    for (const candidate of candidates) {
      if (options.signal?.aborted) break;
      const candidateId = candidate?.id || sessionIdentityOf(candidate);
      if (!candidateId || seenAccountIds.has(candidateId)) continue;
      seenAccountIds.add(candidateId);
      if (attemptIndex > 0) {
        this.pool?.recordFailover();
        await sleepWithSignal(POOL_FAILOVER_GAP_MS, options.signal);
        if (options.signal?.aborted) break;
      }
      attemptIndex += 1;
      this.pool?.recordAttempt(candidateId);
      let emittedVisible = false;
      try {
        for await (const chunk of this.streamOnce(options, candidate, {
          onVisible: () => {
            emittedVisible = true;
          }
        })) {
          yield chunk;
        }
        this.pool?.recordSuccess(candidateId, options.model);
        return;
      } catch (error) {
        lastError = error;
        if (options.signal?.aborted || emittedVisible) {
          throw error;
        }
        const outcome = this.pool?.recordFailure(candidateId, options.model, error, error?.statusCode);
        const message = safeErrorMessage(error);
        const credentialFailure = outcome?.kind === "rejected" || outcome?.kind === "auth-suspect" || /needsRelogin|refresh|STS\d|APIG\.030|invalid_grant|DPoP|签名/i.test(message);
        const mayContinue = (prefs.poolFailoverEnabled === true || credentialFailure) && seenAccountIds.size < candidates.length;
        if (!mayContinue) break;
      }
    }
    throw lastError ?? new Error("CodeArts \u65E0\u53EF\u7528\u8D26\u53F7");
  }
  async *streamOnce(options, candidate, hooks = {}) {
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
    let credential = options.credential ? candidate : await this.client.store.ensure(candidate?.id);
    const accountId = credential?.id || candidate?.id || sessionIdentityOf(credential);
    for (let authAttempt = 0; authAttempt < 2; authAttempt += 1) {
      const startedAtMs = Date.now();
      const ledgerPurpose = typeof options.purpose === "string" && options.purpose ? options.purpose : void 0;
      let ttftMs;
      let usageInfo;
      let firstChunkSeen = false;
      let sawContent = false;
      let sawDone = false;
      let emittedThisAttempt = false;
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
      const onExternalAbort = () => controller.abort();
      options.signal?.addEventListener?.("abort", onExternalAbort, { once: true });
      const timer = setTimeout(() => controller.abort(), STREAM_IDLE_TIMEOUT_MS);
      let response;
      let shouldRetryAuth = false;
      try {
        response = await openUpstreamStream(endpoint, Object.fromEntries(outgoingHeaders), body, controller.signal);
        const status = Number(response.statusCode ?? 0);
        if (status < 200 || status >= 300) {
          const text = safeErrorMessage(new Error(await readStreamText(response))).slice(0, 8192);
          if (authAttempt === 0 && (status === 401 || status === 403) && !options.credential && typeof this.client.store?.refresh === "function" && this.client.store?.canRefresh?.(credential)) {
            shouldRetryAuth = true;
          } else {
            const err = new Error("CodeArts \u5BF9\u8BDD\u63A5\u53E3\u8FD4\u56DE HTTP " + status + "\uFF1A" + text);
            err.statusCode = status;
            throw err;
          }
        }
        if (!shouldRetryAuth) {
          if (/text\/html/i.test(String(response.headers["content-type"] ?? ""))) {
            throw new Error("CodeArts \u4E0A\u6E38\u8FD4\u56DE\u4E86 HTML \u9875\u9762");
          }
          const decoder = new TextDecoder();
          let buffer = "";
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
              if (!firstChunkSeen) {
                firstChunkSeen = true;
                ttftMs = Math.max(1, Date.now() - startedAtMs);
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
                if (!emittedThisAttempt) {
                  emittedThisAttempt = true;
                  hooks.onVisible?.();
                }
                yield { type: "text", text: delta.content };
              }
              if (typeof delta.reasoning_content === "string" && delta.reasoning_content) {
                sawContent = true;
                if (!emittedThisAttempt) {
                  emittedThisAttempt = true;
                  hooks.onVisible?.();
                }
                yield { type: "reasoning", text: delta.reasoning_content };
              }
              if (Array.isArray(delta.tool_calls)) {
                for (const call of delta.tool_calls.slice(0, MAX_TOOL_CALLS)) {
                  const args = typeof call.function?.arguments === "string" ? call.function.arguments : "";
                  if (call.function?.name || args) {
                    sawContent = true;
                    if (!emittedThisAttempt) {
                      emittedThisAttempt = true;
                      hooks.onVisible?.();
                    }
                    yield { type: "tool-call", id: call.id || randomUUID2(), name: call.function?.name ?? "", arguments: args };
                  }
                }
              }
              if (event?.usage) {
                usageInfo = event.usage;
                yield { type: "usage", usage: event.usage };
              }
            }
          }
          if (!sawContent) throw new Error("CodeArts \u4E0A\u6E38\u6D41\u7ED3\u675F\u4F46\u672A\u8FD4\u56DE\u4EFB\u4F55\u5185\u5BB9\uFF08\u7A7A\u56DE\u7B54\u6309\u5931\u8D25\u5904\u7406\uFF0C\u4EE5\u4FBF\u6362\u8D26\u53F7\u91CD\u8BD5\uFF09");
          if (!sawDone) throw new Error("CodeArts \u4E0A\u6E38\u6D41\u5728 [DONE] \u524D\u4E2D\u65AD");
          return;
        }
      } catch (error) {
        const wrapped = new Error(safeErrorMessage(error));
        if (error?.statusCode !== void 0) wrapped.statusCode = error.statusCode;
        throw wrapped;
      } finally {
        clearTimeout(timer);
        options.signal?.removeEventListener?.("abort", onExternalAbort);
        try {
          await this.client.closeSession({ sessionId, identity: sessionIdentity });
        } catch {
        }
        if (!shouldRetryAuth) {
          const usage = usageInfo ?? {};
          this.recordLedger({
            atMs: startedAtMs,
            accountId,
            model: resolved.id,
            ...ledgerPurpose ? { purpose: ledgerPurpose } : {},
            ok: sawDone && (sawContent || usageInfo != null),
            promptTokens: finiteNumber(usage.prompt_tokens, 0),
            completionTokens: finiteNumber(usage.completion_tokens, 0),
            cachedTokens: finiteNumber(usage.prompt_tokens_details?.cached_tokens, 0),
            reasoningTokens: finiteNumber(usage.completion_tokens_details?.reasoning_tokens, 0),
            ttftMs
          });
        }
      }
      await this.client.store.refresh(accountId, { force: true, seenToken: credential.securityToken });
      credential = await this.client.store.ensure(accountId);
    }
  }
  async probeModel(modelId, speedtest = false) {
    const startedAt = Date.now();
    let firstTokenAt;
    let outputChars = 0;
    let completionTokens = 0;
    try {
      for await (const chunk of this.stream({
        purpose: "probe",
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

// src/keeper.ts
import { spawn } from "node:child_process";
import { existsSync as existsSync2, mkdirSync as mkdirSync3, unlinkSync as unlinkSync2 } from "node:fs";
import { dirname as dirname3, join as join3 } from "node:path";
import { fileURLToPath } from "node:url";
function keeperStatePath() {
  return join3(stateDir(), "keeper.json");
}
function keeperLogPath() {
  return join3(stateDir(), "keeper.log");
}
function keeperScriptPath() {
  const here = dirname3(fileURLToPath(import.meta.url));
  return join3(here, "keeper-main.js");
}
function readKeeperStatus(enabled) {
  const state = readJson(keeperStatePath(), null);
  const pid = Number(state?.pid) || 0;
  const alive = pid > 0 && pidAlive(pid);
  return {
    enabled: Boolean(enabled),
    alive,
    ...alive ? { pid } : {},
    ...typeof state?.lastBeatAt === "number" ? { lastBeatAt: state.lastBeatAt } : {},
    logPath: keeperLogPath(),
    ...state?.lastError ? { error: String(state.lastError) } : {}
  };
}
function spawnKeeper() {
  const script = keeperScriptPath();
  if (!existsSync2(script)) {
    return { ok: false, reason: "\u672A\u627E\u5230 lib/keeper-main.js\uFF0C\u8BF7\u91CD\u65B0\u6784\u5EFA\u63D2\u4EF6" };
  }
  const existing = readKeeperStatus(true);
  if (existing.alive) {
    return { ok: true, pid: existing.pid };
  }
  try {
    mkdirSync3(dirname3(keeperStatePath()), { recursive: true });
    const env = {
      ...process.env,
      ELECTRON_RUN_AS_NODE: "1",
      DSH_CODEARTS_KEEPER_CHILD: "1"
    };
    const child = spawn(process.execPath, [script], {
      detached: true,
      stdio: "ignore",
      windowsHide: true,
      env
    });
    child.unref();
    if (child.pid) {
      atomicWrite(keeperStatePath(), { pid: child.pid, startedAt: Date.now(), lastBeatAt: Date.now() });
      return { ok: true, pid: child.pid };
    }
    return { ok: false, reason: "\u672A\u80FD\u83B7\u53D6\u5B88\u62A4\u8FDB\u7A0B PID" };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) };
  }
}
function stopKeeper() {
  const state = readJson(keeperStatePath(), null);
  const pid = Number(state?.pid) || 0;
  if (pid > 0 && pidAlive(pid)) {
    try {
      process.kill(pid, "SIGTERM");
    } catch {
    }
  }
  try {
    unlinkSync2(keeperStatePath());
  } catch {
  }
  return { stopped: true, pid: pid || void 0 };
}

// src/pool.ts
function dayKeyChina(ms) {
  return new Date(ms + WELFARE_DAY_OFFSET_MS).toISOString().slice(0, 10);
}
function accountIdOf(acc) {
  return acc?.id || identityOf(acc);
}
function isSignable(acc) {
  return Boolean(acc && acc.accessKeyId && acc.secretAccessKey && acc.loginType !== "web-cookie");
}
function isHardDead(acc) {
  return Boolean(
    acc?.needsRelogin && /invalid_grant|STS5\.1804|多次消费/i.test(String(acc?.needsReloginReason || ""))
  );
}
function classifyPoolFailure(error, statusCode) {
  const status = Number(statusCode ?? error?.statusCode ?? error?.status ?? 0);
  const message = safeErrorMessage(error);
  const lower = message.toLowerCase();
  if (/invalid_grant|sts5\.1804|needsrelogin|多次消费/i.test(message)) {
    return { kind: "hard-rejected", status, message };
  }
  if (/codearts_concurrency_limited|会话槽开启失败|并发.*上限|concurrency/i.test(message)) {
    return { kind: "concurrency-limited", status, message };
  }
  if (status === 402 || /out.?of.?credit|insufficient|quota.?exceeded|余额不足|积分不足|配额.*耗尽|额度用尽/i.test(lower)) {
    return { kind: "out-of-credit", status, message };
  }
  if (status === 429 || /too many requests|rate.?limit|throttl|请求过于频繁|限流/i.test(lower)) {
    return { kind: "rate-limited", status, message };
  }
  if (status === 401 || status === 403 || /apig\.030|apig\.0602|decrypt token fail|dpop|签名.*失败|unauthorized/i.test(lower)) {
    return { kind: "auth-error", status, message };
  }
  if (status === 503 || /model.?busy|overloaded|service unavailable|繁忙|过载/i.test(lower)) {
    return { kind: "model-busy", status, message };
  }
  return { kind: "transient-error", status, message };
}
var CodeArtsPool = class {
  constructor(options = {}) {
    this.store = options.store;
    this.client = options.client;
    this.getPoolConfig = options.getPoolConfig ?? (() => ({}));
    this.clockNow = options.clockNow ?? (() => Date.now());
    this.log = options.log ?? (() => {
    });
    this.runtimeByAccount = /* @__PURE__ */ new Map();
    this.rrCursor = 0;
    this.lastSweepAtMs = void 0;
    this.failoverCount = 0;
    this.rotationCount = 0;
  }
  ensureRuntime(accountId) {
    let rt = this.runtimeByAccount.get(accountId);
    if (!rt) {
      rt = {
        consecutiveFailures: 0,
        authFailures: 0,
        successes: 0,
        excludedReason: void 0,
        excludedDayKey: void 0,
        cooldownUntilMs: void 0,
        cooldownReason: void 0,
        lastAttemptAtMs: void 0,
        lastSuccessAtMs: void 0,
        lastError: void 0,
        modelBusyUntil: /* @__PURE__ */ new Map()
      };
      this.runtimeByAccount.set(accountId, rt);
    }
    return rt;
  }
  normalizePoolConfig(override) {
    const raw = { ...this.getPoolConfig?.() ?? {}, ...override ?? {} };
    return {
      enabled: raw.poolFailoverEnabled === true,
      strategy: raw.poolRotationStrategy === "round-robin" ? "round-robin" : "priority",
      prioritizeExpiring: raw.poolPrioritizeExpiring === true,
      order: Array.isArray(raw.poolOrder) ? raw.poolOrder.map(String).filter(Boolean) : [],
      excludedIds: new Set(Array.isArray(raw.poolExcludedIds) ? raw.poolExcludedIds.map(String).filter(Boolean) : [])
    };
  }
  accountExpiryInfo(acc) {
    const id = accountIdOf(acc);
    const credits = acc?.credits ?? this.client?.getCachedUsage?.(id)?.credits;
    if (!credits) {
      return { hasPositiveCredits: true, expireAt: null, expiringAmount: 0, estimated: false };
    }
    const available = Number(credits.available ?? 0);
    const hasPositiveCredits = available > 0;
    const expireAt = typeof credits.scheduleExpireAt === "number" && credits.scheduleExpireAt > 0 ? credits.scheduleExpireAt : typeof credits.nearestExpireAt === "number" && credits.nearestExpireAt > 0 ? credits.nearestExpireAt : typeof credits.resetExpireAt === "number" && credits.resetExpireAt > 0 ? credits.resetExpireAt : null;
    const expiringAmount = Number(credits.nearestBatchAmount ?? credits.expiring7dAmount ?? available ?? 0);
    const estimated = Boolean(credits.batches?.[0]?.estimated);
    return { hasPositiveCredits, expireAt, expiringAmount, estimated };
  }
  /** 比较两个账号的积分到期紧迫度：有正积分优先，到期时间越早越前，估算 10s 容差内按即将到期金额大者优先。 */
  compareExpiryInfo(infoA, infoB) {
    if (infoA.hasPositiveCredits !== infoB.hasPositiveCredits) {
      return infoA.hasPositiveCredits ? -1 : 1;
    }
    if (infoA.expireAt !== null && infoB.expireAt !== null) {
      if (infoA.estimated && infoB.estimated && Math.abs(infoA.expireAt - infoB.expireAt) <= 1e4) {
        if (infoA.expiringAmount !== infoB.expiringAmount) return infoB.expiringAmount - infoA.expiringAmount;
        return 0;
      }
      if (infoA.expireAt !== infoB.expireAt) return infoA.expireAt - infoB.expireAt;
      if (infoA.expiringAmount !== infoB.expiringAmount) return infoB.expiringAmount - infoA.expiringAmount;
      return 0;
    }
    if (infoA.expireAt !== null) return -1;
    if (infoB.expireAt !== null) return 1;
    return 0;
  }
  /** 将最新积分/套餐状态同步入池状态（积分耗尽标记 out-of-credit，恢复即解除）。 */
  syncUsage(accountId, usage) {
    if (!accountId || !usage) return;
    const rt = this.ensureRuntime(accountId);
    const now = this.clockNow();
    const frozenOrExpired = usage.planStatus === "expired" || usage.planStatus === "frozen";
    const zeroCredit = Boolean(usage.isCreditPackage && Number(usage.available ?? 0) <= 0 && Number(usage.totalCredit ?? 0) > 0);
    if (frozenOrExpired || zeroCredit) {
      rt.excludedReason = "out-of-credit";
      rt.excludedDayKey = dayKeyChina(now);
      rt.cooldownUntilMs = now + POOL_OUT_OF_CREDIT_COOLDOWN_MS;
      rt.cooldownReason = frozenOrExpired ? "\u5957\u9910\u5DF2" + (usage.planStatus === "frozen" ? "\u51BB\u7ED3" : "\u5931\u6548") : "\u79EF\u5206\u5DF2\u8017\u5C3D";
      return;
    }
    if (Number(usage.available ?? 0) > 0 && rt.excludedReason === "out-of-credit") {
      rt.excludedReason = void 0;
      rt.excludedDayKey = void 0;
      rt.cooldownUntilMs = void 0;
      rt.cooldownReason = void 0;
    }
  }
  /** 评估单个账号在当前时刻及指定模型下的有效健康状态。 */
  evaluateAccount(acc, modelId) {
    const id = accountIdOf(acc);
    const rt = this.runtimeByAccount.get(id);
    const now = this.clockNow();
    if (rt && rt.excludedReason === "out-of-credit" && rt.excludedDayKey && rt.excludedDayKey !== dayKeyChina(now)) {
      rt.excludedReason = void 0;
      rt.excludedDayKey = void 0;
      rt.cooldownUntilMs = void 0;
      rt.cooldownReason = void 0;
    }
    if (acc?.needsRelogin) {
      const expired = Boolean(acc.expiresAt && acc.expiresAt <= now);
      if (isHardDead(acc) || expired || !this.store?.canRefresh?.(acc)) {
        return {
          state: "rejected",
          reason: acc.needsReloginReason || "\u9700\u8981\u91CD\u65B0\u767B\u5F55",
          cooldownUntilMs: null
        };
      }
    }
    if (rt?.excludedReason === "rejected") {
      return {
        state: "rejected",
        reason: rt.cooldownReason || rt.lastError || "\u51ED\u636E\u88AB\u4E0A\u6E38\u62D2\u7EDD",
        cooldownUntilMs: null
      };
    }
    if (rt?.excludedReason === "out-of-credit") {
      if (!rt.cooldownUntilMs || rt.cooldownUntilMs > now) {
        return {
          state: "out-of-credit",
          reason: rt.cooldownReason || "\u79EF\u5206\u5DF2\u8017\u5C3D",
          cooldownUntilMs: rt.cooldownUntilMs ?? null
        };
      }
      rt.excludedReason = void 0;
      rt.cooldownUntilMs = void 0;
      rt.cooldownReason = void 0;
    }
    if (rt?.cooldownUntilMs && rt.cooldownUntilMs > now) {
      return {
        state: "cooling",
        reason: rt.cooldownReason || "\u51B7\u5374\u4E2D",
        cooldownUntilMs: rt.cooldownUntilMs
      };
    }
    const storeCooldown = this.store?.cooldownUntil?.get?.(id) ?? 0;
    const tokenExpired = Boolean(acc?.expiresAt && acc.expiresAt <= now);
    if (tokenExpired && storeCooldown > now) {
      return {
        state: "cooling",
        reason: acc.lastRefreshError || "\u7EED\u671F\u51B7\u5374\u4E2D",
        cooldownUntilMs: storeCooldown
      };
    }
    if (modelId && rt?.modelBusyUntil?.has(modelId)) {
      const busyUntil = rt.modelBusyUntil.get(modelId);
      if (busyUntil > now) {
        return {
          state: "cooling",
          reason: modelId + " \u7E41\u5FD9\u907F\u8BA9",
          cooldownUntilMs: busyUntil
        };
      }
      rt.modelBusyUntil.delete(modelId);
    }
    return {
      state: "healthy",
      reason: null,
      cooldownUntilMs: null
    };
  }
  /** 按 poolOrder 与 active 顺序整理所有可签名账号（含被移出池标记）。 */
  orderedSignableAccounts(poolConfigOverride) {
    const cfg = this.normalizePoolConfig(poolConfigOverride);
    const all = (this.store?.accounts ?? []).filter(isSignable);
    if (!all.length) return [];
    const activeId = this.store?.getActiveId?.() || "";
    const rank = /* @__PURE__ */ new Map();
    for (let i = 0; i < cfg.order.length; i += 1) {
      if (!rank.has(cfg.order[i])) rank.set(cfg.order[i], i);
    }
    return [...all].sort((a, b) => {
      const idA = accountIdOf(a);
      const idB = accountIdOf(b);
      const rA = rank.has(idA) ? rank.get(idA) : Number.MAX_SAFE_INTEGER;
      const rB = rank.has(idB) ? rank.get(idB) : Number.MAX_SAFE_INTEGER;
      if (rA !== rB) return rA - rB;
      if (rank.size === 0) {
        if (idA === activeId && idB !== activeId) return -1;
        if (idB === activeId && idA !== activeId) return 1;
      }
      return 0;
    });
  }
  /**
   * 为本次对话选出候选账号序列：
   * - poolFailoverEnabled=false：仅当前 active 账号；
   * - poolFailoverEnabled=true：按 healthy -> cooling（按解锁时间） -> out-of-credit -> rejected 分层；
   * - strategy='round-robin'：在 healthy 桶内按游标轮换起点并推进游标（probe 不推进游标）。
   */
  selectCandidates(options = {}) {
    const cfg = this.normalizePoolConfig(options.poolConfig);
    const ordered = this.orderedSignableAccounts(cfg);
    if (!ordered.length) return [];
    if (!cfg.enabled) {
      const activeId = this.store?.getActiveId?.() || "";
      const active = ordered.find((a) => accountIdOf(a) === activeId) ?? ordered[0];
      return active ? [active] : [];
    }
    const included = ordered.filter((a) => !cfg.excludedIds.has(accountIdOf(a)));
    const members = included.length > 0 ? included : ordered.slice(0, 1);
    const healthy = [];
    const cooling = [];
    const outOfCredit = [];
    const rejected = [];
    const now = this.clockNow();
    for (const acc of members) {
      const ev = this.evaluateAccount(acc, options.modelId);
      const entry = { acc, ev };
      if (ev.state === "healthy") healthy.push(entry);
      else if (ev.state === "cooling") cooling.push(entry);
      else if (ev.state === "out-of-credit") outOfCredit.push(entry);
      else {
        const expired = Boolean(acc.expiresAt && acc.expiresAt <= now);
        if (!expired || !acc.needsRelogin) rejected.push(entry);
      }
    }
    if (cfg.prioritizeExpiring) {
      const byExpiry = (a, b) => this.compareExpiryInfo(this.accountExpiryInfo(a.acc), this.accountExpiryInfo(b.acc));
      healthy.sort(byExpiry);
      cooling.sort((a, b) => {
        const cmp = byExpiry(a, b);
        return cmp !== 0 ? cmp : (a.ev.cooldownUntilMs ?? 0) - (b.ev.cooldownUntilMs ?? 0);
      });
    } else {
      cooling.sort((a, b) => (a.ev.cooldownUntilMs ?? 0) - (b.ev.cooldownUntilMs ?? 0));
    }
    let orderedHealthy = healthy.map((e) => e.acc);
    if (!cfg.prioritizeExpiring && cfg.strategy === "round-robin" && !options.skipRotation && orderedHealthy.length > 1) {
      const start = (this.rrCursor % orderedHealthy.length + orderedHealthy.length) % orderedHealthy.length;
      if (start > 0) this.rotationCount += 1;
      orderedHealthy = [...orderedHealthy.slice(start), ...orderedHealthy.slice(0, start)];
      if (options.advanceCursor !== false) {
        this.rrCursor = (start + 1) % orderedHealthy.length;
      }
    }
    return [
      ...orderedHealthy,
      ...cooling.map((e) => e.acc),
      ...outOfCredit.map((e) => e.acc),
      ...rejected.map((e) => e.acc)
    ];
  }
  recordAttempt(accountId) {
    if (!accountId) return;
    const rt = this.ensureRuntime(accountId);
    rt.lastAttemptAtMs = this.clockNow();
  }
  recordFailover() {
    this.failoverCount += 1;
  }
  recordSuccess(accountId, modelId) {
    if (!accountId) return;
    const rt = this.ensureRuntime(accountId);
    const now = this.clockNow();
    rt.consecutiveFailures = 0;
    rt.authFailures = 0;
    rt.successes += 1;
    rt.excludedReason = void 0;
    rt.excludedDayKey = void 0;
    rt.cooldownUntilMs = void 0;
    rt.cooldownReason = void 0;
    rt.lastError = void 0;
    rt.lastSuccessAtMs = now;
    if (modelId) rt.modelBusyUntil.delete(modelId);
  }
  recordFailure(accountId, modelId, error, statusCode) {
    if (!accountId) return { kind: "transient-error", cooldownUntilMs: null };
    const rt = this.ensureRuntime(accountId);
    const now = this.clockNow();
    const { kind, message } = classifyPoolFailure(error, statusCode);
    rt.lastError = message;
    if (kind === "hard-rejected") {
      rt.consecutiveFailures += 1;
      rt.authFailures += 1;
      rt.excludedReason = "rejected";
      rt.cooldownReason = "\u51ED\u636E\u5DF2\u5931\u6548";
      rt.cooldownUntilMs = void 0;
      this.log("pool rejected (hard):", accountId, message);
      return { kind, cooldownUntilMs: null };
    }
    if (kind === "auth-error") {
      rt.consecutiveFailures += 1;
      rt.authFailures += 1;
      if (rt.authFailures >= 2) {
        rt.excludedReason = "rejected";
        rt.cooldownReason = "\u8FDE\u7EED\u9274\u6743\u5931\u8D25";
        rt.cooldownUntilMs = void 0;
        this.log("pool rejected (2nd auth error):", accountId, message);
        return { kind: "rejected", cooldownUntilMs: null };
      }
      rt.cooldownUntilMs = now + POOL_AUTH_SUSPECT_COOLDOWN_MS;
      rt.cooldownReason = "\u9274\u6743\u5F02\u5E38\u6682\u907F";
      this.log("pool auth suspect cooling 10s:", accountId);
      return { kind: "auth-suspect", cooldownUntilMs: rt.cooldownUntilMs };
    }
    if (kind === "out-of-credit") {
      rt.consecutiveFailures += 1;
      rt.excludedReason = "out-of-credit";
      rt.excludedDayKey = dayKeyChina(now);
      rt.cooldownUntilMs = now + POOL_OUT_OF_CREDIT_COOLDOWN_MS;
      rt.cooldownReason = "\u79EF\u5206\u4E0D\u8DB3";
      this.log("pool out-of-credit 15m:", accountId);
      return { kind, cooldownUntilMs: rt.cooldownUntilMs };
    }
    if (kind === "concurrency-limited") {
      rt.consecutiveFailures += 1;
      const delay2 = Math.min(
        POOL_CONCURRENCY_MAX_MS,
        POOL_CONCURRENCY_COOLDOWN_MS * Math.pow(2, Math.max(0, rt.consecutiveFailures - 1))
      );
      rt.cooldownUntilMs = now + delay2;
      rt.cooldownReason = "\u5E76\u53D1\u69FD\u6EE1 (429)";
      this.log("pool concurrency cooling:", accountId, delay2 + "ms");
      return { kind, cooldownUntilMs: rt.cooldownUntilMs };
    }
    if (kind === "rate-limited") {
      rt.consecutiveFailures += 1;
      const delay2 = Math.min(
        POOL_RATE_LIMIT_MAX_MS,
        POOL_RATE_LIMIT_BASE_MS * Math.pow(2, Math.max(0, rt.consecutiveFailures - 1))
      );
      rt.cooldownUntilMs = now + delay2;
      rt.cooldownReason = "\u8BF7\u6C42\u9650\u6D41 (429)";
      this.log("pool rate-limit cooling:", accountId, delay2 + "ms");
      return { kind, cooldownUntilMs: rt.cooldownUntilMs };
    }
    if (kind === "model-busy" && modelId) {
      const busyUntil = now + POOL_MODEL_BUSY_COOLDOWN_MS;
      rt.modelBusyUntil.set(modelId, busyUntil);
      this.log("pool model-busy 45s:", accountId, modelId);
      return { kind, cooldownUntilMs: busyUntil };
    }
    rt.consecutiveFailures += 1;
    const delay = Math.min(POOL_ERROR_MAX_MS, POOL_ERROR_BASE_MS * Math.min(rt.consecutiveFailures, 8));
    rt.cooldownUntilMs = now + delay;
    rt.cooldownReason = "\u4E0A\u6E38\u5F02\u5E38\u9000\u907F";
    this.log("pool transient cooling:", accountId, delay + "ms", message);
    return { kind: "transient-error", cooldownUntilMs: rt.cooldownUntilMs };
  }
  resetRuntime(accountId) {
    if (accountId) {
      this.runtimeByAccount.delete(accountId);
      this.store?.cooldownUntil?.delete?.(accountId);
      this.store?.usedStreak?.delete?.(accountId);
      return;
    }
    this.runtimeByAccount.clear();
    this.store?.cooldownUntil?.clear?.();
    this.store?.usedStreak?.clear?.();
    this.rrCursor = 0;
  }
  /**
   * 主动巡检账号池：续期临近/异常凭据、同步桌面端并拉取最新积分，更新每个成员健康状态。
   */
  async sweep(options = {}) {
    if (options.resetTransient) {
      for (const [id, rt] of this.runtimeByAccount.entries()) {
        if (rt.excludedReason !== "rejected") {
          this.runtimeByAccount.delete(id);
        }
      }
    }
    let refreshResults = [];
    if (typeof this.store?.reviveAndMaintainAll === "function") {
      refreshResults = await this.store.reviveAndMaintainAll({ skipStsRefresh: false });
      for (const item of refreshResults) {
        if (item.ok) {
          const rt = this.runtimeByAccount.get(item.id);
          if (rt && rt.excludedReason === "rejected") {
            rt.excludedReason = void 0;
            rt.authFailures = 0;
            rt.cooldownReason = void 0;
          }
        }
      }
    }
    if (typeof this.client?.usageForAllAccounts === "function") {
      try {
        await this.client.usageForAllAccounts(true);
        for (const acc of this.store?.accounts ?? []) {
          const id = accountIdOf(acc);
          const cached = this.client.getCachedUsage?.(id);
          if (cached?.credits) this.syncUsage(id, cached.credits);
        }
      } catch {
      }
    }
    this.lastSweepAtMs = this.clockNow();
    const summary = this.summary();
    this.log("pool sweep complete:", JSON.stringify(summary));
    return { refreshResults, summary };
  }
  describeAccounts(publicAccounts, poolConfigOverride) {
    const cfg = this.normalizePoolConfig(poolConfigOverride);
    const ordered = this.orderedSignableAccounts(cfg);
    const priorityMap = /* @__PURE__ */ new Map();
    ordered.forEach((acc, index) => {
      priorityMap.set(accountIdOf(acc), index + 1);
    });
    const accById = new Map((this.store?.accounts ?? []).map((a) => [accountIdOf(a), a]));
    return (publicAccounts ?? []).map((pub) => {
      const rawAcc = accById.get(pub.id);
      if (!rawAcc || !isSignable(rawAcc)) {
        return { ...pub, poolIncluded: false };
      }
      const rt = this.runtimeByAccount.get(pub.id);
      const ev = this.evaluateAccount(rawAcc);
      const credits = pub.credits ?? this.client?.getCachedUsage?.(pub.id)?.credits;
      const expiry = this.accountExpiryInfo({ ...rawAcc, credits });
      return {
        ...pub,
        poolIncluded: !cfg.excludedIds.has(pub.id),
        poolPriority: priorityMap.get(pub.id),
        poolState: ev.state,
        poolReason: ev.reason,
        poolCooldownUntil: ev.cooldownUntilMs,
        poolFailures: rt?.consecutiveFailures ?? 0,
        poolSuccesses: rt?.successes ?? 0,
        poolLastUsedAt: rt?.lastAttemptAtMs ?? null,
        poolLastError: rt?.lastError ?? null,
        ...credits?.expiring7dAmount !== void 0 ? { expiringSoonAmount: credits.expiring7dAmount } : {},
        ...expiry.expireAt !== null ? { nearestExpireAt: expiry.expireAt } : { nearestExpireAt: null },
        ...credits?.nearestBatchAmount !== void 0 ? { nearestBatchAmount: credits.nearestBatchAmount } : {},
        ...Array.isArray(credits?.batches) ? { batches: credits.batches } : {}
      };
    });
  }
  summary(poolConfigOverride) {
    const cfg = this.normalizePoolConfig(poolConfigOverride);
    const ordered = this.orderedSignableAccounts(cfg);
    let excludedCount = 0;
    let healthyCount = 0;
    let coolingCount = 0;
    let outOfCreditCount = 0;
    let rejectedCount = 0;
    for (const acc of ordered) {
      const id = accountIdOf(acc);
      if (cfg.excludedIds.has(id)) {
        excludedCount += 1;
        continue;
      }
      const ev = this.evaluateAccount(acc);
      if (ev.state === "healthy") healthyCount += 1;
      else if (ev.state === "cooling") coolingCount += 1;
      else if (ev.state === "out-of-credit") outOfCreditCount += 1;
      else rejectedCount += 1;
    }
    const preview = this.selectCandidates({ poolConfig: cfg, advanceCursor: false });
    const nextAccountId = preview[0] ? accountIdOf(preview[0]) : void 0;
    let nearestExpireAt = null;
    let nearestAccountId;
    let nearestInfo = null;
    for (const acc of ordered) {
      const id = accountIdOf(acc);
      if (cfg.excludedIds.has(id)) continue;
      const info = this.accountExpiryInfo(acc);
      if (info.hasPositiveCredits && info.expireAt !== null) {
        if (!nearestInfo || this.compareExpiryInfo(info, nearestInfo) < 0) {
          nearestInfo = info;
          nearestExpireAt = info.expireAt;
          nearestAccountId = id;
        }
      }
    }
    return {
      enabled: cfg.enabled,
      strategy: cfg.strategy,
      prioritizeExpiring: cfg.prioritizeExpiring,
      nearestExpireAt,
      ...nearestAccountId ? { nearestAccountId } : {},
      totalMembers: Math.max(0, ordered.length - excludedCount),
      healthyCount,
      coolingCount,
      outOfCreditCount,
      rejectedCount,
      excludedCount,
      ...nextAccountId ? { nextAccountId } : {},
      ...this.lastSweepAtMs ? { lastSweepAtMs: this.lastSweepAtMs } : {},
      failoverCount: this.failoverCount,
      rotationCount: this.rotationCount
    };
  }
};

// src/usage-ledger.ts
import { existsSync as existsSync3, mkdirSync as mkdirSync4, readFileSync as readFileSync4 } from "node:fs";
import { dirname as dirname4, join as join4 } from "node:path";
var MAX_EVENTS = 2e3;
function usageLedgerFile() {
  return join4(dshRootDir(), "dsh-connect-codearts", "usage-ledger.json");
}
function dayKeyOf(ms) {
  const shifted = new Date(ms + WELFARE_DAY_OFFSET_MS);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const d = String(shifted.getUTCDate()).padStart(2, "0");
  return y + "-" + m + "-" + d;
}
function emptyBucket() {
  return {
    requests: 0,
    ok: 0,
    errors: 0,
    promptTokens: 0,
    completionTokens: 0,
    cachedTokens: 0,
    reasoningTokens: 0,
    totalTokens: 0,
    cacheHitRate: 0
  };
}
function addToBucket(bucket, row) {
  bucket.requests += 1;
  if (row.ok) bucket.ok += 1;
  else bucket.errors += 1;
  bucket.promptTokens += row.promptTokens;
  bucket.completionTokens += row.completionTokens;
  bucket.cachedTokens += row.cachedTokens;
  bucket.reasoningTokens += row.reasoningTokens;
  bucket.totalTokens += row.totalTokens;
}
function finalizeBucket(bucket) {
  bucket.cacheHitRate = bucket.promptTokens > 0 ? Number((bucket.cachedTokens / bucket.promptTokens * 100).toFixed(1)) : 0;
  return bucket;
}
var CodeArtsUsageLedger = class {
  constructor(file = usageLedgerFile()) {
    this.file = file;
    this.events = [];
    this.flushTimer = null;
    this.load();
  }
  load() {
    try {
      if (!existsSync3(this.file)) return;
      const parsed = JSON.parse(readFileSync4(this.file, "utf8"));
      if (Array.isArray(parsed?.events)) {
        const cutoff = Date.now() - USAGE_LEDGER_RETENTION_MS;
        this.events = parsed.events.filter((e) => e && Number(e.atMs) > cutoff).slice(-MAX_EVENTS);
      }
    } catch {
      this.events = [];
    }
  }
  flush() {
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    try {
      mkdirSync4(dirname4(this.file), { recursive: true });
      atomicWrite(this.file, { version: 1, updatedAtMs: Date.now(), events: this.events.slice(-MAX_EVENTS) });
    } catch {
    }
  }
  scheduleFlush() {
    if (this.flushTimer) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      this.flush();
    }, 1500);
    this.flushTimer.unref?.();
  }
  record(entry) {
    const now = Number(entry?.atMs) || Date.now();
    const promptTokens = Math.max(0, Number(entry?.promptTokens) || 0);
    const completionTokens = Math.max(0, Number(entry?.completionTokens) || 0);
    const cachedTokens = Math.max(0, Number(entry?.cachedTokens) || 0);
    const reasoningTokens = Math.max(0, Number(entry?.reasoningTokens) || 0);
    const totalTokens = Math.max(promptTokens + completionTokens, Number(entry?.totalTokens) || 0);
    const row = {
      atMs: now,
      accountId: String(entry?.accountId || ""),
      model: String(entry?.model || ""),
      ok: entry?.ok !== false,
      promptTokens,
      completionTokens,
      cachedTokens,
      reasoningTokens,
      totalTokens,
      ...Number.isFinite(entry?.ttftMs) ? { ttftMs: Math.round(entry.ttftMs) } : {},
      ...entry?.purpose ? { purpose: String(entry.purpose) } : {}
    };
    const cutoff = now - USAGE_LEDGER_RETENTION_MS;
    if (this.events.length >= MAX_EVENTS) {
      this.events = this.events.filter((e) => e.atMs > cutoff).slice(-(MAX_EVENTS - 1));
    }
    this.events.push(row);
    this.scheduleFlush();
    return row;
  }
  summary(now = Date.now()) {
    const todayKey = dayKeyOf(now);
    const cutoff = now - USAGE_LEDGER_RETENTION_MS;
    const today = emptyBucket();
    const total30d = emptyBucket();
    const byAccount = {};
    const modelMap = /* @__PURE__ */ new Map();
    for (const ev of this.events) {
      if (!ev || ev.atMs < cutoff) continue;
      addToBucket(total30d, ev);
      if (dayKeyOf(ev.atMs) === todayKey) addToBucket(today, ev);
      if (ev.accountId) {
        const acc = byAccount[ev.accountId] ?? {
          requests: 0,
          totalTokens: 0,
          cachedTokens: 0,
          reasoningTokens: 0,
          lastUsedAtMs: 0
        };
        acc.requests += 1;
        acc.totalTokens += ev.totalTokens;
        acc.cachedTokens += ev.cachedTokens;
        acc.reasoningTokens += ev.reasoningTokens;
        if (ev.atMs > acc.lastUsedAtMs) acc.lastUsedAtMs = ev.atMs;
        byAccount[ev.accountId] = acc;
      }
      if (ev.model) {
        const m = modelMap.get(ev.model) ?? { model: ev.model, requests: 0, totalTokens: 0, ttftSum: 0, ttftCount: 0 };
        m.requests += 1;
        m.totalTokens += ev.totalTokens;
        if (typeof ev.ttftMs === "number" && ev.ttftMs > 0) {
          m.ttftSum += ev.ttftMs;
          m.ttftCount += 1;
        }
        modelMap.set(ev.model, m);
      }
    }
    const byModel = Array.from(modelMap.values()).map((m) => ({
      model: m.model,
      requests: m.requests,
      totalTokens: m.totalTokens,
      ...m.ttftCount > 0 ? { avgTtftMs: Math.round(m.ttftSum / m.ttftCount) } : {}
    })).sort((a, b) => b.totalTokens - a.totalTokens || b.requests - a.requests);
    return {
      today: finalizeBucket(today),
      total30d: finalizeBucket(total30d),
      byAccount,
      byModel
    };
  }
};

// src/upstream.ts
import { randomBytes as randomBytes2 } from "node:crypto";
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
function mapPackageStatus(rawStatus) {
  const val = String(rawStatus ?? "").trim().toLowerCase();
  if (val === "normal" || val === "active") return "active";
  if (val === "closed" || val === "expired") return "expired";
  if (val === "freeze" || val === "frozen") return "frozen";
  return "unknown";
}
function describeWelfareError(code, msg) {
  const raw = String(msg ?? "").trim();
  if (code === 40001 || /already|重复|已领/i.test(raw)) return "AlreadyClaimed";
  if (code === 40002 || /not eligible|不符合|无资格/i.test(raw)) return "NotEligible";
  if (code === 40003 || /exhaust|已领完|库存/i.test(raw)) return "Unavailable";
  return raw ? "Failed: " + raw : "Failed";
}
var METER_LABELS = {
  usageDataCodeCompletions: "\u4EE3\u7801\u8865\u5168\u989D\u5EA6",
  usageDataChatMessages: "\u5BF9\u8BDD\u6D88\u606F\u989D\u5EA6",
  usageTokenChatMessages: "\u5BF9\u8BDD Token \u989D\u5EA6",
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
    this.welfareCacheByAccount = /* @__PURE__ */ new Map();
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
    const credential = options.credential ?? await this.store.ensure(options.accountId);
    const headerMap = /* @__PURE__ */ new Map([
      ["accept", ["Accept", "application/json"]],
      ["x-language", ["X-Language", UPSTREAM_LANGUAGE]],
      ["plugin-name", ["plugin-name", UPSTREAM_PLUGIN_NAME]],
      ["plugin-version", ["plugin-version", UPSTREAM_PLUGIN_VERSION]]
    ]);
    const extraEntries = init.headers instanceof Headers ? [...init.headers.entries()] : Array.isArray(init.headers) ? init.headers : Object.entries(init.headers ?? {});
    for (const [k, v] of extraEntries) {
      if (v !== void 0 && v !== null) {
        headerMap.set(String(k).toLowerCase(), [String(k), String(v)]);
      }
    }
    const headers = [...headerMap.values()];
    const signed = signRequest(init.method ?? "GET", url, headers, init.body ?? "", credential, Boolean(options.includeHost), options);
    const outgoing = new Headers(Object.fromEntries(signed));
    outgoing.set("user-agent", "CodeArts-DSH/" + PLUGIN_VERSION);
    const response = await fetch(url, {
      ...init,
      headers: outgoing,
      signal: options.signal ?? init.signal ?? AbortSignal.timeout(2e4)
    });
    if (!options._retried && !options.skipAuthRetry && (response.status === 401 || response.status === 403)) {
      const id = credential.id || identityOf(credential);
      if (this.store.canRefresh?.(credential)) {
        const preview = await response.clone().text().catch(() => "");
        if (response.status === 401 || /APIG\.030[13]|APIG\.0602|invalid_iam_token|expired/i.test(preview)) {
          try {
            await this.store.forceRefresh(id, credential.securityToken);
            const updated = this.store.findAccount?.(id) ?? await this.store.ensure(id);
            return this.signedFetch(url, init, { ...options, credential: updated, _retried: true });
          } catch {
          }
        }
      }
    }
    return response;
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
  async fetchCurrentUser(credential) {
    try {
      const response = await this.signedFetch(this.baseUrl + CURRENT_USER_PATH, {
        method: "GET",
        headers: { "Content-Type": "application/json", "Agent-Type": "PromptCenter" }
      }, { credential, skipAuthRetry: true, signal: AbortSignal.timeout(1e4) });
      if (!response.ok) return null;
      const json3 = await this.readJsonResponse(response);
      const data = json3?.data ?? json3 ?? {};
      const userId = String(firstDefined(data.user_id, data.userId, "") ?? "").trim();
      const userName = String(firstDefined(data.user_name, data.userName, data.nick_name, data.nickName, "") ?? "").trim();
      const domainId = String(firstDefined(data.domain_id, data.domainId, "") ?? "").trim();
      if (!userId && !userName && !domainId) return null;
      return { userId, userName, domainId };
    } catch {
      return null;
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
  creditRows(root, nowOverride) {
    const now = nowOverride ?? this.clockNow();
    const rows = [];
    const seen = /* @__PURE__ */ new Set();
    const add = (name2, remain, total, used, expireAt, unit = "\u79EF\u5206") => {
      const value = finiteNumber2(remain);
      const totalValue = finiteOptional(total);
      if (!(value > 0) && !(totalValue !== void 0 && totalValue > 0)) return;
      const effTotal = totalValue !== void 0 && totalValue > 0 ? totalValue : value;
      const usedValue = finiteOptional(used);
      const effUsed = usedValue !== void 0 && usedValue >= 0 ? usedValue : effTotal > value ? Math.max(0, effTotal - value) : 0;
      const percent2 = effTotal > 0 ? Math.min(100, Math.max(0, Math.round(effUsed / effTotal * 100))) : 0;
      const row = {
        name: String(name2 ?? "\u79EF\u5206"),
        remain: value,
        startAt: null,
        expireAt: validExpiry(expireAt, now) ? expireAt : null,
        total: effTotal,
        used: effUsed,
        percent: percent2,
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
      const total = finiteOptional(firstDefined(metric.package_credit_amount, metric.total, metric.creditTotal));
      const used = finiteOptional(firstDefined(metric.package_credit_used, metric.used, metric.creditUsed));
      if (mName === "usageTotalPackageCredit") {
        if (remain !== void 0 || total !== void 0 && total > 0) {
          totalRow = { label, total, used, remain: remain ?? 0 };
        }
        continue;
      }
      if (remain === void 0 || !(remain > 0) && !(total && total > 0)) continue;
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
    const totalAmount = totalRow?.total ?? finiteOptional(getRoot("package_credit_total", "creditTotal"));
    const duplicateTotal = anyPart && totalRemain > 0 && Math.abs(partsSum - totalRemain) <= Math.max(Math.abs(totalRemain) * 1e-6, Number.EPSILON);
    const expiring = finiteNumber2(firstDefined(root.package_credit_expiring_amount, root.expiringAmount, metricMap.get("usageTotalPackageCredit")?.package_credit_expiring_amount));
    if (!duplicateTotal && (totalRemain > 0 || totalAmount !== void 0 && totalAmount > 0)) {
      const expiry = expiring > 0 ? now + CREDIT_WINDOW_MS - ESTIMATE_GUARD_MS : fallbackExpiry;
      add(
        "\u5957\u9910\u79EF\u5206",
        totalRemain,
        totalAmount,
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
    const credential = options.credential ?? await this.store.ensure(options.accountId);
    const accountId = credential.id || identityOf(credential);
    const now = options.clockNow ?? this.clockNow();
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
    const credits = this.creditRows(root, now);
    const metrics = asArray(root.metrics);
    const totalMetric = metrics.find((m) => m?.name === "usageTotalPackageCredit" || m?.key === "package_credit_remain");
    const tokenMetric = metrics.find((m) => m?.name === "usageTokenChatMessages");
    const sumFromRows = credits.reduce((acc, row) => acc + finiteNumber2(row.remain), 0);
    const rawAvailable = finiteNumber2(firstDefined(
      totalMetric?.package_credit_remain,
      root.package_credit_remain,
      root.creditRemain,
      root.available
    ));
    const available = sumFromRows > 0 ? sumFromRows : rawAvailable;
    const totalCredit = finiteOptional(totalMetric?.package_credit_amount) ?? (credits.length ? credits.reduce((acc, r) => acc + finiteNumber2(r.total), 0) : void 0);
    const usedCredit = finiteOptional(totalMetric?.package_credit_used) ?? (credits.length ? credits.reduce((acc, r) => acc + finiteNumber2(r.used), 0) : void 0);
    const rawPct = finiteOptional(totalMetric?.value);
    const usagePercent = rawPct !== void 0 ? Math.min(100, Math.max(0, Math.round(rawPct))) : totalCredit && totalCredit > 0 && usedCredit !== void 0 ? Math.min(100, Math.max(0, Math.round(usedCredit / totalCredit * 100))) : void 0;
    const pkg = root.package && typeof root.package === "object" ? root.package : null;
    const planName = String(firstDefined(
      pkg?.package_name_cn,
      pkg?.package_name_en,
      root.plan_name,
      root.planName,
      root.subscription?.planName
    ) ?? "").trim();
    const planStatus = mapPackageStatus(pkg?.status ?? root.status);
    const isCreditPackage = Boolean(pkg?.is_credit_package ?? (totalCredit !== void 0 && totalCredit > 0) ?? credits.length > 0);
    const isTokenPackage = Boolean(pkg?.is_token_package);
    const resetDate = String(firstDefined(root.end_date, root.endDate, pkg?.end_time, "") ?? "").trim();
    const packageUrl = String(firstDefined(pkg?.package_url, root.package_url, "") ?? "").trim();
    const wallets = [];
    for (const metric of metrics) {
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
    const tokenQuota = tokenMetric && (finiteNumber2(tokenMetric.package_token_amount) > 1 || finiteNumber2(tokenMetric.usage_token_num) > 0) ? {
      usedTokens: finiteNumber2(tokenMetric.usage_token_num),
      totalTokens: finiteNumber2(tokenMetric.package_token_amount),
      remainTokens: Math.max(0, finiteNumber2(tokenMetric.package_token_amount) - finiteNumber2(tokenMetric.usage_token_num))
    } : void 0;
    const expiringRows = credits.filter((r) => typeof r.expireAt === "number" && validExpiry(r.expireAt, now));
    const metricExpiring = finiteNumber2(firstDefined(totalMetric?.package_credit_expiring_amount, root.package_credit_expiring_amount));
    const expiring7dAmount = Math.max(
      expiringRows.reduce((acc, r) => acc + finiteNumber2(r.remain), 0),
      metricExpiring
    );
    const nearestExpireAt = expiringRows.length ? Math.min(...expiringRows.map((r) => r.expireAt)) : null;
    const rawResetMs = parseDateMs(firstDefined(root.end_date, root.endDate, root.subscription?.endDate, root.subscription?.end_date, pkg?.end_time));
    const resetExpireAt = rawResetMs && rawResetMs > now ? rawResetMs : null;
    const batches = [];
    for (const batch of asArray(root.creditBatches ?? root.credit_batches ?? root.batches ?? root.data?.creditBatches)) {
      const remain = finiteNumber2(firstDefined(batch?.remain, batch?.amount, batch?.balance));
      const expireAt = parseDateMs(firstDefined(batch?.expireAt, batch?.expire_at, batch?.endDate, batch?.end_date));
      if (remain > 0 && expireAt && expireAt > now) {
        batches.push({
          name: String(firstDefined(batch?.name, batch?.title, "\u79EF\u5206\u6279\u6B21")),
          remain: Math.round(remain * 100) / 100,
          expireAt,
          within7d: expireAt <= now + CREDIT_WINDOW_MS,
          estimated: false,
          unit: String(firstDefined(batch?.unit, "\u79EF\u5206"))
        });
      }
    }
    if (batches.length === 0) {
      let est7dSum = 0;
      for (const row of credits) {
        if (typeof row.expireAt === "number" && row.expireAt > now && row.remain > 0) {
          const isEstimated = row.name === "\u5373\u5C06\u5230\u671F\u79EF\u5206";
          if (isEstimated) est7dSum += row.remain;
          batches.push({
            name: row.name,
            remain: Math.round(row.remain * 100) / 100,
            expireAt: row.expireAt,
            within7d: row.expireAt <= now + CREDIT_WINDOW_MS,
            estimated: isEstimated,
            unit: row.unit || "\u79EF\u5206"
          });
        }
      }
      if (resetExpireAt && resetExpireAt > now + CREDIT_WINDOW_MS) {
        let addedNon7d = false;
        for (const row of credits) {
          if (row.expireAt || !(row.remain > 0)) continue;
          let rem = row.remain;
          if (row.name === "\u8D60\u9001\u79EF\u5206" && est7dSum > 0) {
            rem = Math.max(0, rem - est7dSum);
            est7dSum = 0;
          }
          if (rem > 5e-3) {
            addedNon7d = true;
            batches.push({
              name: row.name,
              remain: Math.round(rem * 100) / 100,
              expireAt: resetExpireAt,
              within7d: false,
              estimated: false,
              unit: row.unit || "\u79EF\u5206"
            });
          }
        }
        if (!addedNon7d && available > est7dSum + 5e-3) {
          batches.push({
            name: (planName || "\u5957\u9910") + "\u79EF\u5206",
            remain: Math.round((available - est7dSum) * 100) / 100,
            expireAt: resetExpireAt,
            within7d: false,
            estimated: false,
            unit: "\u79EF\u5206"
          });
        }
      }
    }
    batches.sort((a, b) => a.expireAt - b.expireAt);
    const scheduleExpireAt = batches.length > 0 ? batches[0].expireAt : resetExpireAt;
    const nearestBatchAmount = scheduleExpireAt ? Math.round(
      batches.filter((b) => Math.abs(b.expireAt - scheduleExpireAt) <= 6e4).reduce((sum, b) => sum + b.remain, 0) * 100
    ) / 100 : void 0;
    let availableView;
    if (available > 0) availableView = "\u53EF\u7528 " + compact(available) + " \u79EF\u5206";
    else if (totalCredit && totalCredit > 0) availableView = "\u79EF\u5206\u5DF2\u7528\u5C3D (0 / " + compact(totalCredit) + ")";
    else if (isTokenPackage && tokenQuota) availableView = "Token \u5957\u9910\uFF08\u5269\u4F59 " + compact(tokenQuota.remainTokens) + "\uFF09";
    else availableView = "\u6682\u65E0\u53EF\u7528\u79EF\u5206";
    const snapshot2 = {
      available,
      availableView,
      planName,
      planStatus,
      isCreditPackage,
      isTokenPackage,
      ...totalCredit !== void 0 ? { totalCredit } : {},
      ...usedCredit !== void 0 ? { usedCredit } : {},
      ...usagePercent !== void 0 ? { usagePercent } : {},
      ...resetDate ? { resetDate } : {},
      ...packageUrl ? { packageUrl } : {},
      fetchedAt: now,
      source: "account",
      credits,
      sources: [{ name: "account", label: "\u8D26\u53F7\u4E3B\u989D\u5EA6", remain: available, total: totalCredit, used: usedCredit, unit: "\u79EF\u5206" }],
      wallets,
      ...tokenQuota ? { tokenQuota } : {},
      subscription: {
        planName,
        planCode: String(pkg?.spec_code ?? ""),
        resetDate,
        status: planStatus
      },
      ...expiring7dAmount > 0 ? { expiring7dAmount } : {},
      nearestExpireAt,
      scheduleExpireAt,
      ...nearestBatchAmount !== void 0 && nearestBatchAmount > 0 ? { nearestBatchAmount } : {},
      resetExpireAt,
      batches
    };
    this.usageCache.set(accountId, { atMs: now, credits: snapshot2 });
    return snapshot2;
  }
  /** 并发拉取所有可签名账号的积分，并汇总跨账号总池。 */
  async usageForAllAccounts(force = false) {
    const allAccounts = (this.store.accounts ?? []).filter((a) => a && a.accessKeyId && a.secretAccessKey && a.loginType !== "web-cookie");
    const activeId = this.store.getActiveId?.();
    const batchNow = this.clockNow();
    await Promise.allSettled(allAccounts.map(async (acc) => {
      const id = acc.id || identityOf(acc);
      if (acc.needsRelogin) return;
      try {
        const cred = await this.store.ensure(id);
        await this.usage({ credential: cred, force, clockNow: batchNow });
      } catch (err) {
        this.usageCache.set(id, {
          atMs: batchNow,
          credits: this.usageCache.get(id)?.credits,
          error: safeErrorMessage(err)
        });
      }
    }));
    let totalAvailable = 0;
    let totalQuota = 0;
    let totalUsed = 0;
    let totalExpiring7d = 0;
    let nearestExpireAt = null;
    let nearestAccountId;
    let nearestAccountName;
    let nearestBatchAmount;
    let scheduleNearestExpireAt = null;
    let scheduleNearestAccountId;
    let scheduleNearestAccountName;
    let scheduleNearestBatchAmount;
    let loadedCount = 0;
    for (const acc of allAccounts) {
      const id = acc.id || identityOf(acc);
      const name2 = displayNameOf(acc);
      const cached = this.usageCache.get(id)?.credits;
      if (!cached) continue;
      loadedCount += 1;
      const avail = finiteNumber2(cached.available);
      totalAvailable += avail;
      totalQuota += finiteNumber2(cached.totalCredit, cached.available);
      totalUsed += finiteNumber2(cached.usedCredit);
      totalExpiring7d += finiteNumber2(cached.expiring7dAmount);
      if (avail > 0 && typeof cached.nearestExpireAt === "number" && cached.nearestExpireAt > 0) {
        const amt = finiteNumber2(cached.nearestBatchAmount ?? cached.expiring7dAmount);
        const estBoth = Boolean(cached.batches?.[0]?.estimated);
        if (nearestExpireAt === null || cached.nearestExpireAt < nearestExpireAt - (estBoth ? 1e4 : 0) || Math.abs(cached.nearestExpireAt - nearestExpireAt) <= (estBoth ? 1e4 : 0) && amt > (nearestBatchAmount ?? 0)) {
          nearestExpireAt = cached.nearestExpireAt;
          nearestAccountId = id;
          nearestAccountName = name2;
          nearestBatchAmount = amt;
        }
      }
      const schedExp = typeof cached.scheduleExpireAt === "number" && cached.scheduleExpireAt > 0 ? cached.scheduleExpireAt : typeof cached.nearestExpireAt === "number" && cached.nearestExpireAt > 0 ? cached.nearestExpireAt : null;
      if (avail > 0 && schedExp) {
        const amt = finiteNumber2(cached.nearestBatchAmount ?? cached.expiring7dAmount ?? cached.available);
        const estBoth = Boolean(cached.batches?.[0]?.estimated);
        if (scheduleNearestExpireAt === null || schedExp < scheduleNearestExpireAt - (estBoth ? 1e4 : 0) || Math.abs(schedExp - scheduleNearestExpireAt) <= (estBoth ? 1e4 : 0) && amt > (scheduleNearestBatchAmount ?? 0)) {
          scheduleNearestExpireAt = schedExp;
          scheduleNearestAccountId = id;
          scheduleNearestAccountName = name2;
          scheduleNearestBatchAmount = amt;
        }
      }
    }
    const activeCache = activeId ? this.usageCache.get(activeId) : void 0;
    return {
      activeCredits: activeCache?.credits,
      activeError: activeCache?.error,
      summary: {
        totalAvailable,
        totalQuota,
        totalUsed,
        totalExpiring7d,
        nearestExpireAt,
        ...nearestAccountId ? { nearestAccountId, nearestAccountName } : {},
        ...nearestBatchAmount !== void 0 && nearestBatchAmount > 0 ? { nearestBatchAmount } : {},
        scheduleNearestExpireAt,
        ...scheduleNearestAccountId ? { scheduleNearestAccountId, scheduleNearestAccountName } : {},
        ...scheduleNearestBatchAmount !== void 0 && scheduleNearestBatchAmount > 0 ? { scheduleNearestBatchAmount } : {},
        accountCount: allAccounts.length,
        loadedCount
      }
    };
  }
  async welfareRequest(path, method, credential, bodyObj, signal) {
    const url = this.baseUrl + path;
    const body = bodyObj !== void 0 ? JSON.stringify(bodyObj) : void 0;
    const headers = {
      "Content-Type": "application/json",
      "X-Language": "zh-cn",
      "x-snap-traceid": randomBytes2(16).toString("hex"),
      "Agent-Type": "PromptCenter",
      ...credential.securityToken ? { "x-auth-token": credential.securityToken } : {}
    };
    const response = await this.signedFetch(url, {
      method,
      headers,
      ...body !== void 0 ? { body } : {}
    }, { credential, includeHost: false, domainless: false, signal });
    const text = await response.text().catch(() => "");
    if (!response.ok) {
      throw new Error("HTTP " + response.status + (text ? "\uFF1A" + text.slice(0, 200) : ""));
    }
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error("\u798F\u5229\u63A5\u53E3\u8FD4\u56DE\u975E JSON\uFF1A" + text.slice(0, 200));
    }
    return parsed;
  }
  async welfareCampaigns(force = false, options = {}) {
    const credential = options.credential ?? await this.store.ensure(options.accountId);
    const accountId = credential.id || identityOf(credential);
    const now = this.clockNow();
    const acctCached = this.welfareCacheByAccount.get(accountId);
    if (!force && acctCached && now - acctCached.atMs < WELFARE_CACHE_TTL_MS) {
      this.welfareCache = acctCached;
      return acctCached.value;
    }
    let data;
    try {
      data = await this.welfareRequest(WELFARE_DELIVERY_PATH, "GET", credential, void 0, options.signal);
    } catch (err) {
      if (acctCached?.value) return acctCached.value;
      throw err;
    }
    const code = finiteNumber2(data?.code, 0);
    if (code !== 0 && data?.code !== void 0) {
      const msg = String(data?.message ?? data?.error_msg ?? "code=" + code);
      if (acctCached?.value) return acctCached.value;
      throw new Error("\u83B7\u53D6\u798F\u5229\u6D3B\u52A8\u5931\u8D25\uFF1A" + msg);
    }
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
        status: String(firstDefined(row.status) ?? ""),
        benefitAmount: finiteNumber2(firstDefined(row.benefitAmount, row.benefit_amount)),
        benefitUnit: String(firstDefined(row.benefitUnit, row.benefit_unit) ?? "")
      };
    }).filter((row) => row.id);
    const entry = { atMs: now, value: mapped };
    this.welfareCacheByAccount.set(accountId, entry);
    this.welfareCache = entry;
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
  async claim(campaignId, options = {}) {
    const id = String(campaignId ?? "");
    if (!id) return "NotEligible";
    const credential = options.credential ?? await this.store.ensure(options.accountId);
    const now = this.clockNow();
    const dayKey = String(Math.floor((now + WELFARE_DAY_OFFSET_MS) / 864e5));
    const ledger = readJson(ledgerPath(), { version: WELFARE_LEDGER_VERSION, day: dayKey, attempts: {}, lastAttemptMs: 0, accepted: false, campaigns: {} });
    if (ledger.version !== WELFARE_LEDGER_VERSION || Number(ledger.day) > Number(dayKey)) {
      throw new Error("CodeArts \u798F\u5229\u53F0\u8D26\u7248\u672C\u65E0\u6548\uFF0C\u672A\u63D0\u4EA4\u9886\u53D6");
    }
    ledger.attempts ??= {};
    ledger.campaigns ??= {};
    const attempt = ledger.attempts[dayKey] ?? { count: 0, lastAt: 0 };
    if (finiteNumber2(attempt.count) >= WELFARE_MAX_ATTEMPTS || !options.ignoreMinGap && now - finiteNumber2(attempt.lastAt) < WELFARE_MIN_GAP_MS) {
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
    let claimJson;
    try {
      claimJson = await this.welfareRequest(WELFARE_CLAIM_PATH, "POST", credential, {
        campaignId: Number(id) || id,
        idempotentKey,
        channel: "IDE"
      });
    } catch (err) {
      const outcome = "Failed: " + safeErrorMessage(err);
      ledger.lastOutcome = outcome;
      atomicWrite(ledgerPath(), ledger);
      return outcome;
    }
    const claimCode = finiteNumber2(claimJson?.code, 0);
    if (claimCode !== 0 && claimJson?.code !== void 0) {
      const outcome = describeWelfareError(claimCode, claimJson?.message);
      ledger.lastOutcome = outcome;
      if (outcome === "AlreadyClaimed") ledger.accepted = true;
      atomicWrite(ledgerPath(), ledger);
      return outcome;
    }
    ledger.campaigns[idempotentKey].claimed = true;
    atomicWrite(ledgerPath(), ledger);
    let confirmJson;
    try {
      confirmJson = await this.welfareRequest(WELFARE_CONFIRM_PATH, "POST", credential, {
        campaignId: Number(id) || id
      });
    } catch (err) {
      const outcome = "Failed: " + safeErrorMessage(err);
      ledger.lastOutcome = outcome;
      atomicWrite(ledgerPath(), ledger);
      return outcome;
    }
    const confirmCode = finiteNumber2(confirmJson?.code, 0);
    if (confirmCode !== 0 && confirmJson?.code !== void 0) {
      const outcome = describeWelfareError(confirmCode, confirmJson?.message);
      ledger.lastOutcome = outcome;
      atomicWrite(ledgerPath(), ledger);
      return outcome;
    }
    ledger.campaigns[idempotentKey].confirmed = true;
    atomicWrite(ledgerPath(), ledger);
    const after = await this.welfareCampaigns(true, { credential }).catch(() => []);
    const row = after.find((item) => item.id === id);
    if (row && (row.claimable || !["CONFIRMED", "CONSUMED"].includes(row.status))) {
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
import { randomBytes as randomBytes3 } from "node:crypto";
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
  poolRotationStrategy: Schema.string().default("priority").description("Multi-account rotation strategy: priority or round-robin").volatile(),
  poolPrioritizeExpiring: Schema.boolean().default(false).description("Prioritize accounts whose credits expire soonest").volatile(),
  poolOrder: Schema.array(Schema.string()).default([]).description("Explicit account priority order in pool").volatile(),
  poolExcludedIds: Schema.array(Schema.string()).default([]).description("Account IDs excluded from automatic pool rotation").volatile(),
  autoClaim: Schema.boolean().default(false).description("Automatically claim available welfare campaigns in the background").volatile(),
  keepAliveDaemon: Schema.boolean().default(false).description("Run a detached keeper process that renews refresh_token while DSH is closed").volatile(),
  sessionOpenCapability: Schema.string().default("").description("Optional host capability name used to open a CodeArts session").volatile(),
  sessionCloseCapability: Schema.string().default("").description("Optional host capability name used to close a CodeArts session").volatile(),
  credentialRefreshCapability: Schema.string().default("").description("Optional host capability name used to refresh CodeArts credentials").volatile(),
  shimToken: Schema.string().default("").description("Bearer token required by the loopback OpenAI-compatible shim").volatile(),
  visibleModelIds: Schema.array(Schema.string()).default([]).description("Explicit list of visible CodeArts model IDs").volatile(),
  modelOrder: Schema.array(Schema.string()).default([]).description("Explicit display order of CodeArts model IDs").volatile(),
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
    poolRotationStrategy: cfg.poolRotationStrategy === "round-robin" ? "round-robin" : "priority",
    poolPrioritizeExpiring: cfg.poolPrioritizeExpiring === true,
    poolOrder: Array.isArray(cfg.poolOrder) ? cfg.poolOrder.map(String).filter(Boolean) : [],
    poolExcludedIds: Array.isArray(cfg.poolExcludedIds) ? cfg.poolExcludedIds.map(String).filter(Boolean) : [],
    autoClaim: cfg.autoClaim === true,
    keepAliveDaemon: cfg.keepAliveDaemon === true,
    baseUrl: String(cfg.baseUrl || BASE_URL).replace(/\$/, ""),
    apiBase: String(cfg.apiBase || RESOURCE_URL).replace(/\$/, ""),
    sessionOpenCapability: String(cfg.sessionOpenCapability || ""),
    sessionCloseCapability: String(cfg.sessionCloseCapability || ""),
    credentialRefreshCapability: String(cfg.credentialRefreshCapability || ""),
    shimTokenConfigured: Boolean(cfg.shimToken || process.env.DSH_CODEARTS_SHIM_TOKEN),
    modelOrder: Array.isArray(cfg.modelOrder) ? cfg.modelOrder.map(String).filter(Boolean) : [],
    imageModelIds: Array.isArray(cfg.imageModelIds) ? cfg.imageModelIds.map(String) : [],
    defaultEfforts,
    contextOverrides
  };
}
function toPublicModels(rawModels, caps) {
  const imageIds = caps.imageModelIds;
  return sortModelsByOrder(rawModels, caps.modelOrder).map((model) => {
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
  const usageLedger = new CodeArtsUsageLedger();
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
      modelOrder: Array.isArray(live.modelOrder) ? live.modelOrder.map(String).filter(Boolean) : [],
      imageModelIds: Array.isArray(live.imageModelIds) ? live.imageModelIds.map(String) : [],
      imageSelectionExplicit: live.imageSelectionExplicit === true,
      defaultEfforts: capabilitiesFromConfig(live).defaultEfforts,
      contextOverrides: capabilitiesFromConfig(live).contextOverrides,
      poolFailoverEnabled: live.poolFailoverEnabled === true,
      poolRotationStrategy: live.poolRotationStrategy === "round-robin" ? "round-robin" : "priority",
      poolPrioritizeExpiring: live.poolPrioritizeExpiring === true,
      poolOrder: Array.isArray(live.poolOrder) ? live.poolOrder.map(String).filter(Boolean) : [],
      poolExcludedIds: Array.isArray(live.poolExcludedIds) ? live.poolExcludedIds.map(String).filter(Boolean) : []
    };
  };
  const pendingOAuth = /* @__PURE__ */ new Map();
  const pruneOAuthState = () => {
    const now = Date.now();
    for (const [key, value] of pendingOAuth.entries()) {
      if (now - value.createdAt > OAUTH_STATE_TTL_MS) pendingOAuth.delete(key);
    }
  };
  const pool = new CodeArtsPool({
    store,
    client,
    getPoolConfig: () => getPreferences(),
    clockNow: () => Date.now(),
    log: logInfo
  });
  const adapter = new CodeArtsAdapter(client, {
    stripHarnessIdentity: config.stripHarnessIdentity,
    getPreferences,
    usageLedger,
    pool
  });
  const disposers = [];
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
  const refreshCatalogBackground = () => {
    if (!store.get()) return;
    void client.refreshModels().then(() => {
      adapter.setModels(client.models);
      refreshModelDiscovery();
    }).catch((error) => {
      recordFailure(error);
    });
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
  const backfillIdentity = async (credentialOrId) => {
    try {
      const acc = typeof credentialOrId === "string" ? store.findAccount(credentialOrId) : credentialOrId;
      if (!acc?.accessKeyId || !acc?.secretAccessKey) return;
      const info = await client.fetchCurrentUser(acc);
      if (info) store.updateAccountIdentity(acc.id || identityOf(acc), info);
    } catch {
    }
  };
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
    pool.resetRuntime(saved.identity);
    try {
      await backfillIdentity(saved.identity);
    } catch {
    }
    try {
      await client.refreshModels(true);
      adapter.setModels(client.models);
    } catch {
    }
    refreshModelDiscovery();
    logInfo("oauth credential saved:", saved.identity);
    return saved;
  };
  let keepAliveTimer;
  let keepAliveRunning = false;
  const runAutoClaimSweep = async () => {
    const live = readLiveConfig();
    if (live.autoClaim !== true) return;
    const summary = client.welfareLedgerSummary();
    const now = Date.now();
    if (summary.todayAttempts >= summary.maxAttempts) return;
    if (summary.nextEligibleAtMs && now < summary.nextEligibleAtMs) return;
    const campaigns = await client.welfareCampaigns(true);
    const target = campaigns.find((item) => item.claimable);
    if (!target) return;
    const outcome = await client.claim(target.id);
    logInfo("auto claim outcome:", target.campaignId, outcome);
    if (outcome === "Confirmed") client.clearUsageCache();
  };
  const keepAliveLoop = async () => {
    if (keepAliveRunning) return;
    keepAliveRunning = true;
    try {
      const live = readLiveConfig();
      if (!store.get()) return;
      const keeper = readKeeperStatus(live.keepAliveDaemon === true);
      const results = await store.reviveAndMaintainAll({ skipStsRefresh: keeper.alive });
      const failed = results.filter((r) => !r.ok);
      if (failed.length) recordFailure("keepalive: " + failed.map((r) => (r.id || "") + " " + (r.error || "")).join(" | ").slice(0, 400));
      const refreshed = results.filter((r) => r.ok && r.action === "refreshed");
      if (refreshed.length) {
        for (const item of refreshed) pool.resetRuntime(item.id);
        logInfo("keepalive refreshed accounts:", refreshed.map((r) => r.id).join(","));
      }
      try {
        await runAutoClaimSweep();
      } catch (error) {
        recordFailure(error);
      }
    } catch (error) {
      recordFailure(error);
    } finally {
      keepAliveRunning = false;
    }
  };
  const scheduleKeepAlive = () => {
    if (keepAliveTimer) return;
    keepAliveTimer = setTimeout(() => {
      keepAliveTimer = void 0;
      void keepAliveLoop().finally(() => scheduleKeepAlive());
    }, KEEP_ALIVE_INTERVAL_MS);
    keepAliveTimer.unref?.();
  };
  const setKeepAlive = async (enabled) => {
    await writeConfigPatch({ keepAliveDaemon: Boolean(enabled) });
    if (enabled) {
      const outcome = spawnKeeper();
      if (!outcome.ok) recordFailure("keeper spawn failed: " + (outcome.reason || "unknown"));
      else logInfo("keeper spawned pid:", outcome.pid);
    } else {
      stopKeeper();
      logInfo("keeper stopped");
    }
    scheduleKeepAlive();
    return readKeeperStatus(enabled);
  };
  let detailInflight = null;
  const runDetailFetch = (force) => {
    if (detailInflight) return detailInflight;
    detailInflight = Promise.allSettled([
      client.usageForAllAccounts(force).then((res) => {
        for (const acc of store.accounts) {
          const id = acc.id || identityOf(acc);
          const cached = client.getCachedUsage(id);
          if (cached?.credits) pool.syncUsage(id, cached.credits);
        }
        return res;
      }),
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
  let pendingKeeperToggle;
  const buildSnapshot = async (options = {}) => {
    const startedAtMs = Date.now();
    const live = readLiveConfig();
    const caps = capabilitiesFromConfig(live);
    const active = store.get();
    const activeId = active ? active.id || identityOf(active) : void 0;
    let credits;
    let creditsError;
    let creditsSummary;
    let campaigns = [];
    let campaignsError;
    if (active) {
      let totalAvailable = 0;
      let loadedCount = 0;
      let totalQuota = 0;
      let totalUsed = 0;
      let totalExpiring7d = 0;
      let nearestExpireAtMs;
      let nearestAccountId;
      let nearestAccountName;
      let nearestBatchAmount;
      let scheduleNearestExpireAtMs;
      let scheduleNearestAccountId;
      let scheduleNearestAccountName;
      let scheduleNearestBatchAmount;
      for (const acc of store.accounts) {
        const id = acc.id || identityOf(acc);
        const cached = client.getCachedUsage(id)?.credits;
        if (!cached) continue;
        loadedCount += 1;
        const avail = Number(cached.available) || 0;
        totalAvailable += avail;
        if (Number.isFinite(cached.totalCredit)) totalQuota += Number(cached.totalCredit) || 0;
        if (Number.isFinite(cached.usedCredit)) totalUsed += Number(cached.usedCredit) || 0;
        totalExpiring7d += Number(cached.expiring7dAmount) || 0;
        const estBoth = Boolean(cached.batches?.[0]?.estimated);
        const candidate = Number(cached.nearestExpireAt);
        const batchAmt = Number(cached.nearestBatchAmount ?? cached.expiring7dAmount ?? 0);
        if (avail > 0 && Number.isFinite(candidate) && candidate > 0) {
          if (nearestExpireAtMs === void 0 || candidate < nearestExpireAtMs - (estBoth ? 1e4 : 0) || Math.abs(candidate - nearestExpireAtMs) <= (estBoth ? 1e4 : 0) && batchAmt > (nearestBatchAmount ?? 0)) {
            nearestExpireAtMs = candidate;
            nearestAccountId = id;
            nearestAccountName = displayNameOf(acc);
            nearestBatchAmount = batchAmt;
          }
        }
        const schedCandidate = Number(cached.scheduleExpireAt ?? cached.nearestExpireAt);
        const schedAmt = Number(cached.nearestBatchAmount ?? cached.expiring7dAmount ?? cached.available ?? 0);
        if (avail > 0 && Number.isFinite(schedCandidate) && schedCandidate > 0) {
          if (scheduleNearestExpireAtMs === void 0 || schedCandidate < scheduleNearestExpireAtMs - (estBoth ? 1e4 : 0) || Math.abs(schedCandidate - scheduleNearestExpireAtMs) <= (estBoth ? 1e4 : 0) && schedAmt > (scheduleNearestBatchAmount ?? 0)) {
            scheduleNearestExpireAtMs = schedCandidate;
            scheduleNearestAccountId = id;
            scheduleNearestAccountName = displayNameOf(acc);
            scheduleNearestBatchAmount = schedAmt;
          }
        }
      }
      if (loadedCount > 0) {
        creditsSummary = {
          totalAvailable,
          totalQuota,
          totalUsed,
          totalExpiring7d,
          ...nearestExpireAtMs !== void 0 ? { nearestExpireAt: nearestExpireAtMs } : { nearestExpireAt: null },
          ...nearestAccountId ? { nearestAccountId, nearestAccountName } : {},
          ...nearestBatchAmount !== void 0 && nearestBatchAmount > 0 ? { nearestBatchAmount } : {},
          ...scheduleNearestExpireAtMs !== void 0 ? { scheduleNearestExpireAt: scheduleNearestExpireAtMs } : { scheduleNearestExpireAt: null },
          ...scheduleNearestAccountId ? { scheduleNearestAccountId, scheduleNearestAccountName } : {},
          ...scheduleNearestBatchAmount !== void 0 && scheduleNearestBatchAmount > 0 ? { scheduleNearestBatchAmount } : {},
          accountCount: store.accounts.length,
          loadedCount
        };
      }
      if (options.detail || options.refresh) {
        const [usageResult, modelsResult, welfareResult] = await runDetailFetch(Boolean(options.refresh));
        if (usageResult.status === "fulfilled") {
          credits = usageResult.value.activeCredits;
          creditsError = usageResult.value.activeError;
          creditsSummary = usageResult.value.summary;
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
    const accountsWithUsage = store.listAccounts().map((acc) => {
      const cached = client.getCachedUsage(acc.id);
      if (cached?.credits) pool.syncUsage(acc.id, cached.credits);
      return {
        ...acc,
        ...acc.current && credits ? { credits } : cached?.credits ? { credits: cached.credits } : {},
        ...acc.current && creditsError ? { creditsError } : cached?.error ? { creditsError: cached.error } : {}
      };
    });
    const accounts = pool.describeAccounts(accountsWithUsage, caps);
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
      ...creditsSummary ? { creditsSummary } : {},
      ...options.detail ? { usageLedger: usageLedger.summary() } : {},
      keeper: readKeeperStatus(live.keepAliveDaemon === true),
      pool: pool.summary(caps),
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
        [ROUTE_PREFIX + "/credential/refresh", jsonHandler(async (req) => {
          const body = await readBody(req).catch(() => ({}));
          const targetId = String(body.accountId || "") || void 0;
          const refreshed = await store.refresh(targetId);
          client.clearUsageCache(refreshed.identity);
          pool.resetRuntime(refreshed.identity);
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
          pool.resetRuntime(saved.identity);
          try {
            await backfillIdentity(saved.identity);
          } catch {
          }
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
          const ticketId = randomBytes3(32).toString("hex");
          const state = randomBytes3(12).toString("hex");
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
          const ticketId = randomBytes3(32).toString("hex");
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
          pool.resetRuntime(saved.identity);
          try {
            await backfillIdentity(saved.identity);
          } catch {
          }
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
          pool.resetRuntime(targetId);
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
          if (Array.isArray(body.modelOrder)) {
            patch.modelOrder = body.modelOrder.map(String).filter(Boolean);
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
        [ROUTE_PREFIX + "/usage", jsonHandler(async () => {
          const result = await client.usageForAllAccounts(true);
          return { credits: result.activeCredits, summary: result.summary, error: result.activeError };
        })],
        [ROUTE_PREFIX + "/usage/ledger", jsonHandler(() => usageLedger.summary())],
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
          return { ok: ["Confirmed", "AlreadyClaimed"].includes(outcome), outcome, snapshot: await buildSnapshot({ detail: true, refresh: true }) };
        })],
        [ROUTE_PREFIX + "/welfare/claim-all", jsonHandler(async () => {
          const list = await client.welfareCampaigns(true);
          const targets = list.filter((item) => item.claimable);
          if (targets.length === 0) {
            return { ok: true, attempted: 0, outcomes: [], snapshot: await buildSnapshot({ detail: true }) };
          }
          const outcomes = [];
          for (const item of targets) {
            const outcome = await client.claim(item.id);
            outcomes.push({ campaignId: item.id, title: item.title, outcome });
            if (outcome === "Confirmed") client.clearUsageCache();
          }
          logInfo("welfare claim-all:", outcomes.map((o) => o.outcome).join(","));
          return { ok: true, attempted: targets.length, outcomes, snapshot: await buildSnapshot({ detail: true, refresh: true }) };
        })],
        [ROUTE_PREFIX + "/pool/save", jsonHandler(async (req) => {
          const body = await readBody(req);
          const patch = {};
          if (typeof body.poolFailoverEnabled === "boolean") patch.poolFailoverEnabled = body.poolFailoverEnabled;
          if (typeof body.poolPrioritizeExpiring === "boolean") patch.poolPrioritizeExpiring = body.poolPrioritizeExpiring;
          if (body.poolRotationStrategy === "round-robin" || body.poolRotationStrategy === "priority") {
            patch.poolRotationStrategy = body.poolRotationStrategy;
          }
          if (Array.isArray(body.poolOrder)) {
            patch.poolOrder = body.poolOrder.map(String).filter(Boolean);
          }
          if (Array.isArray(body.poolExcludedIds)) {
            patch.poolExcludedIds = body.poolExcludedIds.map(String).filter(Boolean);
          }
          await writeConfigPatch(patch);
          logInfo("pool config saved");
          return { ok: true, snapshot: await buildSnapshot({ detail: true }) };
        })],
        [ROUTE_PREFIX + "/pool/sweep", jsonHandler(async (req) => {
          const body = await readBody(req).catch(() => ({}));
          const result = await pool.sweep({ resetTransient: Boolean(body.resetTransient) });
          return { ok: true, ...result, snapshot: await buildSnapshot({ detail: true }) };
        })],
        [ROUTE_PREFIX + "/pool/reset", jsonHandler(async (req) => {
          const body = await readBody(req).catch(() => ({}));
          const accountId = body.accountId ? String(body.accountId) : void 0;
          pool.resetRuntime(accountId);
          logInfo("pool runtime reset:", accountId || "all");
          return { ok: true, snapshot: await buildSnapshot({ detail: true }) };
        })],
        [ROUTE_PREFIX + "/keeper/toggle", jsonHandler(async (req) => {
          const body = await readBody(req);
          const keeper = await setKeepAlive(Boolean(body.enabled));
          return { ok: true, keeper, snapshot: await buildSnapshot({ detail: true }) };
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
          if (typeof body.poolPrioritizeExpiring === "boolean") patch.poolPrioritizeExpiring = body.poolPrioritizeExpiring;
          if (body.poolRotationStrategy === "round-robin" || body.poolRotationStrategy === "priority") {
            patch.poolRotationStrategy = body.poolRotationStrategy;
          }
          if (typeof body.autoClaim === "boolean") patch.autoClaim = body.autoClaim;
          if (typeof body.keepAliveDaemon === "boolean") {
            patch.keepAliveDaemon = body.keepAliveDaemon;
            pendingKeeperToggle = body.keepAliveDaemon;
          }
          if (typeof body.baseUrl === "string" && body.baseUrl.trim()) patch.baseUrl = body.baseUrl.trim().replace(/\$/, "");
          if (typeof body.apiBase === "string" && body.apiBase.trim()) patch.apiBase = body.apiBase.trim().replace(/\$/, "");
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
          if (pendingKeeperToggle !== void 0) {
            const enabled = pendingKeeperToggle;
            pendingKeeperToggle = void 0;
            await setKeepAlive(enabled);
            logInfo("keep-alive daemon " + (enabled ? "enabled" : "disabled") + " via capabilities/save");
          }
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
  scheduleKeepAlive();
  ctx.effect?.(() => () => {
    for (const dispose of disposers.splice(0)) disposeHandle(dispose);
    if (globalThis.__codeartsHostCredentialRefresh) delete globalThis.__codeartsHostCredentialRefresh;
    if (keepAliveTimer) clearTimeout(keepAliveTimer);
    usageLedger.flush();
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
      if (keepAliveTimer) clearTimeout(keepAliveTimer);
      usageLedger.flush();
    });
  }
  return;
}
export {
  CodeArtsAdapter,
  CodeArtsCredentialStore,
  CodeArtsPool,
  CodeArtsUpstreamClient,
  CodeArtsUsageLedger,
  Config,
  REASONING_EFFORTS,
  REASONING_EFFORT_IDS,
  REASONING_EFFORT_LABELS,
  apply,
  buildAuthorizeUrl,
  buildUpstreamPayload,
  canonicalQueryOf,
  canonicalUriOf,
  classifyPoolFailure,
  createDpopProof,
  credentialCanRefresh,
  deriveSessionId,
  exchangeAuthorizationCode,
  extractCodeFromCallback,
  generateDpopKeyPair,
  generatePkcePair,
  hasDpopPrivateKey,
  hostIsLoopback,
  inject,
  name,
  normalizeCookieSession,
  normalizeCredential,
  normalizeDpopKeyPair,
  normalizeEffortId,
  originIsLoopback,
  parseCookieExport,
  pidAlive,
  readKeeperStatus,
  redactCredential,
  refreshWithDpop,
  resolveDpopMaterial,
  safeErrorMessage,
  signRequest,
  sortModelsByOrder,
  spawnKeeper,
  stopKeeper,
  tokenToCredential,
  withRefreshLock
};
