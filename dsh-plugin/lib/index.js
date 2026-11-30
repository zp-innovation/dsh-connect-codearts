// C:/Users/Administrator/.dsh/profiles/desktop/node_modules/@deepseek-ai/cosmokit/lib/index.js
function isNullable(value) {
  return value === null || value === void 0;
}
function isPlainObject(data) {
  return data && typeof data === "object" && !Array.isArray(data);
}
function filterKeys(object, filter) {
  return Object.fromEntries(Object.entries(object).filter(([key2, value]) => filter(key2, value)));
}
function mapValues(object, transform) {
  return Object.fromEntries(Object.entries(object).map(([key2, value]) => [key2, transform(value, key2)]));
}
function pick(source, keys, forced) {
  if (!keys) return { ...source };
  const result = {};
  for (const key2 of keys) if (forced || source[key2] !== void 0) result[key2] = source[key2];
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
    return Object.freeze(Object.fromEntries(Object.entries(value).map(([key2, item]) => [key2, snapshot(item, ancestors)])));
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
  for (const key2 of Reflect.ownKeys(source)) {
    const descriptor = { ...Reflect.getOwnPropertyDescriptor(source, key2) };
    if ("value" in descriptor) descriptor.value = Reflect.apply(clone, null, [descriptor.value, refs]);
    Reflect.defineProperty(result, key2, descriptor);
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
      }).every((key2) => compare(a2[key2], b2[key2])));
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
    for (const key2 in refs) {
      const options2 = refs[key2];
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
Schema.prototype.set = function set(key2, value) {
  this.dict[key2] = value;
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
  return filterKeys(data ?? {}, (key2) => !key2.startsWith("$"));
}
Schema.prototype.i18n = function i18n(messages) {
  const schema = Schema(this);
  const desc = mergeDesc(schema.meta.description, messages);
  if (Object.keys(desc).length) schema.meta.description = desc;
  if (schema.dict) schema.dict = mapValues(schema.dict, (inner, key2) => {
    return inner.i18n(mapValues(messages, (data) => getInner(data)?.[key2] ?? data?.[key2]));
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
Schema.prototype.extra = function extra(key2, value) {
  const schema = Schema(this);
  schema.meta = {
    ...schema.meta,
    [key2]: value
  };
  return schema;
};
for (const key2 of [
  "required",
  "disabled",
  "collapse",
  "hidden",
  "loose"
]) Object.assign(Schema.prototype, { [key2](value = true) {
  const schema = Schema(this);
  schema.meta = {
    ...schema.meta,
    [key2]: value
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
    for (const key2 in value) {
      const item = (this.type === "object" ? this.dict[key2] : this.inner)?.simplify(value[key2]);
      if (this.type === "dict" || !isNullable(item)) result[key2] = item;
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
for (const key2 of [
  "default",
  "link",
  "comment",
  "description",
  "max",
  "min",
  "step"
]) Object.assign(Schema.prototype, { [key2](value) {
  const schema = Schema(this);
  schema.meta = {
    ...schema.meta,
    [key2]: value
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
  if (schema.dict) for (const [key2, child] of Object.entries(schema.dict)) validateVolatileSchema(child, [...path, key2], nested, seen);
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
    for (const key2 in bits) if (data & bits[key2]) keys.push(key2);
  } else if (Array.isArray(data)) {
    keys = data;
    for (const key2 of keys) {
      if (typeof key2 !== "string") throw new ValidationError(`expected string but got ${key2}`, options);
      if (key2 in bits) value |= bits[key2];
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
function property(data, key2, schema, options) {
  try {
    const [value, adapted] = Schema.resolve(data[key2], schema, {
      ...options,
      path: [...options.path || [], key2]
    });
    if (adapted !== void 0) data[key2] = adapted;
    return value;
  } catch (e) {
    if (!options?.autofix) throw e;
    delete data[key2];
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
  for (const key2 in data) {
    let rKey;
    try {
      rKey = Schema.resolve(key2, sKey, options)[0];
    } catch (error) {
      if (strict) continue;
      throw error;
    }
    result[rKey] = property(data, key2, inner, options);
    data[rKey] = data[key2];
    if (key2 !== rKey) delete data[key2];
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
  for (const key2 in data) {
    if (key2 in result) continue;
    result[key2] = data[key2];
  }
}
Schema.extend("object", (data, { dict }, options, strict) => {
  if (!isPlainObject(data)) throw new ValidationError(`expected object but got ${data}`, options);
  const result = {};
  for (const key2 in dict) {
    const value = property(data, key2, dict[key2], options);
    if (!isNullable(value) || key2 in data) result[key2] = value;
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
    keys.forEach((key2, index) => {
      switch (key2) {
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
          for (const key3 in args[index]) {
            if (typeof args[index][key3] !== "number") continue;
            schema.bits[key3] = args[index][key3];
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
          schema[key2] = args[index];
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
  return `{ ${Object.entries(dict).map(([key2, inner]) => {
    return `${key2}${inner.meta.required ? "" : "?"}: ${inner.toString()}`;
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
var WELFARE_DAY_OFFSET_MS = 8 * 60 * 60 * 1e3;
var WELFARE_MIN_GAP_MS = 10 * 60 * 1e3;
var WELFARE_MAX_ATTEMPTS = 6;
var WELFARE_LEDGER_VERSION = 2;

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
    const key2 = eq < 0 ? part : part.slice(0, eq);
    const value = eq < 0 ? "" : part.slice(eq + 1);
    rows.push([pct(decode(key2), URI_UNRESERVED), pct(decode(value), URI_UNRESERVED)]);
  }
  rows.sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0);
  return rows.map(([key2, value]) => key2 + "=" + value).join("&");
}
function sdkDateOf(headers) {
  const found = headers.find(([k]) => k.toLowerCase() === "x-sdk-date");
  if (found && found[1]) return found[1];
  return (/* @__PURE__ */ new Date()).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}
function signRequest(method, url, headers, body, credential, includeHost = false, options = {}) {
  const out = headers.map(([k, v]) => [String(k), String(v)]);
  const upsert = (key2, value) => {
    const i = out.findIndex(([k]) => k.toLowerCase() === key2.toLowerCase());
    if (i >= 0) out[i][1] = value;
    else out.push([key2, value]);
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
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { homedir } from "node:os";
function safeErrorMessage(error) {
  const raw = error instanceof Error ? error.message : String(error ?? "unknown error");
  return raw.replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, "[redacted-jwt]").replace(/(\b(?:token|access_token|refresh_token|accessToken|refreshToken|secretAccessKey|authorization)\s*[:=]\s*)["']?[^\s"',}]+["']?/gi, "$1[redacted]");
}
function stateDir() {
  const base = process.env.DSH_STATE_DIR || process.env.XDG_STATE_HOME || join(homedir(), ".dsh");
  return join(base, "dsh-connect-codearts");
}
function credentialPath() {
  return join(stateDir(), "credential.json");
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
  if (row.domainId || row.userId || row.domain_id || row.user_id) {
    return "codearts-" + String(row.domainId ?? row.domain_id ?? "") + "-" + String(row.userId ?? row.user_id ?? "");
  }
  return "codearts-ak-" + tokenTail(row.accessKeyId ?? row.access_key_id);
}
function redactCredential(credential) {
  if (!credential) return { configured: false };
  return {
    configured: true,
    identity: identityOf(credential),
    name: credential.userName || "",
    tokenTail: tokenTail(credential.accessKeyId),
    expiresAt: credential.expiresAt ?? null,
    hasSecurityToken: Boolean(credential.securityToken),
    hasRefreshToken: Boolean(credential.refreshToken),
    canRefresh: Boolean(credential.refreshToken && credential.oauthContext?.pkcePair?.codeVerifier),
    needsRelogin: Boolean(credential.needsRelogin),
    needsReloginReason: credential.needsReloginReason ?? null
  };
}
var ALIASES = {
  accessKeyId: ["access_key_id", "accesskeyid", "ak", "access key id", "access", "accesskeyid"],
  secretAccessKey: ["secret_access_key", "secretaccesskey", "sk", "secret key", "secret"],
  securityToken: ["security_token", "securitytoken", "sts", "token"],
  refreshToken: ["refresh_token", "refreshtoken"],
  expiresAt: ["expires_at", "expiration", "expiresat"],
  domainId: ["domain_id", "domainid", "domain"],
  userId: ["user_id", "userid"],
  userName: ["user_name", "username"]
};
function normalizedKey(key2) {
  return String(key2 ?? "").toLowerCase().replace(/[\s_-]/g, "");
}
function findAlias(input, aliases) {
  for (const alias of aliases) {
    const normalized = normalizedKey(alias);
    if (input[alias] !== void 0) return input[alias];
    const found = Object.keys(input).find((key2) => normalizedKey(key2) === normalized);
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
function normalizeCredential(input) {
  const row = input && typeof input === "object" ? input : String(input ?? "");
  let source = row;
  if (typeof row === "string") {
    const text = row.trim();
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
  const credential = {
    accessKeyId: String(findAlias(source, ALIASES.accessKeyId) ?? "").trim(),
    secretAccessKey: String(findAlias(source, ALIASES.secretAccessKey) ?? "").trim(),
    securityToken: String(findAlias(source, ALIASES.securityToken) ?? "").trim(),
    refreshToken: String(findAlias(source, ALIASES.refreshToken) ?? "").trim(),
    expiresAt: parseExpiry(findAlias(source, ALIASES.expiresAt)),
    domainId: String(findAlias(source, ALIASES.domainId) ?? "").trim(),
    userId: String(findAlias(source, ALIASES.userId) ?? "").trim(),
    userName: String(findAlias(source, ALIASES.userName) ?? "").trim(),
    loginType: String(source.loginType ?? source.login_type ?? ""),
    oauthContext: source.oauthContext ?? source.oauth_context ?? null,
    needsRelogin: false,
    needsReloginReason: null,
    updatedAt: Date.now()
  };
  for (const key2 of ["accessKeyId", "secretAccessKey", "securityToken"]) {
    if (credential[key2].length > MAX_TOKEN_LENGTH) throw new Error("CodeArts \u51ED\u636E\u5B57\u6BB5\u8D85\u8FC7 " + MAX_TOKEN_LENGTH + " \u5B57\u7B26");
  }
  if (!credential.accessKeyId || !credential.secretAccessKey) {
    throw new Error("Access Key ID and Secret Access Key are required");
  }
  return credential;
}
var CodeArtsCredentialStore = class {
  constructor() {
    this.current = readJson(credentialPath(), null);
  }
  get() {
    return this.current;
  }
  set(input) {
    const credential = normalizeCredential(input);
    atomicWrite(credentialPath(), credential);
    this.current = credential;
    return redactCredential(credential);
  }
  canRefresh() {
    const credential = this.get();
    return Boolean(credential?.refreshToken && credential?.oauthContext?.pkcePair?.codeVerifier);
  }
  needsRefresh(leadMs = 15 * 60 * 1e3, at = Date.now()) {
    const credential = this.get();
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
    if (this.needsRefresh()) {
      await this.refresh();
      credential = this.get();
    }
    return credential;
  }
  async refresh() {
    const credential = this.get();
    if (!credential) throw new Error("CodeArts \u8D26\u53F7\u7F3A\u5C11\u53EF\u7528\u7684\u4E34\u65F6\u51ED\u636E\uFF0C\u8BF7\u91CD\u65B0\u767B\u5F55");
    const relogin = () => {
      credential.needsRelogin = true;
      credential.needsReloginReason = "CodeArts \u51ED\u636E\u7F3A\u5C11 refresh token \u6216 OAuth \u4E0A\u4E0B\u6587\uFF08PKCE/DPoP\uFF09\uFF0C\u65E0\u6CD5\u7EED\u671F\uFF0C\u8BF7\u91CD\u65B0\u767B\u5F55";
      atomicWrite(credentialPath(), credential);
      this.current = credential;
      throw new Error(credential.needsReloginReason);
    };
    if (!this.canRefresh()) relogin();
    if (typeof globalThis.__codeartsHostCredentialRefresh !== "function") relogin();
    const before = JSON.stringify(credential);
    let next;
    try {
      next = await globalThis.__codeartsHostCredentialRefresh({});
    } catch {
      relogin();
    }
    const token = typeof next === "string" ? next : next?.accessKeyId || next?.securityToken;
    if (typeof token !== "string" || token.length === 0) {
      throw new Error("CodeArts \u6362\u8BC1\u6CA1\u6709\u8FD4\u56DE\u65B0\u7684 access key");
    }
    if (typeof next === "object" && next !== null) {
      merged: {
        for (const key2 of ["accessKeyId", "secretAccessKey", "securityToken", "expiresAt", "domainId", "userId", "userName", "refreshToken"]) {
          if (next[key2] !== void 0) credential[key2] = next[key2];
        }
      }
    }
    credential.securityToken = token;
    if (!credential.expiresAt || credential.expiresAt < Date.now()) credential.expiresAt = Date.now() + 60 * 60 * 1e3;
    credential.updatedAt = Date.now();
    credential.needsRelogin = false;
    credential.needsReloginReason = null;
    if (JSON.stringify(credential) === before && token === credential.accessKeyId) {
    }
    atomicWrite(credentialPath(), credential);
    this.current = credential;
    return redactCredential(credential);
  }
  view() {
    return redactCredential(this.get());
  }
};

// src/adapter.ts
function reasoningIsOff(value) {
  return value === "off" || value === "none";
}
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
function shortenToolName(name2) {
  const raw = String(name2 ?? "tool");
  return raw.length > 64 ? "t_" + sha256Hex(raw).slice(0, 16) : raw;
}
function buildUpstreamPayload(request, modelInfo) {
  const body = { ...request ?? {} };
  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    throw new Error("CodeArts chat requires messages");
  }
  body.model = String(body.model ?? "").trim();
  if (!body.model) throw new Error("CodeArts chat requires a model id");
  body.messages = stripThinking(body.messages);
  const off = reasoningIsOff(body.reasoning_effort) || reasoningIsOff(body.reasoningEffort) || reasoningIsOff(body.effort) || body.enable_thinking === false;
  if (off) {
    delete body.reasoning_effort;
    delete body.reasoningEffort;
    delete body.effort;
    delete body.enable_thinking;
  }
  delete body.thinking_off;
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
    return this.client.models.filter((model) => model.display_enabled !== false).map((model) => ({
      id: model.id,
      name: model.name,
      provider: PROVIDER,
      description: model.description,
      contextWindow: model.contextWindow,
      maxOutputTokens: model.maxOutputTokens,
      supportsImages: model.supportsImages,
      supportsToolCall: model.supportsToolCall,
      benefit: model.benefit,
      credits: model.credits
    }));
  }
  async resolveModel(provider, model) {
    if (typeof model !== "string" || model === "") throw new Error("model_not_found");
    const exact = this.client.models.find((row) => row.id === model);
    const found = exact ?? this.client.models.find((row) => row.id.toLowerCase() === model.toLowerCase());
    if (!found) throw new Error("model_not_found");
    return { provider, id: found.id, name: found.name, ...found };
  }
  async prepareCall(provider, model, signal) {
    const resolved = await this.resolveModel(provider, model, signal);
    return { model: resolved, stream: (options) => this.stream({ ...options, model: resolved.id }) };
  }
  async *stream(options) {
    const resolved = await this.resolveModel(PROVIDER, options.model);
    const payload = buildUpstreamPayload(options, resolved);
    const credential = await this.client.store.ensure();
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
    const sessionId = await this.client.openSession();
    if (!sessionId) {
      await this.client.closeSession();
      throw new Error("CodeArts \u4F1A\u8BDD\u69FD\u5F00\u542F\u5931\u8D25\uFF08\u5BBF\u4E3B\u672A\u8FD4\u56DE\u4F1A\u8BDD id\uFF09");
    }
    headers.push(["User-Session-Id", sessionId]);
    const body = JSON.stringify(payload);
    if (Buffer.byteLength(body, "utf8") > MAX_REQUEST_BYTES) {
      await this.client.closeSession();
      throw new Error("CodeArts \u5BF9\u8BDD\u8BF7\u6C42\u8D85\u8FC7 6 MiB");
    }
    const signed = signRequest("POST", endpoint, headers, body, credential, false);
    const outgoingHeaders = new Headers(Object.fromEntries(signed));
    if (this.options.stripHarnessIdentity === false) outgoingHeaders.set("user-agent", options.headers?.["user-agent"] ?? options.headers?.["User-Agent"] ?? "CodeArts-DSH/" + PLUGIN_VERSION);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), STREAM_IDLE_TIMEOUT_MS);
    let response;
    try {
      response = await fetch(endpoint, {
        method: "POST",
        headers: outgoingHeaders,
        body,
        signal: controller.signal
      });
      if (!response.ok) {
        const text = safeErrorMessage(new Error(await response.text())).slice(0, 8192);
        throw new Error("CodeArts \u5BF9\u8BDD\u63A5\u53E3\u8FD4\u56DE HTTP " + response.status + "\uFF1A" + text);
      }
      if (/text\/html/i.test(response.headers.get("content-type") ?? "")) throw new Error("CodeArts \u4E0A\u6E38\u8FD4\u56DE\u4E86 HTML \u9875\u9762");
      if (!response.body) throw new Error("CodeArts \u5BF9\u8BDD\u63A5\u53E3\u6CA1\u6709\u8FD4\u56DE\u6D41\u5F0F\u54CD\u5E94");
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let sawContent = false;
      let sawDone = false;
      let metadataEvents = 0;
      let metadataBytes = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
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
      await this.client.closeSession();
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
function parseDateMs(value) {
  if (value === void 0 || value === null || value === "") return void 0;
  if (typeof value === "number" && Number.isFinite(value)) return value < 1e12 ? value * 1e3 : value;
  const raw = String(value).trim();
  const numeric = Number(raw);
  if (Number.isFinite(numeric)) return numeric < 1e12 ? numeric * 1e3 : numeric;
  let normalized = raw.replace(" ", "T");
  if (!/[zZ]|[+-]\d\d:?\d\d$/.test(normalized)) normalized += "+08:00";
  const parsed = Date.parse(normalized);
  return Number.isFinite(parsed) ? parsed : void 0;
}
function validExpiry(value) {
  const now = Date.now();
  return typeof value === "number" && value > now && value <= now + CREDIT_WINDOW_MS;
}
function compact(value) {
  const number = finiteNumber2(value);
  if (!Number.isFinite(number) || number === 0) return "0";
  if (Math.abs(number) >= 1e4) return (number / 1e4).toFixed(1).replace(/\.0$/, "") + " \u4E07";
  return String(number);
}
function displayEnabled(row) {
  return row?.display_enabled !== false && row?.displayEnabled !== false;
}
function parseCredits(row) {
  const credits = asArray(row?.credit ?? row?.credits);
  const active = credits.find((item) => String(item?.status ?? "") === "0" && Number(item?.input_from ?? -1) === 0) ?? credits.find((item) => String(item?.status ?? "") === "0");
  return String(firstDefined(active?.ratio_display, active?.ratioDisplay, "") ?? "");
}
function modelRow(raw, source, benefit = false) {
  const id = String(firstDefined(raw?.model_parameters?.model_id, raw?.model_parameters?.model_alias, raw?.model_id, raw?.modelId, raw?.model, raw?.id, raw?.agent_id, raw?.original_id) ?? "").trim();
  if (!id) return null;
  const name2 = String(firstDefined(raw?.model_parameters?.model_alias, raw?.model_name, raw?.name, raw?.title, raw?.description, id) ?? id);
  const contextWindow = finiteNumber2(firstDefined(raw?.context_window, raw?.contextWindow, raw?.context_length), 0);
  const maxOutputTokens = Math.min(finiteNumber2(firstDefined(raw?.max_tokens, raw?.maxTokens, raw?.max_output_tokens), 0), 65536);
  return {
    id,
    name: name2,
    providerModel: String(firstDefined(raw?.model_parameters?.model_id, raw?.model_id, id)),
    supportsImages: Boolean(firstDefined(raw?.supports_images, raw?.supportsImages, false)),
    supportsToolCall: true,
    source,
    benefit: benefit || source === "benefit",
    contextWindow: contextWindow > 0 ? contextWindow : void 0,
    maxOutputTokens: maxOutputTokens > 0 ? maxOutputTokens : void 0,
    description: String(firstDefined(raw?.model_desc_en, raw?.model_desc, raw?.description, "") ?? ""),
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
var CodeArtsUpstreamClient = class {
  constructor(store, options = {}) {
    this.store = store;
    this.baseUrl = String(options.baseUrl ?? BASE_URL).replace(/\/$/, "");
    this.apiBase = String(options.apiBase ?? RESOURCE_URL).replace(/\/$/, "");
    this.models = [];
    this.modelsFetchedAt = 0;
    this.modelWarnings = [];
    this.sessionOpen = options.sessionOpen;
    this.sessionClose = options.sessionClose;
    this.clockNow = options.clockNow ?? (() => Date.now());
  }
  setBases(baseUrl, apiBase) {
    if (baseUrl) this.baseUrl = String(baseUrl).replace(/\/$/, "");
    if (apiBase) this.apiBase = String(apiBase).replace(/\/$/, "");
    this.modelsFetchedAt = 0;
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
    if (!force && this.models.length && Date.now() - this.modelsFetchedAt < CATALOG_TTL_MS) return this.models;
    const warnings = [];
    const groups = [];
    const read = async (url, includeHost = false, domainless = false) => {
      const response = await this.signedFetch(url, { method: "GET" }, { includeHost, domainless });
      if (!response.ok) throw new Error("HTTP " + response.status);
      return this.readJsonResponse(response, MAX_CATALOG_BYTES);
    };
    try {
      const escape = formEncode(UPSTREAM_PLUGIN_VERSION);
      const agentUrl = this.baseUrl + "/v1/agent-center/agents/useragents?offset=0&limit=100&is_primary_agent=true&supported_client=VSCODE&min_compatible_plugin_version=" + escape;
      const agentData = await read(agentUrl);
      const agents = asArray(firstDefined(agentData?.data?.agents, agentData?.agents, agentData?.data));
      const details = [];
      for (const agent of agents.slice(0, 100)) {
        const id = firstDefined(agent?.agent_id, agent?.original_id);
        if (!id) continue;
        try {
          const data = await read(this.baseUrl + "/v1/agent-center/agents/detail?agent_id=" + formEncode(id));
          details.push(...asArray(firstDefined(data?.data?.gpts?.models, data?.gpts?.models, data?.data?.models)));
        } catch (error) {
          warnings.push(String(error?.message ?? error));
        }
      }
      groups.push(["agent", details]);
    } catch (error) {
      warnings.push(String(error?.message ?? error));
    }
    try {
      const data = await read(this.baseUrl + "/v1/model/builtin");
      groups.push(["builtin", firstDefined(data?.payload?.builtinModels, data?.builtinModels, data?.data?.builtinModels)]);
    } catch (error) {
      warnings.push(String(error?.message ?? error));
    }
    try {
      const gate = await read(this.baseUrl + "/v1/benefit-gateway-config");
      if (firstDefined(gate?.enabled, gate?.payload?.enabled, gate?.data?.enabled) !== false) {
        const data = await read(this.apiBase + BENEFIT_CONFIG_PATH, true, true);
        if (String(firstDefined(data?.payload?.error_code, data?.error_code, "0000")) === "0000") {
          groups.push(["benefit", firstDefined(data?.payload?.result?.models, data?.result?.models, data?.data?.models)]);
        }
      }
    } catch (error) {
      warnings.push(String(error?.message ?? error));
    }
    const merged = mergeModels(groups);
    if (merged.length === 0) warnings.push("\u8BE5\u8D26\u53F7\u6CA1\u6709\u8FD4\u56DE\u4EFB\u4F55\u53EF\u7528\u6A21\u578B");
    this.models = merged;
    this.modelWarnings = warnings;
    this.modelsFetchedAt = merged.length ? Date.now() : 0;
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
  async openSession() {
    if (typeof this.sessionOpen !== "function") return void 0;
    const result = await this.sessionOpen({});
    const id = typeof result === "string" ? result : result?.id ?? result?.sessionId ?? result?.session_id;
    return id === void 0 || id === "" ? void 0 : String(id);
  }
  async closeSession() {
    if (typeof this.sessionClose !== "function") return;
    try {
      await this.sessionClose({});
    } catch {
    }
  }
  creditRows(root) {
    const rows = [];
    const seen = /* @__PURE__ */ new Set();
    const add = (name2, remain, total, expireAt, unit = "\u79EF\u5206") => {
      const value = finiteNumber2(remain);
      if (!(value > 0)) return;
      const totalValue = finiteNumber2(total);
      const row = {
        name: String(name2 ?? "\u79EF\u5206"),
        remain: compact(value),
        startAt: null,
        expireAt: validExpiry(expireAt) ? expireAt : void 0,
        total: totalValue > 0 ? totalValue : void 0,
        used: totalValue > 0 ? Math.max(0, totalValue - value) : void 0,
        unit: String(unit)
      };
      const key2 = row.name + ":" + row.remain + ":" + String(row.expireAt ?? "");
      if (seen.has(key2)) return;
      seen.add(key2);
      rows.push(row);
    };
    const metrics = asArray(root.metrics ?? root.metric ?? root.data?.metrics);
    const values = {};
    for (const metric of metrics) {
      const key2 = String(firstDefined(metric?.key, metric?.name, metric?.code, "") ?? "");
      const show = metric?.show !== false && metric?.show !== "false";
      if (key2 && show) values[key2] = firstDefined(metric?.value, metric?.remain, metric?.amount, 0);
    }
    const get = (...keys) => {
      for (const key2 of keys) if (values[key2] !== void 0 && finiteNumber2(values[key2]) > 0) return values[key2];
      return firstDefined(root[key], root[key.replace(/([a-z])([A-Z])/g, "$1_$2").toLowerCase()]);
    };
    const endDate = parseDateMs(firstDefined(root.end_date, root.endDate, root.subscription?.endDate, root.subscription?.end_date));
    const fallbackExpiry = validExpiry(endDate) ? endDate : void 0;
    const labels = {
      usageDataCodeCompletions: "\u4EE3\u7801\u8865\u5168\u989D\u5EA6",
      usageDataChatMessages: "\u5BF9\u8BDD\u6D88\u606F\u989D\u5EA6",
      usageTokenChatMessages: "\u5BF9\u8BDD token \u989D\u5EA6",
      usageBasicPackageCredit: "\u57FA\u7840\u5305\u79EF\u5206",
      usageOnDemandPackageCredit: "\u6309\u9700\u4ED8\u8D39\u79EF\u5206",
      usageBonusPackageCredit: "\u8D60\u9001\u79EF\u5206"
    };
    for (const [key2, label] of Object.entries(labels)) add(label, get(key2), void 0, fallbackExpiry);
    const totalRemain = finiteNumber2(get("usageTotalPackageCredit", "package_credit_remain", "creditRemain"));
    const parts = ["usageBasicPackageCredit", "usageOnDemandPackageCredit", "usageBonusPackageCredit"].map((key2) => finiteNumber2(get(key2)));
    const partsCount = ["usageBasicPackageCredit", "usageOnDemandPackageCredit", "usageBonusPackageCredit"].filter((key2) => finiteNumber2(get(key2)) > 0).length;
    const duplicateTotal = partsCount > 0 && Math.abs(totalRemain - parts.reduce((a, b) => a + b, 0)) <= Math.max(Math.abs(totalRemain) * 1e-6, Number.EPSILON);
    if (!duplicateTotal) {
      const expiring = finiteNumber2(firstDefined(root.package_credit_expiring_amount, root.expiringAmount, values.package_credit_expiring_amount));
      add(
        "\u5957\u9910\u79EF\u5206",
        totalRemain,
        firstDefined(root.package_credit_total, root.creditTotal, values.package_credit_total),
        expiring > 0 ? Date.now() + CREDIT_WINDOW_MS - ESTIMATE_GUARD_MS : fallbackExpiry
      );
    }
    for (const batch of asArray(root.creditBatches ?? root.credit_batches ?? root.batches ?? root.data?.creditBatches)) {
      const remain = finiteNumber2(firstDefined(batch.remain, batch.amount, batch.balance));
      const expireAt = parseDateMs(firstDefined(batch.expireAt, batch.expire_at, batch.endDate, batch.end_date));
      add(
        String(firstDefined(batch.name, batch.title, "\u79EF\u5206\u6279\u6B21")),
        remain,
        firstDefined(batch.total, batch.totalAmount),
        validExpiry(expireAt) ? expireAt : void 0,
        firstDefined(batch.unit, "\u79EF\u5206")
      );
    }
    return rows;
  }
  async usage() {
    const url = this.baseUrl + STATISTICS_PATH;
    const response = await this.signedFetch(url, { method: "GET" });
    if (!response.ok) {
      const text = (await response.text()).slice(0, 300);
      throw new Error("CodeArts \u7EDF\u8BA1\u63A5\u53E3\u8FD4\u56DE HTTP " + response.status + "\uFF1A" + text);
    }
    const data = await this.readJsonResponse(response);
    const root = data?.data ?? data ?? {};
    const credits = this.creditRows(root);
    const available = finiteNumber2(firstDefined(
      root.package_credit_remain,
      root.creditRemain,
      root.available,
      root.metrics?.find?.((m) => m?.key === "package_credit_remain")?.value
    ));
    return {
      available,
      availableView: "\u53EF\u7528 " + compact(available) + " \u79EF\u5206",
      planName: String(firstDefined(root.plan_name, root.planName, root.subscription?.planName) ?? ""),
      source: "account",
      credits,
      sources: [{ id: identityOf(this.store.get() ?? {}), provider: PROVIDER, label: "\u8D26\u53F7\u4E3B\u989D\u5EA6", unit: "\u79EF\u5206" }],
      wallets: asArray(root.wallets),
      subscription: root.subscription ?? null
    };
  }
  async welfareCampaigns() {
    const url = this.apiBase + WELFARE_DELIVERY_PATH;
    const response = await this.signedFetch(url, {
      method: "GET",
      headers: { "Content-Type": "application/json", "Agent-Type": "PromptCenter" }
    }, { includeHost: true, domainless: true });
    if (!response.ok) return [];
    const data = await this.readJsonResponse(response).catch(() => ({}));
    if (finiteNumber2(data?.code, -1) !== 0) return [];
    const rows = asArray(firstDefined(data?.data?.items, data?.data?.campaigns, data?.campaigns, data?.data));
    return rows.map((row) => ({
      id: String(firstDefined(row.campaignId, row.id) ?? ""),
      kind: String(firstDefined(row.type, row.kind) ?? ""),
      title: String(firstDefined(row.title, row.name) ?? ""),
      claimable: Boolean(firstDefined(row.claimable, false)),
      status: String(firstDefined(row.status, "")),
      benefitAmount: finiteNumber2(firstDefined(row.benefitAmount, row.benefit_amount)),
      benefitUnit: String(firstDefined(row.benefitUnit, row.benefit_unit, ""))
    })).filter((row) => row.id);
  }
  async claim(campaignId) {
    const id = String(campaignId ?? "");
    if (!id) return "NotEligible";
    const dayKey = String(Math.floor((Date.now() + WELFARE_DAY_OFFSET_MS) / 864e5));
    const ledger = readJson(ledgerPath(), { version: WELFARE_LEDGER_VERSION, day: dayKey, attempts: {}, lastAttemptMs: 0, accepted: false, campaigns: {} });
    if (ledger.version !== WELFARE_LEDGER_VERSION || Number(ledger.day) > Number(dayKey)) {
      throw new Error("CodeArts \u798F\u5229\u53F0\u8D26\u7248\u672C\u65E0\u6548\uFF0C\u672A\u63D0\u4EA4\u9886\u53D6");
    }
    ledger.attempts ??= {};
    ledger.campaigns ??= {};
    const attempt = ledger.attempts[dayKey] ?? { count: 0, lastAt: 0 };
    if (finiteNumber2(attempt.count) >= WELFARE_MAX_ATTEMPTS || Date.now() - finiteNumber2(attempt.lastAt) < WELFARE_MIN_GAP_MS) {
      return "Skipped";
    }
    attempt.count = finiteNumber2(attempt.count) + 1;
    attempt.lastAt = Date.now();
    ledger.attempts[dayKey] = attempt;
    ledger.day = dayKey;
    ledger.lastAttemptMs = Date.now();
    ledger.accepted = false;
    const idempotentKey = "claim_" + id + "_" + Date.now();
    ledger.campaigns[idempotentKey] = { campaignId: id, idempotentKey, claimed: false, confirmed: false, createdAt: Date.now() };
    atomicWrite(ledgerPath(), ledger);
    const claimResponse = await this.signedFetch(this.apiBase + WELFARE_CLAIM_PATH, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Agent-Type": "PromptCenter" },
      body: JSON.stringify({ campaignId: id, idempotentKey, channel: "IDE" })
    }, { includeHost: true, domainless: true });
    const claimJson = await this.readJsonResponse(claimResponse).catch(() => ({}));
    if (finiteNumber2(claimJson?.code, -1) !== 0 || String(claimJson?.data?.campaignId ?? id) !== id) return "Skipped";
    ledger.campaigns[idempotentKey].claimed = true;
    atomicWrite(ledgerPath(), ledger);
    const confirmResponse = await this.signedFetch(this.apiBase + WELFARE_CONFIRM_PATH, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Agent-Type": "PromptCenter" },
      body: JSON.stringify({ campaignId: id })
    }, { includeHost: true, domainless: true });
    const confirmJson = await this.readJsonResponse(confirmResponse).catch(() => ({}));
    if (finiteNumber2(confirmJson?.code, -1) !== 0) return "Skipped";
    ledger.campaigns[idempotentKey].confirmed = true;
    atomicWrite(ledgerPath(), ledger);
    const after = await this.welfareCampaigns();
    const row = after.find((item) => item.id === id);
    if (!row || row.claimable || !["CONFIRMED", "CONSUMED"].includes(row.status)) {
      return "Pending";
    }
    ledger.accepted = true;
    atomicWrite(ledgerPath(), ledger);
    return "Confirmed";
  }
};

// src/index.ts
var Config = Schema.object({
  enabled: Schema.boolean().default(true).description("Enable the CodeArts provider route").volatile(),
  baseUrl: Schema.string().default("https://snap-access.cn-north-4.myhuaweicloud.com").description("CodeArts gateway base URL").volatile(),
  apiBase: Schema.string().default("https://opengw.developer.huaweicloud.com").description("CodeArts resource API base URL").volatile(),
  showComposerCredits: Schema.boolean().default(true).description("Show a compact credit pill when credits are available").volatile(),
  pollIntervalSec: Schema.number().default(300).description("Credit status poll interval in seconds").volatile(),
  stripHarnessIdentity: Schema.boolean().default(true).description("Avoid sending foreign agent identities to CodeArts").volatile(),
  sessionOpenCapability: Schema.string().default("").description("Optional host capability name used to open a CodeArts session").volatile(),
  sessionCloseCapability: Schema.string().default("").description("Optional host capability name used to close a CodeArts session").volatile(),
  credentialRefreshCapability: Schema.string().default("").description("Optional host capability name used to refresh CodeArts credentials").volatile(),
  shimToken: Schema.string().default("").description("Bearer token required by the loopback OpenAI-compatible shim").volatile()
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
    for (const [key2, item] of Object.entries(value)) out[key2] = unwrap(item);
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
async function apply(ctx, initialConfig) {
  let config = unwrap(initialConfig ?? {});
  const settingsNs = settingsNamespaceOf(ctx);
  const store = new CodeArtsCredentialStore();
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
    sessionOpen: () => hostCall(config.sessionOpenCapability, {}),
    sessionClose: () => hostCall(config.sessionCloseCapability, {})
  });
  const adapter = new CodeArtsAdapter(client, {
    stripHarnessIdentity: config.stripHarnessIdentity
  });
  const disposers = [];
  try {
    await client.refreshModels();
    adapter.setModels(client.models);
  } catch {
  }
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
      if (config.enabled === false) return [];
      if (request?.provider && request.provider !== PROVIDER) return [];
      await client.listModels();
      return client.models.map((model) => ({
        id: model.id,
        name: model.name,
        provider: PROVIDER,
        badge: model.benefit ? "\u798F\u5229" : void 0
      }));
    });
  }
  disposers.push(() => disposeHandle(discoveryHandle));
  const status = () => ({
    plugin: name,
    version: PLUGIN_VERSION,
    provider: PROVIDER,
    enabled: config.enabled !== false,
    configured: Boolean(store.get()),
    credential: store.view(),
    models: client.models.map((model) => model.id)
  });
  if (typeof ctx.inject === "function") {
    const disposeWeb = ctx.inject(["webServer"], (injected) => {
      const server = injected.webServer;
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
          json2(res, 500, { error: { message: safeErrorMessage(error) } });
        }
      };
      const routes = [
        [ROUTE_PREFIX + "/status", jsonHandler(() => status())],
        [ROUTE_PREFIX + "/credential", jsonHandler(async (req) => {
          if (req.method === "GET") return store.view();
          return store.set(await readBody(req));
        })],
        [ROUTE_PREFIX + "/credential/refresh", jsonHandler(() => store.refresh())],
        [ROUTE_PREFIX + "/models", jsonHandler(async (req) => {
          const body = await readBody(req);
          client.models = await client.listModels(Boolean(body.force));
          adapter.setModels(client.models);
          return client.models;
        })],
        [ROUTE_PREFIX + "/usage", jsonHandler(() => client.usage())],
        [ROUTE_PREFIX + "/welfare", jsonHandler(async (req) => {
          if (req.method === "GET") return client.welfareCampaigns();
          const body = await readBody(req);
          return client.claim(body.id);
        })],
        [ROUTE_PREFIX + "/shim/v1/models", (req, res) => handleLoopbackRequest(req, res, { adapter, bearerToken: config.shimToken || process.env.DSH_CODEARTS_SHIM_TOKEN })],
        [ROUTE_PREFIX + "/shim/v1/chat/completions", (req, res) => handleLoopbackRequest(req, res, { adapter, bearerToken: config.shimToken || process.env.DSH_CODEARTS_SHIM_TOKEN })]
      ];
      for (const [routePath, handler] of routes) disposers.push(register(routePath, handler));
      return () => {
      };
    });
    if (typeof disposeWeb === "function") disposers.push(disposeWeb);
  }
  const persistPath = async (ops) => {
    if (typeof ctx.settings?.mutate === "function") await ctx.settings.mutate(settingsNs, ops, void 0);
    else if (typeof ctx.settings?.set === "function") await ctx.settings.set(settingsNs, config);
  };
  if (typeof ctx.on === "function") {
    ctx.on("loader/volatile-update", () => {
      try {
        const live = ctx.config?.get?.(settingsNs) ?? initialConfig;
        config = { ...config, ...unwrap(live ?? {}) };
        client.setBases(config.baseUrl, config.apiBase);
        if (config.credentialRefreshCapability) {
          globalThis.__codeartsHostCredentialRefresh = (params) => hostCall(config.credentialRefreshCapability, params);
        }
      } catch {
      }
    });
    ctx.on("dispose", () => {
      for (const dispose of disposers) dispose();
      if (globalThis.__codeartsHostCredentialRefresh) delete globalThis.__codeartsHostCredentialRefresh;
    });
  }
  return;
}
export {
  Config,
  apply,
  inject,
  name
};
