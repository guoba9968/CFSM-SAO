import { CARRIER_KEYS, type CarrierKey, type CarrierNames } from "@/types/cfsm";

/**
 * 管理员逐机器改的线路名：`{ uuid: { ct: "沪电信", node_1: "东京 IIJ" } }`。
 *
 * 后端固定 8 个线路槽位，每台机器只能改每条线路探测的目标节点，名字只有全局的
 * （`/api/config` 的 `custom_ct_name`、`node_1_name` 等）。这里在主题层补一层：
 * 管理员在卡片线路菜单里改的名字存进主题设置 `lineNames`，随自动同步写到后端
 * `theme_options`，访客打开页面时读到同一份。没改过的线路回退到后端全局名。
 *
 * 键名与 CFSM-Lumen 主题的 `lineNames` 保持一致（uuid + 线路 key），两个主题
 * 共用同一份 `theme_options` 时，改好的名字不用重改。
 */
export type NodeLineNames = Readonly<Partial<Record<CarrierKey, string>>>;

export type LineNamesByNode = Readonly<Record<string, NodeLineNames>>;

/** 没改过名时的共享空表：引用稳定，可以直接进依赖数组和缓存键。 */
export const EMPTY_LINE_NAMES: LineNamesByNode = Object.freeze({});

const EMPTY_NODE_LINE_NAMES: NodeLineNames = Object.freeze({});

/** 线路名最长多少字：卡片上那一行很窄，再长也只会被省略号截掉。 */
export const MAX_LINE_NAME_LENGTH = 24;

/** 最多记多少台机器，防手写 JSON 时塞进一堆没用的键把 theme_options 撑爆。 */
const MAX_LINE_NAME_NODES = 1000;

const CARRIER_KEY_SET = new Set<string>(CARRIER_KEYS);

/** 存储/后端读出来的 uuid 不可信，这几个键写进普通对象会撞原型，直接丢掉。 */
const UNSAFE_NODE_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function normalizeLineName(value: unknown): string {
  return typeof value === "string" ? value.trim().slice(0, MAX_LINE_NAME_LENGTH) : "";
}

/**
 * 整份改名表的归一化：只认 8 个线路 key 和非空字符串名，空机器、非法 uuid 丢掉，
 * 一台都不剩时返回共享空表。
 */
export function normalizeLineNames(value: unknown): LineNamesByNode {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return EMPTY_LINE_NAMES;
  }
  const normalized: Record<string, NodeLineNames> = {};
  for (const [uuid, rawNames] of Object.entries(value)) {
    if (Object.keys(normalized).length >= MAX_LINE_NAME_NODES) break;
    if (!uuid || UNSAFE_NODE_KEYS.has(uuid)) continue;
    if (!rawNames || typeof rawNames !== "object" || Array.isArray(rawNames)) continue;
    const names: Partial<Record<CarrierKey, string>> = {};
    for (const [key, rawName] of Object.entries(rawNames)) {
      if (!CARRIER_KEY_SET.has(key)) continue;
      const name = normalizeLineName(rawName);
      if (name) names[key as CarrierKey] = name;
    }
    if (Object.keys(names).length > 0) normalized[uuid] = names;
  }
  return Object.keys(normalized).length > 0 ? normalized : EMPTY_LINE_NAMES;
}

/** 取某台机器的改名表；没改过是同一个空表，引用稳定。 */
export function nodeLineNames(byNode: LineNamesByNode, uuid: string): NodeLineNames {
  return Object.prototype.hasOwnProperty.call(byNode, uuid)
    ? byNode[uuid]!
    : EMPTY_NODE_LINE_NAMES;
}

/**
 * 这台机器实际显示的线路名：后端全局名打底，管理员逐机器改过的盖上去。
 * 这台没改过时原样返回 `base`，引用不变，缓存键和 memo 依赖照旧。
 */
export function resolveNodeCarrierNames(
  base: CarrierNames,
  byNode: LineNamesByNode,
  uuid: string,
): CarrierNames {
  const overrides = nodeLineNames(byNode, uuid);
  return Object.keys(overrides).length > 0 ? { ...base, ...overrides } : base;
}

/**
 * 给某台机器的某条线路改名，返回新的整份表。名字清空（或只剩空格）等于删掉
 * 这条改名、回退到后端全局名；机器下没剩改名时整台从表里删掉。
 * 和现在一样的名字原样返回旧表，引用不变，调用方据此判断要不要保存。
 */
export function withLineName(
  byNode: LineNamesByNode,
  uuid: string,
  key: CarrierKey,
  rawName: string,
): LineNamesByNode {
  if (!uuid || UNSAFE_NODE_KEYS.has(uuid)) return byNode;
  const name = normalizeLineName(rawName);
  const current = nodeLineNames(byNode, uuid);
  if ((current[key] ?? "") === name) return byNode;

  const nextNames: Partial<Record<CarrierKey, string>> = { ...current };
  if (name) nextNames[key] = name;
  else delete nextNames[key];

  const next: Record<string, NodeLineNames> = { ...byNode };
  if (Object.keys(nextNames).length > 0) next[uuid] = nextNames;
  else delete next[uuid];
  return Object.keys(next).length > 0 ? next : EMPTY_LINE_NAMES;
}
