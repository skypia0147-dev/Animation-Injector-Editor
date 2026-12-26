// The global event registry (runtime 0.12.222, XML format 3): one list per project of event names
// and the functions each runs. The runtime runs a registered name's functions whenever any actor's
// graph sends it, in any animation. docs/계획-전역이벤트등록.md (runtime repo) §3, §5.
import {clone} from './model.ts';
import type {Issue, Mark} from './model.ts';
import type {Action, Effect, Workspace} from './workspace.ts';
import {cameraReset} from './sharedSettings.ts';
import {node, shapeXml, type Xml} from './xml.ts';
import {vanillaEvents} from './vanillaEvents.ts';
import {animId} from './graph/blends.ts';
import {tr} from './i18n/korean.ts';
import {t} from './i18n/index.ts';

/** A function is an Effect: `values` holds op and the op's settings (strings, like XML). A registered event's
 *  function changes the actor that sent the event (runtime 0.12.273); only a pair's clip-time effect also holds
 *  a target. */
export type EventRow = {id: string; name: string; functions: Effect[]};

export const eventOps = [
  'hide',
  'show',
  'magicAdd',
  'magicRemove',
  'magicCast',
  'cost',
  'shake',
  'stopVelocity',
  'timeOn',
  'timeOff',
  'iframeOn',
  'iframeOff',
  'armorOn',
  'armorOff',
  'rotateOn',
  'rotateOff',
  'cancel',
  'fireArrow',
  'ragdoll',
  'strike',
  'sound',
  'globalSet',
  'modEvent',
  'gripHold',
  'gripRelease',
  'animEvent',
  'attackDataOn',
  'attackDataOff',
  'graphSet',
  'guardOn',
  'guardOff',
] as const;
export type EventOp = (typeof eventOps)[number];
/** Whom a pair's clip-time effect changes (runtime 0.12.275): both actors play the clip, so no one sends it.
 *  Absent = both. A registered event's function changes its sender and an ordinary action's the actor playing
 *  it: neither holds one. */
export const pairRoles = ['both', 'initiator', 'receiver', 'player'] as const;
export const pairRoleLabels: Record<string, string> = {
  get both() {
    return tr('둘 다');
  },
  get initiator() {
    return tr('가해자');
  },
  get receiver() {
    return tr('피해자');
  },
  get player() {
    return tr('플레이어인 쪽');
  },
};
type OpInfo = {label: string; lasting?: EventOp; player?: boolean; fields: string[]};
export const opInfo: Record<EventOp, OpInfo> = {
  hide: {
    get label() {
      return tr('무기 숨김');
    },
    lasting: 'show',
    fields: [],
  },
  show: {
    get label() {
      return tr('무기 표시');
    },
    fields: [],
  },
  // One magic function in XML, <Do op="magic" action> (runtime 11-01): held here as one op per action, so values,
  // pairs and lasting work by op as for the others (toXmlOp / fromXmlOp).
  magicAdd: {
    get label() {
      return tr('마법 효과 · 추가');
    },
    lasting: 'magicRemove',
    fields: ['plugin', 'form'],
  },
  magicRemove: {
    get label() {
      return tr('마법 효과 · 제거');
    },
    fields: ['plugin', 'form'],
  },
  magicCast: {
    get label() {
      return tr('마법 효과 · 시전');
    },
    fields: ['plugin', 'form'],
  },
  cost: {
    get label() {
      return tr('자원 소모');
    },
    fields: ['measure', 'stamina', 'magicka', 'health'],
  },
  shake: {
    get label() {
      return tr('카메라 흔들림');
    },
    player: true,
    fields: ['strength', 'duration'],
  },
  stopVelocity: {
    get label() {
      return tr('잔여 속도 제거');
    },
    fields: [],
  },
  timeOn: {
    get label() {
      return tr('시간 배율');
    },
    lasting: 'timeOff',
    player: true,
    fields: ['factor', 'ease'],
  },
  timeOff: {
    get label() {
      return tr('시간 배율 복구');
    },
    player: true,
    fields: [],
  },
  iframeOn: {
    get label() {
      return tr('피해 면역');
    },
    lasting: 'iframeOff',
    fields: [],
  },
  iframeOff: {
    get label() {
      return tr('피해 면역 해제');
    },
    fields: [],
  },
  armorOn: {
    get label() {
      return tr('스태거 면역');
    },
    lasting: 'armorOff',
    fields: [],
  },
  armorOff: {
    get label() {
      return tr('스태거 면역 해제');
    },
    fields: [],
  },
  rotateOn: {
    get label() {
      return tr('회전 허용');
    },
    lasting: 'rotateOff',
    fields: [],
  },
  rotateOff: {
    get label() {
      return tr('회전 허용 해제');
    },
    fields: [],
  },
  cancel: {
    get label() {
      return tr('페어 취소');
    },
    fields: [],
  },
  fireArrow: {
    get label() {
      return tr('활 발사');
    },
    player: true,
    // The arrow leaves with no draw at its event or clip time (runtime 0.12.303, its only way): its damage % of a
    // full draw's is its one setting, and it has no delay.
    fields: ['damage'],
  },
  ragdoll: {
    get label() {
      return tr('래그돌');
    },
    // The engine's ragdoll from a point beside the actor (runtime 0.12.278, docs/mockup-ragdoll): a direction and
    // a force; a pair's role first leaves the pair's physics hold, and its get-up is watched.
    fields: ['direction', 'force'],
  },
  strike: {
    get label() {
      return tr('타격');
    },
    // The engine's damage on chosen actors, the changed actor attacking (runtime 0.12.293, docs/mockup-strike):
    // whom (pick, the area's hit), with which hand and block, then the numbers.
    fields: [
      'pick',
      'hit',
      'hand',
      'block',
      'ratio',
      'amount',
      'radius',
      'angle',
      'up',
      'down',
      'edge',
      'duration',
      'reaction',
      'strength',
      'force',
      'without',
    ],
  },
  sound: {
    get label() {
      return tr('소리 재생');
    },
    // A file under Data or a registered sound (runtime 0.12.296), at a bone it follows.
    fields: ['file', 'plugin', 'form', 'bone', 'volume'],
  },
  globalSet: {
    get label() {
      return tr('전역 값 설정');
    },
    fields: ['plugin', 'form', 'value', 'restore'],
  },
  modEvent: {
    get label() {
      return tr('이벤트 보내기');
    },
    fields: ['name', 'text', 'number'],
  },
  // A hand's weapon bone kept at its value at this moment past the clip, until its release or an automatic one
  // (sheathing, that hand's equipment change, death, ragdoll, load); the release lets go at once (runtime 1.0.9,
  // docs/mockup-grip-hold). Which hands and views are what it acts with: the registry's.
  gripHold: {
    get label() {
      return tr('잡기 유지');
    },
    fields: ['hand', 'view'],
  },
  gripRelease: {
    get label() {
      return tr('잡기 풀기');
    },
    fields: ['hand', 'view'],
  },
  // An animation event handed to the actor as its graph's (runtime 1.1.0): AttackWinStart / AttackWinEnd open and
  // close the window a vanilla NPC picks its next attack in.
  animEvent: {
    get label() {
      return tr('애니메이션 이벤트 전달');
    },
    fields: ['name'],
  },
  // The actor's attack data becomes its race's of that name, over the action's own (runtime 1.1.0): a clip an
  // animation replacer swapped in names its own (a left-hand swing). It ends at its off, with the clip that sent
  // it, after its span or once the engine puts in its own: no `lasting`, since it needs no registered off.
  attackDataOn: {
    get label() {
      return tr('공격 데이터 바꾸기');
    },
    fields: ['name'],
  },
  attackDataOff: {
    get label() {
      return tr('공격 데이터 끝내기');
    },
    fields: [],
  },
  // A registered graph variable set to a value as its registered type (runtime 1.2.0): a mod's own state an OAR
  // condition reads, with no plugin file. What it writes is the registry's, like a mod event's name.
  graphSet: {
    get label() {
      return tr('그래프 변수 쓰기');
    },
    fields: ['name', 'value'],
  },
  // A block the actor holds stays up through an animation that is not the block's own (runtime 1.2.4): a block hit.
  guardOn: {
    get label() {
      return tr('막기 유지');
    },
    lasting: 'guardOff',
    fields: [],
  },
  guardOff: {
    get label() {
      return tr('막기 유지 해제');
    },
    fields: [],
  },
};
export const settingKeys = [
  'plugin',
  'form',
  'direction',
  'force',
  'stamina',
  'magicka',
  'health',
  'measure',
  'strength',
  'duration',
  'factor',
  'ease',
  'delay',
  'damage',
  'pick',
  'hit',
  'hand',
  'block',
  'ratio',
  'amount',
  'radius',
  'angle',
  'up',
  'down',
  'edge',
  'reaction',
  'without',
  'file',
  'bone',
  'volume',
  'name',
  'value',
  'restore',
  'text',
  'number',
  'view',
] as const;
/** Every key a registered event's function may hold; a pair's clip-time effect adds `at`, `target` and `from`. */
export const functionKeys = ['op', ...settingKeys];
export const timedKeys = ['at', 'op', 'target', ...settingKeys];
/** Target and sender filter of a registered event's function are gone (runtime 0.12.273): it changes the sender. */
export function senderOnly(values: Record<string, string>) {
  delete values.target;
  delete values.from;
  return values;
}
export const settingLabels: Record<string, string> = {
  get plugin() {
    return tr('플러그인');
  },
  get form() {
    return tr('폼 ID');
  },
  get direction() {
    return tr('방향');
  },
  get force() {
    return tr('힘');
  },
  get stamina() {
    return tr('스태미나');
  },
  get magicka() {
    return tr('매지카');
  },
  get health() {
    return tr('체력');
  },
  get measure() {
    return tr('단위');
  },
  get strength() {
    return tr('세기');
  },
  get duration() {
    return tr('시간(초)');
  },
  get factor() {
    return tr('배율');
  },
  get ease() {
    return tr('전환 시간(초)');
  },
  get delay() {
    return tr('지연(초)');
  },
  get damage() {
    return tr('피해 %');
  },
  get pick() {
    return tr('대상');
  },
  get hit() {
    return tr('맞는 대상');
  },
  get hand() {
    return tr('손');
  },
  get block() {
    return tr('막기');
  },
  get ratio() {
    return tr('무기 데미지 %');
  },
  get amount() {
    return tr('고정 피해');
  },
  get radius() {
    return tr('반경');
  },
  get angle() {
    return tr('각');
  },
  get up() {
    return tr('위');
  },
  get down() {
    return tr('아래');
  },
  get edge() {
    return tr('가장자리 %');
  },
  get reaction() {
    return tr('반응');
  },
  get without() {
    return tr('따라오는 것');
  },
  get file() {
    return tr('소리 파일');
  },
  get bone() {
    return tr('위치');
  },
  get volume() {
    return tr('음량');
  },
  get value() {
    return tr('값');
  },
  get restore() {
    return tr('동작이 끝나면 되돌림');
  },
  get name() {
    return tr('이벤트 이름');
  },
  get text() {
    return tr('문자열');
  },
  get number() {
    return tr('숫자');
  },
  get view() {
    return tr('인칭');
  },
};
/** A sound's bones (runtime 0.12.296): the first is the default and is not written. */
export const soundBones = (): [string, string][] => [
  ['spine', tr('몸통')],
  ['head', tr('머리')],
  ['rightHand', tr('오른손')],
  ['leftHand', tr('왼손')],
  ['root', tr('발밑')],
];
/** A grip hold or release (runtime 1.0.9). */
export const isGrip = (op: string | undefined) => op === 'gripHold' || op === 'gripRelease';
/** A grip's hands and views: the value written and what it says. A hand is always written; the view's first
 *  (third person) is the runtime's default and is not. */
export const gripChoices: Record<'hand' | 'view', () => [string, string][]> = {
  hand: () => [
    ['right', tr('오른손')],
    ['left', tr('왼손')],
    // Its own key: 「양손」 is also the two-handed weapon condition ("Two-handed"), here both hands (user 11-21).
    ['both', t('hands.both')],
  ],
  view: () => [
    ['third', tr('3인칭')],
    ['first', tr('1인칭')],
    ['both', tr('둘 다')],
  ],
};
const gripLabel = (key: 'hand' | 'view', value: string | undefined) =>
  gripChoices[key]().find(([x]) => x === value)?.[1] ?? value ?? '';
/** Settings written as text, not numbers (a sound's file, a mod event's name and text). */
export const textSettings = ['file', 'name', 'text'];
/** A strike's choices (runtime 0.12.293): the value written and what it says; the first is the runtime's default
 *  and is not written. */
export const strikeChoices: Record<string, () => [string, string][]> = {
  pick: () => [
    ['combatTarget', tr('전투 대상')],
    ['partner', tr('페어 상대')],
    ['crosshair', tr('십자선 대상')],
    ['area', tr('범위')],
  ],
  hit: () => [
    ['hostile', tr('적대만')],
    ['all', tr('전부')],
  ],
  hand: () => [
    ['right', tr('오른손')],
    ['left', tr('왼손')],
    ['both', tr('양손 합')],
  ],
  block: () => [
    ['vanilla', tr('바닐라처럼')],
    ['ignore', tr('무시')],
  ],
  reaction: () => [
    ['none', tr('없음')],
    ['stagger', tr('경직')],
    ['push', tr('밀쳐내기')],
  ],
};
/** What a real hit brings along (runtime 0.12.294): each on unless the strike's `without` names it. */
export const strikeExtras = (): [string, string][] => [
  ['enchantment', tr('마법부여')],
  ['poison', tr('독')],
  ['perks', tr('특성 효과')],
  ['impact', tr('타격음·피')],
  ['hitEvent', tr('피격 이벤트')],
];
/** A strike's default stagger strength and push force (runtime 0.12.294). */
export const strikeStagger = 0.5,
  strikePush = 5;
/** A strike's settings that only an area (pick="area") has. */
export const strikeAreaKeys = ['hit', 'radius', 'angle', 'up', 'down', 'edge'];
const strikeNumberKeys = ['ratio', 'amount', 'radius', 'angle', 'up', 'down', 'edge'];
/** The help of a function that only works for the player (the camera's shake, the game's time, the bow), else ''. */
export const playerOnlyHint = (op: string) => (opInfo[op as EventOp]?.player ? tr('플레이어에게만 적용됩니다.') : '');
/** A ragdoll's directions (runtime 0.12.278) and each one's default force, as FH_Grapple's GrapplePush had them. */
export const ragdollDirections = ['down', 'up', 'forward', 'backward', 'left', 'right'] as const;
export const ragdollForce: Record<string, number> = {down: 1, up: 2, forward: 5, backward: 5, left: 5, right: 5};
export const ragdollLabels: Record<string, string> = {
  get down() {
    return tr('아래');
  },
  get up() {
    return tr('위');
  },
  get forward() {
    return tr('앞');
  },
  get backward() {
    return tr('뒤');
  },
  get left() {
    return tr('왼쪽');
  },
  get right() {
    return tr('오른쪽');
  },
};
const booleanKeys = new Set<string>();
export const isBooleanSetting = (key: string) => booleanKeys.has(key);
const commonFields = ['delay'];
/** Functions that run the moment their event or clip time comes, with no delay (runtime 0.12.303). */
const undelayed = new Set(['fireArrow', 'gripHold', 'gripRelease']);
export const fieldsOf = (op: string) => [
  ...(opInfo[op as EventOp]?.fields ?? []),
  ...(undelayed.has(op) ? [] : commonFields),
];
const numberRanges: Record<string, [number, number]> = {
  delay: [0, 60],
  stamina: [0, 100000],
  magicka: [0, 100000],
  health: [0, 100000],
  strength: [0, 10],
  duration: [0, 30],
  factor: [0.05, 5],
  ease: [0, 2],
  damage: [1, 1000],
  force: [0, 20],
  ratio: [0, 100],
  amount: [0, 100000],
  volume: [0, 1],
  value: [-1000000, 1000000],
  number: [-1000000, 1000000],
  radius: [0, 5000],
  angle: [1, 360],
  up: [0, 5000],
  down: [0, 5000],
  edge: [0, 1],
};
export const settingRange = (key: string) => numberRanges[key];
/** A setting's label on a function's row: an attack data change's name is an attack data's, not an event's. */
export const settingLabel = (op: string | undefined, key: string) =>
  op === 'attackDataOn' && key === 'name' ? tr('공격 데이터 이름') : settingLabels[key];
/** A window's on: its span, the registry's `duration` (runtime 11-02): 0~60 seconds it stays on, none by default. */
export const windowOns = ['iframeOn', 'armorOn', 'rotateOn', 'timeOn', 'attackDataOn', 'guardOn'];
export const isSpan = (op: string, key: string) => key === 'duration' && windowOns.includes(op);
export const spanRange: [number, number] = [0, 60];
export const settingDefault: Record<string, string> = {
  strength: '1',
  duration: '0.5',
  factor: '1',
  ease: '0',
  direction: 'down',
  delay: '0',
  damage: '100',
  ratio: '1',
  amount: '10',
  volume: '1',
  value: '0',
  number: '0',
  radius: '150',
  angle: '60',
  up: '150',
  down: '60',
  edge: '1',
};

// ── The numbers on the HKX nodes (runtime 0.12.281, docs/mockup-event-node-values) ────────────────
// The registry says which functions an event runs and what they act with; each HKX node that sends the event
// holds the numbers they run with there. An event from an animation without a node runs with the defaults.
export const magicOps = ['magicAdd', 'magicRemove', 'magicCast'];
export const isMagic = (op: string | undefined) => magicOps.includes(op ?? '');
/** The magic function's actions as a card or the registry chooses them: add, remove, cast. */
export const magicActions = (): [string, string][] => [
  ['magicAdd', tr('추가')],
  ['magicRemove', tr('제거')],
  ['magicCast', tr('시전')],
];
const magicAction: Record<string, string> = {magicAdd: 'add', magicRemove: 'remove', magicCast: 'cast'};
/** A <Do>'s attributes as the editor holds them: op="magic" action="add" is the op magicAdd. */
function fromXmlOp(attrs: Record<string, string>): Record<string, string> {
  const values = {...attrs};
  if (values.op === 'magic') {
    const op = Object.keys(magicAction).find(k => magicAction[k] === values.action);
    if (!op) throw Error(tr('Do(magic): action은 add·remove·cast 중 하나입니다.'));
    values.op = op;
    delete values.action;
  } else if (values.action !== undefined)
    throw Error(tr('Do({op}): action은 마법 효과에서만 씁니다.', {op: values.op}));
  return values;
}
/** What a registered function acts with, set in the registry: a magic effect's plugin and form, a ragdoll's direction, a
 *  strike's whom and how, a sound's file or form and bone, a global and its restore, a mod event's name and text. */
export const registryFields = (op: string): string[] =>
  isMagic(op)
    ? ['plugin', 'form']
    : op === 'ragdoll'
      ? ['direction']
      : op === 'strike'
        ? ['pick', 'hit', 'hand', 'block', 'reaction', 'without']
        : op === 'sound'
          ? ['file', 'plugin', 'form', 'bone']
          : op === 'globalSet'
            ? ['plugin', 'form', 'restore']
            : op === 'cost'
              ? ['measure']
              : op === 'modEvent'
                ? ['name', 'text']
                : op === 'animEvent'
                  ? ['name']
                  : op === 'graphSet'
                    ? ['name', 'value']
                    : op === 'attackDataOn'
                      ? ['name', 'duration']
                      : isGrip(op)
                        ? ['hand', 'view']
                        : windowOns.includes(op)
                          ? ['duration']
                          : [];
/** The numbers a registered function runs with, set on each HKX node that sends its event (delay included). */
export const valueFields = (op: string) => fieldsOf(op).filter(k => !registryFields(op).includes(k));
/** Functions the runtime runs only with a node's numbers: a cost's amount and a time scale's factor. */
export const needsValues = (op: string) => op === 'cost' || op === 'timeOn';
const pick = (values: Record<string, string>, keys: string[]) =>
  Object.fromEntries(keys.filter(k => values[k] !== undefined && values[k] !== '').map(k => [k, values[k]]));
/** A registry function's own part: op and what it acts with. */
export const registryPart = (values: Record<string, string>) => pick(values, ['op', ...registryFields(values.op)]);
/** A node's part of a function: op and its numbers. */
export const valuePart = (values: Record<string, string>) => pick(values, ['op', ...valueFields(values.op)]);
/** Where a node keeps a registry function's numbers: by row and function id, which a rename keeps. */
export const valueKey = (row: EventRow, fn: Effect) => `${row.id}/${fn.id}`;
type Valued = {config: {eventValues?: Record<string, Record<string, string>>}};
/** A node's numbers for a registry function, or undefined (the defaults). */
export function nodeValues(a: Valued | undefined, row: EventRow, fn: Effect): Record<string, string> | undefined {
  const v = a?.config.eventValues?.[valueKey(row, fn)];
  return v && v.op === fn.values.op ? v : undefined;
}
/** The function a node runs: the registry's part with the node's numbers, else the registry's own numbers (its
 *  defaults, runtime 1.1.0). A node's numbers replace them all, as the runtime's WithValues does. */
export const runValues = (a: Valued | undefined, row: EventRow, fn: Effect) => ({
  ...registryPart(fn.values),
  ...valuePart(nodeValues(a, row, fn) ?? fn.values),
});
/** Whether a registered function holds numbers itself (runtime 1.1.0): its defaults for a sender whose action gives
 *  none, such as a clip another mod's action plays. Set in the registry card (기본 수치); nodes set their own. */
export const hasRegistryValues = (values: Record<string, string>) => Object.keys(valuePart(values)).length > 1;
/** The numbers a registered function may hold as its defaults: a node's, but a duration (the runtime refuses one in
 *  the registry outside a window's span, which is the registry's own setting). */
export const defaultFields = (op: string) => valueFields(op).filter(k => k !== 'duration');
/** A registered function with (on) or without its default numbers (docs/mockup-registry-values ①). On keeps the
 *  numbers it has, else writes the first at its default so the registry holds numbers (the others read as their
 *  defaults); off takes them all away and the senders' numbers alone count. */
export function withRegistryValues(values: Record<string, string>, on: boolean): Record<string, string> {
  if (on) {
    if (hasRegistryValues(values)) return values;
    const fields = defaultFields(values.op);
    const first = fields.includes('delay') ? 'delay' : fields[0];
    return first ? {...values, [first]: settingDefault[first] ?? '0'} : values;
  }
  const out = {...values};
  for (const k of valueFields(values.op)) delete out[k];
  return out;
}
/** Sets (or, with no values, clears) one node's numbers for a registry function. */
export function setNodeValues(
  w: Workspace,
  action: string,
  row: EventRow,
  fn: Effect,
  values?: Record<string, string>
): Workspace {
  const next = clone(w),
    a = next.actions.find(x => x.uid === action);
  if (!a) return w;
  const all = {...(a.config.eventValues ?? {})};
  const part = values && valuePart({...values, op: fn.values.op});
  // A full draw's damage is the default (runtime 0.12.303); values that are all defaults are none.
  if (part?.damage === '100') delete part.damage;
  if (part && Object.keys(part).length > 1) all[valueKey(row, fn)] = part;
  else delete all[valueKey(row, fn)];
  if (Object.keys(all).length) a.config.eventValues = all;
  else delete a.config.eventValues;
  return next;
}
/** Drops the numbers of functions the registry no longer has (or that now run another op). */
function pruneValues(w: Workspace) {
  const live = new Map<string, string>();
  for (const row of w.eventRegistry ?? []) for (const f of row.functions) live.set(valueKey(row, f), f.values.op);
  const prune = (a: Valued | undefined) => {
    const all = a?.config.eventValues;
    if (!all) return;
    for (const [k, v] of Object.entries(all)) if (live.get(k) !== v.op) delete all[k];
    if (!Object.keys(all).length) delete a!.config.eventValues;
  };
  for (const a of w.actions) prune(a);
}
/** Values pair with an event's functions by op, in order (runtime EventValuesMatch.h): a node that gives numbers to
 *  a later function of an op writes the earlier ones of that op too, with their defaults. */
export function eventValuesXml(w: Workspace, a: Valued): Xml | undefined {
  const events: Xml[] = [];
  for (const row of w.eventRegistry ?? []) {
    const given = row.functions.map(f => nodeValues(a, row, f));
    if (!given.some(Boolean)) continue;
    const last = new Map<string, number>();
    given.forEach((v, i) => v && last.set(row.functions[i].values.op, i));
    const dos = row.functions.flatMap((f, i) =>
      i <= (last.get(f.values.op) ?? -1) ? [node('Do', doAttrs(valuePart(given[i] ?? {op: f.values.op})))] : []
    );
    events.push(node('Event', {name: row.name}, dos));
  }
  return events.length ? node('EventValues', {}, events) : undefined;
}
/** An action's <EventValues>, matched to the registry's functions by op in order; values for an event or a function
 *  the registry does not hold are dropped, as the runtime drops them. */
export function readEventValues(n: Xml, rows: EventRow[], a: Valued) {
  shapeXml(n, [], ['Event']);
  const out: Record<string, Record<string, string>> = {};
  for (const e of n.children) {
    shapeXml(e, ['name'], ['Do']);
    const row = rows.find(r => eventKey(r.name) === eventKey(e.attrs.name ?? ''));
    const seen = new Map<string, number>();
    for (const d of e.children) {
      shapeXml(d, ['op', 'action', ...valueKeysAll]);
      const values = fromXmlOp(d.attrs);
      if (!values.op) throw Error(tr('EventValues Do.op: 필수 값'));
      const errors = valueErrors(values);
      if (errors.length) throw Error(`EventValues Do(${values.op}): ${errors[0]}`);
      const i = seen.get(values.op) ?? 0;
      seen.set(values.op, i + 1);
      const fn = row?.functions.filter(f => f.values.op === values.op)[i];
      if (row && fn) out[valueKey(row, fn)] = valuePart(values);
    }
  }
  if (Object.keys(out).length) a.config.eventValues = out;
}
// Every number a node may hold for some function: each op's value fields (a hand list here had missed the strike's
// and the 0.12.296 functions' numbers).
const valueKeysAll = [...new Set(eventOps.flatMap(op => valueFields(op)))];
/** Errors of a node's numbers for one function. */
export function valueErrors(v: Record<string, string>): string[] {
  const out: string[] = [];
  if (!eventOps.includes(v.op as EventOp)) out.push(tr('기능을 선택하세요.'));
  const allowed = new Set(valueFields(v.op));
  for (const k of valueKeysAll)
    if (v[k] !== undefined && v[k] !== '' && !allowed.has(k))
      out.push(tr('{key}은(는) 이 기능의 수치가 아닙니다.', {key: settingLabels[k] ?? k}));
  for (const [k, [min, max]] of Object.entries(numberRanges))
    if (
      v[k] !== undefined &&
      v[k] !== '' &&
      !(Number.isFinite(Number(v[k])) && Number(v[k]) >= min && Number(v[k]) <= max)
    )
      out.push(`${settingLabels[k]}: ${min}~${max}`);
  if (v.op === 'cost' && !Number(v.stamina) && !Number(v.magicka) && !Number(v.health))
    out.push(tr('스태미나, 매지카, 체력 중 하나를 넣으세요.'));
  if (v.op === 'timeOn' && !(v.factor ?? '').trim()) out.push(tr('배율을 넣으세요.'));
  return out;
}
const eventNameOk = (s: string) => !!s.trim() && s.length <= 256 && !/[|@\x00-\x1f]/.test(s);
export const eventKey = (name: string) => name.toLowerCase();
/** A registered function on a vanilla behavior event name runs across the whole game. An annotation
 *  "Name.payload" (SoundPlay.WPNSwingFx, StartAnimatedCamera.Camera3rd [Cam3]) is the vanilla event Name
 *  with a payload. */
export const vanillaName = (name: string) =>
  vanillaEvents.has(eventKey(name)) || vanillaEvents.has(eventKey(name.split('.')[0]));

/** The attributes of one <Do>. Defaults (target sender, from any) and settings the op does not use are left out. */
export function doAttrs(values: Record<string, string>, timed = false): Record<string, string> {
  const out: Record<string, string> = {};
  if (timed) out.at = values.at ?? '0';
  out.op = values.op;
  if (isMagic(values.op)) {
    out.op = 'magic';
    out.action = magicAction[values.op];
  }
  if (timed && values.target && values.target !== 'both') out.target = values.target;
  const used = new Set([...fieldsOf(values.op), ...(timed ? [] : registryFields(values.op))]);
  for (const k of settingKeys) if (used.has(k) && values[k] !== undefined && values[k] !== '') out[k] = values[k];
  // A shot's 100% is the runtime's default.
  if (out.damage === '100') delete out.damage;
  // No delay is the runtime's default. A registered function's delay="0" says its numbers are on (the runtime runs
  // the defaults); with another number written it says nothing more (11-30: Kyoshin_Kaze's strike wrote delay="0"
  // beside its radius).
  if (
    out.delay !== undefined &&
    Number(out.delay) === 0 &&
    (timed || Object.keys(valuePart(values)).some(k => k !== 'op' && k !== 'delay' && out[k] !== undefined))
  )
    delete out.delay;
  // A sound plays at the spine at full volume unless told; a file replaces a registered sound (runtime 0.12.296).
  if (values.op === 'sound') {
    if (out.bone === 'spine') delete out.bone;
    if (out.volume !== undefined && Number(out.volume) === 1) delete out.volume;
    if (out.file) {
      delete out.plugin;
      delete out.form;
    }
  }
  if (values.op === 'modEvent' && out.number !== undefined && Number(out.number) === 0) delete out.number;
  if (isGrip(values.op) && out.view === 'third') delete out.view;
  // A window without a span (runtime 11-02).
  if (windowOns.includes(values.op) && !Number(out.duration)) delete out.duration;
  if (values.op === 'strike') {
    // The choices' defaults are the runtime's; a fixed amount replaces the weapon's ratio; only an area has its
    // own settings (a registry's number-free part says nothing about the pick).
    for (const [k, choices] of Object.entries(strikeChoices)) if (out[k] === choices()[0][0]) delete out[k];
    if (out.amount !== undefined) delete out.ratio;
    if ((timed || values.pick !== undefined) && (values.pick ?? 'combatTarget') !== 'area')
      for (const k of strikeAreaKeys) delete out[k];
    if (out.duration === '0') delete out.duration;
    // A stagger's strength and a push's force (the registry's part knows the reaction; a node's numbers do not).
    const reaction = values.reaction ?? (timed ? 'none' : undefined);
    if (reaction !== undefined && reaction !== 'stagger') delete out.strength;
    if (reaction !== undefined && reaction !== 'push') delete out.force;
    if (out.strength !== undefined && Number(out.strength) === strikeStagger) delete out.strength;
    if (out.force !== undefined && Number(out.force) === strikePush) delete out.force;
    if (out.without !== undefined) {
      const left = new Set(out.without.split(','));
      out.without = strikeExtras()
        .map(([k]) => k)
        .filter(k => left.has(k))
        .join(',');
      if (!out.without) delete out.without;
    }
  }
  return out;
}
/** Chip text: the op and only what differs from the defaults. */
export function functionSummary(values: Record<string, string>): string {
  return [opInfo[values.op as EventOp]?.label ?? (values.op || tr('기능 선택')), ...functionParts(values)].join(' · ');
}
/** A function's settings without its name (a card item already titled by it): the defaults left out. */
export function functionParts(values: Record<string, string>): string[] {
  const parts: string[] = [];
  if (values.target && values.target !== 'both') parts.push(pairRoleLabels[values.target] ?? values.target);
  if (values.form) parts.push(values.form);
  if (values.op === 'sound' && values.file) parts.push(values.file.split(/[\\/]/).pop() ?? values.file);
  if (values.op === 'globalSet' && values.value !== undefined) parts.push('= ' + values.value);
  if (values.op === 'globalSet' && values.restore === 'end') parts.push(tr('끝나면 되돌림'));
  if ((values.op === 'modEvent' || values.op === 'animEvent' || values.op === 'attackDataOn') && values.name)
    parts.push(values.name);
  if (values.op === 'graphSet' && values.name) parts.push(values.name + ' = ' + (values.value ?? '0'));
  // A grip's hands, and its views when not third person only (docs/mockup-grip-hold).
  if (isGrip(values.op)) {
    if (values.hand) parts.push(gripLabel('hand', values.hand));
    if (values.view && values.view !== 'third') parts.push(gripLabel('view', values.view));
  }
  if (values.op === 'cost')
    parts.push(
      [
        values.stamina && tr('스태미나 ') + values.stamina,
        values.magicka && tr('매지카 ') + values.magicka,
        values.health && tr('체력 ') + values.health,
      ]
        .filter(Boolean)
        .join(' ') + (values.measure === 'percent' ? '%' : '') || '0'
    );
  if (values.op === 'timeOn' && values.factor) parts.push('×' + values.factor);
  if (windowOns.includes(values.op) && Number(values.duration))
    parts.push(tr('{seconds}초 동안', {seconds: values.duration}));
  if (values.op === 'shake' && (values.strength || values.duration))
    parts.push(tr('세기 {s} · {d}초', {s: values.strength || '1', d: values.duration || '0.5'}));
  if (values.op === 'fireArrow' && values.damage && values.damage !== '100')
    parts.push(tr('피해 {damage}%', {damage: values.damage}));
  if (values.op === 'ragdoll') {
    const d = values.direction || 'down';
    parts.push(ragdollLabels[d] ?? d, tr('힘 {f}', {f: values.force || String(ragdollForce[d] ?? 1)}));
  }
  if (values.op === 'strike') {
    const pick = values.pick ?? 'combatTarget';
    if (pick === 'area')
      parts.push(tr('범위 {angle}° {radius}', {angle: values.angle || '60', radius: values.radius || '150'}));
    else if (values.pick !== undefined) parts.push(strikeChoices.pick().find(([x]) => x === pick)?.[1] ?? pick);
    if (values.amount) parts.push(tr('고정 {amount}', {amount: values.amount}));
    else if (values.ratio) parts.push(tr('무기 {percent}%', {percent: String(Math.round(Number(values.ratio) * 100))}));
    if (Number(values.duration)) parts.push(tr('{seconds}초 동안', {seconds: values.duration}));
    if (values.reaction && values.reaction !== 'none')
      parts.push(strikeChoices.reaction().find(([x]) => x === values.reaction)?.[1] ?? values.reaction);
  }
  if (values.delay && Number(values.delay)) parts.push(tr('지연 ') + values.delay + tr('초'));
  return parts;
}

const nextId = (prefix: string, used: Iterable<string>) => {
  const ids = new Set(used);
  let i = 1;
  while (ids.has(prefix + i)) i++;
  return prefix + i;
};
const sameFunction = (a: Record<string, string>, b: Record<string, string>) =>
  JSON.stringify(doAttrs(a)) === JSON.stringify(doAttrs(b));

/** Adds a name (first spelling wins, case ignored) and, if given, a function unless an equal one is there. */
export function registerIn(rows: EventRow[], name: string, values?: Record<string, string>): EventRow {
  let row = rows.find(r => eventKey(r.name) === eventKey(name));
  if (!row) {
    row = {
      id: nextId(
        'event',
        rows.map(r => r.id)
      ),
      name,
      functions: [],
    };
    rows.push(row);
  }
  if (values && !row.functions.some(f => sameFunction(f.values, values)))
    row.functions.push({
      id: nextId(
        'fn',
        row.functions.map(f => f.id)
      ),
      values: {...values},
    });
  return row;
}

// ── Checks ──────────────────────────────────────────────────────────────────────────────────────
/** Errors of one function's values (a registry function, or a pair clip-time effect with `timed`). */
export function functionErrors(v: Record<string, string>, timed = false): string[] {
  const out: string[] = [];
  if (!eventOps.includes(v.op as EventOp)) out.push(tr('기능을 선택하세요.'));
  // A choice added and not made yet (11-02, unchosen).
  for (const k of ['pick', 'hit', 'hand', 'block', 'reaction', 'direction', 'bone', 'measure', 'target'])
    if (v[k] === '')
      out.push(tr('{label}: 선택하세요.', {label: k === 'target' ? tr('적용') : (settingLabels[k] ?? k)}));
  if (v.target !== undefined && v.target !== '' && !(timed && (pairRoles as readonly string[]).includes(v.target)))
    out.push(tr('적용 값이 잘못되었습니다.'));
  if (v.damage !== undefined && v.damage !== '' && v.op !== 'fireArrow') out.push(tr('피해 %는 활 발사에서만 씁니다.'));
  if (v.op === 'fireArrow' && v.delay !== undefined && v.delay !== '')
    out.push(tr('활 발사는 지연 없이 이벤트·시각에 바로 쏩니다.'));
  if (
    v.direction !== undefined &&
    v.direction !== '' &&
    !(v.op === 'ragdoll' && (ragdollDirections as readonly string[]).includes(v.direction))
  )
    out.push(tr('방향은 래그돌의 아래·위·앞·뒤·왼쪽·오른쪽입니다.'));
  if (v.force !== undefined && v.force !== '' && v.op !== 'ragdoll' && v.op !== 'strike')
    out.push(tr('힘은 래그돌·타격에서만 씁니다.'));
  for (const [k, choices] of Object.entries(strikeChoices))
    if (
      v[k] !== undefined &&
      v[k] !== '' &&
      !(v.op === 'strike' && choices().some(([x]) => x === v[k])) &&
      !(isGrip(v.op) && k === 'hand')
    )
      out.push(tr('{label}: 타격의 선택지가 아닙니다.', {label: settingLabels[k]}));
  // A grip names its hands (runtime 1.0.9), and its views when not third person.
  if (isGrip(v.op)) {
    if (v.hand === undefined) out.push(tr('잡기의 손을 선택하세요.'));
    else if (v.hand !== '' && !gripChoices.hand().some(([x]) => x === v.hand))
      out.push(tr('손은 오른손·왼손·양손입니다.'));
    if (v.view !== undefined && !gripChoices.view().some(([x]) => x === v.view))
      out.push(tr('인칭은 3인칭·1인칭·둘 다입니다.'));
  } else if (v.view !== undefined && v.view !== '') out.push(tr('인칭은 잡기 유지·잡기 풀기에서만 씁니다.'));
  for (const k of strikeNumberKeys)
    if (v[k] !== undefined && v[k] !== '' && v.op !== 'strike')
      out.push(tr('{label}: 타격에서만 씁니다.', {label: settingLabels[k]}));
  if (v.op === 'strike') {
    if (v.ratio && v.amount) out.push(tr('타격 피해는 무기 데미지 비율과 고정 피해 중 하나만 씁니다.'));
    if (
      (timed || v.pick !== undefined) &&
      (v.pick ?? 'combatTarget') !== 'area' &&
      strikeAreaKeys.some(k => v[k] !== undefined && v[k] !== '')
    )
      out.push(tr('반경·각·높이·감쇠·맞는 대상은 대상이 「범위」일 때만 씁니다.'));
    if (v.strength !== undefined && v.strength !== '' && !(Number(v.strength) <= 1))
      out.push(tr('경직 세기는 0~1입니다.'));
    const reaction = v.reaction ?? (timed ? 'none' : undefined);
    if (reaction !== undefined && reaction !== 'stagger' && v.strength !== undefined && v.strength !== '')
      out.push(tr('세기는 반응이 「경직」일 때만 씁니다.'));
    if (reaction !== undefined && reaction !== 'push' && v.force !== undefined && v.force !== '')
      out.push(tr('힘은 반응이 「밀쳐내기」일 때만 씁니다.'));
    const known = new Set(strikeExtras().map(([k]) => k));
    for (const k of (v.without ?? '').split(',').filter(Boolean))
      if (!known.has(k)) out.push(tr('따라오는 것에 없는 항목입니다: {name}', {name: k}));
  } else if (v.without !== undefined && v.without !== '') out.push(tr('따라오는 것은 타격에서만 씁니다.'));
  // A sound plays a file or a registered sound; a global and the magic effect name a form (runtime 0.12.296). A node's
  // numbers carry none of them.
  const registered = v.plugin !== undefined || v.form !== undefined;
  if (isMagic(v.op) || v.op === 'globalSet' || (v.op === 'sound' && registered)) {
    if (!v.plugin || /[\\/:]/.test(v.plugin)) out.push(tr('플러그인 파일 이름을 입력하세요.'));
    if (!/^(?:0x)?[\da-f]{1,8}$/i.test(v.form ?? '')) out.push(tr('16진수 폼 ID를 입력하세요.'));
  }
  if (v.op === 'sound' && v.file && registered) out.push(tr('소리는 파일과 등록 사운드 중 하나만 씁니다.'));
  if (v.op === 'sound' && !v.file && !registered) out.push(tr('소리 파일 또는 등록 사운드를 정하세요.'));
  if (v.file !== undefined && v.file !== '' && (v.op !== 'sound' || /^[a-z]:|^[\\/]|\.\./i.test(v.file)))
    out.push(tr('소리 파일은 Data 아래 상대 경로입니다(sound\\fx\\…\\a.wav).'));
  // The mod package holds the file at that path, which the game finds only in ASCII (modpack.rs sound_path).
  else if (v.op === 'sound' && v.file && /[^\x20-\x7e]/.test(v.file))
    out.push(
      tr(
        '소리 파일 경로는 영문·숫자·일반 기호만 씁니다. 한글 등은 게임이 파일을 찾지 못하니 파일·폴더 이름을 바꾸세요.'
      )
    );
  if (v.bone !== undefined && v.bone !== '' && !(v.op === 'sound' && soundBones().some(([b]) => b === v.bone)))
    out.push(tr('소리 위치를 선택하세요.'));
  if (v.restore !== undefined && !(v.op === 'globalSet' && v.restore === 'end'))
    out.push(tr('되돌림은 전역 값 설정에서만 씁니다.'));
  if (v.measure !== undefined && v.measure !== '' && !(v.op === 'cost' && v.measure === 'percent'))
    out.push(tr('단위는 자원 소모에서만 씁니다.'));
  if (v.op === 'modEvent' && !v.name?.trim()) out.push(tr('모드 이벤트 이름을 입력하세요.'));
  if (v.op === 'animEvent' && !/^[!-~]{1,256}$/.test(v.name ?? ''))
    out.push(tr('전달할 애니메이션 이벤트 이름을 공백 없이 입력하세요.'));
  // An attack data's event name (runtime 1.1.0): no blank or bar, at most 64 characters.
  if (v.op === 'attackDataOn' && !/^[!-{}~]{1,64}$/.test(v.name ?? ''))
    out.push(tr('공격 데이터 이름을 공백 없이 입력하세요(예: attackStartLeftHand).'));
  // A registered graph variable (runtime 1.2.0): the name as the variable registry takes it, and a value.
  if (v.op === 'graphSet' && !/^[A-Za-z0-9_]{1,64}$/.test(v.name ?? ''))
    out.push(tr('쓸 그래프 변수 이름을 입력하세요(변수 등록에 있는 이름, 영문·숫자·_ 1~64자).'));
  if (v.op === 'graphSet' && (v.value === undefined || v.value === ''))
    out.push(tr('그래프 변수에 쓸 값을 입력하세요.'));
  if (
    (v.name !== undefined &&
      v.op !== 'modEvent' &&
      v.op !== 'animEvent' &&
      v.op !== 'attackDataOn' &&
      v.op !== 'graphSet') ||
    (v.text !== undefined && v.op !== 'modEvent')
  )
    out.push(tr('이름·문자열은 모드 이벤트에서만 씁니다(이름은 애니메이션 이벤트 전달·공격 데이터 바꾸기에도).'));
  for (const [k, range] of Object.entries(numberRanges)) {
    const [min, max] = isSpan(v.op, k) ? spanRange : range;
    if (
      v[k] !== undefined &&
      v[k] !== '' &&
      !(Number.isFinite(Number(v[k])) && Number(v[k]) >= min && Number(v[k]) <= max)
    )
      out.push(`${isSpan(v.op, k) ? tr('지속 시간(초)') : settingLabels[k]}: ${min}~${max}`);
  }
  if (timed && isSpan(v.op, 'duration') && v.duration !== undefined && v.duration !== '')
    out.push(tr('지속 시간은 이벤트 등록에서만 씁니다.'));
  for (const k of booleanKeys)
    if (v[k] !== undefined && !['true', 'false'].includes(v[k]))
      out.push(tr('{v0}: 켬/끔 값 오류', {v0: settingLabels[k]}));
  if (timed && !(v.at !== undefined && v.at.trim() !== '' && Number(v.at) >= 0 && Number(v.at) <= 600))
    out.push(tr('시각은 0~600초입니다.'));
  return out;
}
export function registryIssues(w: Workspace): Issue[] {
  const out: Issue[] = [],
    rows = w.eventRegistry ?? [];
  const seen = new Set<string>();
  if (rows.length > 4096)
    out.push({level: 'error', node: 'eventRegistry', message: tr('이벤트 등록은 4096개까지입니다.')});
  const registered = new Set(rows.flatMap(r => r.functions.map(f => f.values.op)));
  for (const r of rows) {
    const where = (m: string) => `${r.name || tr('(이름 없음)')}: ${m}`;
    if (!eventNameOk(r.name))
      out.push({level: 'error', node: 'eventRegistry', message: where(tr('이벤트 이름이 잘못되었습니다.'))});
    if (seen.has(eventKey(r.name)))
      out.push({
        level: 'error',
        node: 'eventRegistry',
        message: where(tr('같은 이벤트가 두 번 등록되었습니다(대소문자 무시).')),
      });
    seen.add(eventKey(r.name));
    if (r.functions.length > 64)
      out.push({level: 'error', node: 'eventRegistry', message: where(tr('기능은 64개까지입니다.'))});
    for (const f of r.functions)
      for (const m of functionErrors(f.values)) out.push({level: 'error', node: 'eventRegistry', message: where(m)});
    if (r.functions.length && vanillaName(r.name))
      out.push({
        level: 'warning',
        node: 'eventRegistry',
        message: where(
          tr(
            '바닐라·흔한 이벤트 이름입니다. 등록한 기능이 게임 전체 애니메이션에서 실행됩니다. 모드 고유 접두어를 권장합니다.'
          )
        ),
      });
    const ops = new Map<string, string>();
    for (const f of r.functions) {
      const attrs = JSON.stringify(doAttrs(f.values));
      if (ops.has(f.values.op) && ops.get(f.values.op) !== attrs)
        out.push({
          level: 'warning',
          node: 'eventRegistry',
          message: where(tr('{v0}을(를) 다른 설정으로 두 번 실행합니다.', {v0: opInfo[f.values.op as EventOp]?.label})),
        });
      ops.set(f.values.op, attrs);
    }
    for (const f of r.functions) {
      const off = opInfo[f.values.op as EventOp]?.lasting;
      if (off && !registered.has(off))
        out.push({
          level: 'warning',
          node: 'eventRegistry',
          message: where(
            tr(
              '켜 두는 기능({label})의 짝 기능({label1})이 등록되지 않았습니다. 동작 종료·사망·래그돌·불러오기 때만 해제됩니다.',
              {label: opInfo[f.values.op as EventOp].label, label1: opInfo[off].label}
            )
          ),
        });
    }
  }
  return out;
}

// ── XML ─────────────────────────────────────────────────────────────────────────────────────────
export function registryXml(w: Workspace): Xml | undefined {
  const rows = w.eventRegistry ?? [];
  if (!rows.length) return undefined;
  return node(
    'EventRegistry',
    {},
    rows.map(r =>
      node(
        'Event',
        {name: r.name},
        // The numbers are the nodes' (<EventValues>, runtime 0.12.281); numbers a registry function holds itself
        // are its defaults (runtime 1.1.0) and are written back as read.
        r.functions.map(f => node('Do', doAttrs({...registryPart(f.values), ...valuePart(f.values)})))
      )
    )
  );
}
const eventDoAttrs = functionKeys;
/** One <Do> of a registered event, or (`timed`) of a pair's <Effects>. */
export function readDo(n: Xml, timed: boolean): Record<string, string> {
  shapeXml(n, [...(timed ? timedKeys : eventDoAttrs), 'action']);
  const values = fromXmlOp(n.attrs);
  if (!values.op) throw Error(tr('Do.op: 필수 값'));
  // A registered function's numbers are the nodes' (<EventValues>, runtime 0.12.281); any it holds itself are its
  // defaults (runtime 1.1.0), checked as a node's are.
  if (!timed && valueFields(values.op).some(k => values[k] !== undefined)) {
    const wrong = valueErrors(valuePart(values));
    if (wrong.length) throw Error(`Do(${values.op}): ${wrong[0]}`);
  }
  if (values.form) values.form = values.form.replace(/^0x/i, '');
  const errors = functionErrors(values, timed);
  if (errors.length) throw Error(`Do(${values.op}): ${errors[0]}`);
  return values;
}
export function readRegistry(r: Xml, rows: EventRow[]) {
  shapeXml(r, [], ['Event']);
  const names = new Set<string>();
  for (const e of r.children) {
    shapeXml(e, ['name'], ['Do', 'QTE']);
    const name = e.attrs.name ?? '';
    if (!eventNameOk(name)) throw Error(tr('Event.name: 이벤트 이름이 잘못되었습니다: ') + name);
    if (names.has(eventKey(name))) throw Error(tr('같은 이벤트를 두 번 등록했습니다: ') + name);
    names.add(eventKey(name));
    // An event that only starts QTEs (runtime 0.12.248) is no registry row: its QTE cards carry it (qte.ts
    // readEventQtes), and writing them back gives the same <Event>.
    const dos = e.children.filter(d => d.name === 'Do');
    if (!dos.length && e.children.some(d => d.name === 'QTE')) continue;
    registerIn(rows, name);
    for (const d of dos) registerIn(rows, name, readDo(d, false));
  }
}

// ── Uses: where this project refers to an event by name ─────────────────────────────────────────
/** An event moment of the project that may name an event (or fall back to a clip time). */
export type EventSlot = {
  label: string;
  node: string;
  mark: Mark;
  /** The action whose clip the moment belongs to, the clip when it is one clip's, and the label as that
   *  action's own card shows it (without the action's name). */
  owner?: string;
  step?: string;
  local?: string;
};
const outcomeLabels: Record<string, string> = {
  get success() {
    return tr('성공');
  },
  get failure() {
    return tr('실패');
  },
  get perfect() {
    return tr('완벽');
  },
};
const playNode = (w: Workspace, uid: string, step?: string) => {
  const a = w.actions.find(a => a.uid === uid);
  return animId(uid, 'clip_' + (step ?? a?.config.entry ?? ''));
};
/** Every moment that accepts an event in format 3. `mark` points into `w`: mutate a clone. */
export function eventSlots(w: Workspace): EventSlot[] {
  const out: EventSlot[] = [];
  for (const a of w.actions) {
    const p = a.config,
      name = p.name || p.actionId,
      hkx = playNode(w, a.uid),
      first = out.length;
    out.push({
      label: tr('종료 시점 · {name}', {name}),
      node: hkx,
      mark: p.exit,
      local: tr('종료 시점'),
    });
    if (p.recovery.enabled)
      out.push({
        label: tr('이동키 취소 · {name}', {name}),
        node: hkx,
        mark: p.recovery.at,
        local: tr('이동키 취소'),
      });
    for (const s of p.steps)
      if (s.recovery)
        out.push({
          label: tr('이동키 취소 · {name} · {label}', {name, label: s.label}),
          node: playNode(w, a.uid, s.id),
          mark: s.recovery.at,
          step: s.id,
          local: tr('이동키 취소'),
        });
    for (const [step, win] of Object.entries(a.clipWindows ?? {})) {
      const node = playNode(w, a.uid, step);
      out.push({
        label: tr('감지 창 시작 · {name} {step}', {name, step}),
        node,
        mark: win.open,
        step,
        local: tr('감지 창 시작'),
      });
      out.push({
        label: tr('감지 창 끝 · {name} {step}', {name, step}),
        node,
        mark: win.close,
        step,
        local: tr('감지 창 끝'),
      });
    }
    if (p.carryRelease)
      out.push({
        label: tr('대상 놓기 · {name}', {name}),
        node: hkx,
        mark: p.carryRelease.at,
        local: tr('대상 놓기'),
      });
    for (const slot of out.slice(first)) slot.owner = a.uid;
  }
  for (const l of w.links)
    if (l.window) {
      const from = w.actions.find(a => a.uid === l.from)?.config.name ?? l.from,
        to = w.actions.find(a => a.uid === l.to)?.config.name ?? l.to,
        node = 'transition:' + l.id;
      out.push({
        label: tr('연결 감지 시작 · {from}→{to}', {from, to}),
        node,
        mark: l.open,
        owner: l.from,
        local: tr('연결 감지 시작 · → {to}', {to}),
      });
      out.push({
        label: tr('연결 감지 끝 · {from}→{to}', {from, to}),
        node,
        mark: l.close,
        owner: l.from,
        local: tr('연결 감지 끝 · → {to}', {to}),
      });
    }
  for (const q of w.qtes ?? [])
    out.push({
      label: tr('QTE 시작 · {v0}', {v0: qteName(w, q)}),
      node: qteCard(w, q),
      mark: q.at,
      owner: q.owner,
      step: q.step || undefined,
      local: qteLocal(tr('QTE 시작'), q),
    });
  return out;
}
const actionName = (w: Workspace, uid: string) => {
  const c = w.actions.find(a => a.uid === uid)?.config;
  return c ? c.name || c.actionId : uid;
};
// A QTE keeping its default name "QTE" is named by its action alone.
const ownQteName = (q: {name: string}) => (q.name.trim().toUpperCase() === 'QTE' ? '' : q.name.trim());
const qteName = (w: Workspace, q: {owner: string; name: string}) =>
  [actionName(w, q.owner), ownQteName(q)].filter(Boolean).join(' · ');
// A grouped QTE is drawn as its group's first card (graph/qteGroups.ts qteVisualId).
const qteCard = (w: Workspace, q: {id: string; group?: string}) =>
  'qte:' + (q.group ? (w.qtes ?? []).find(x => x.group === q.group)!.id : q.id);
const qteLocal = (kind: string, q: {name: string}) => [kind, ownQteName(q)].filter(Boolean).join(' · ');
/** One reference to an event: `name` is its spelling there, `owner`/`step` the action (and clip) whose
 *  playback uses it. */
export type EventUse = {
  name: string;
  label: string;
  node: string;
  owner?: string;
  step?: string;
  local?: string;
};
/** The uses an action's own clip card lists: only that action's (and, for one clip's, that clip's), by
 *  their card label, repeats merged ("×2"). */
export function ownUseLabels(uses: EventUse[], owner: string, step: string | undefined): string[] {
  const own = uses.filter(u => u.owner === owner && (!u.step || !step || u.step === step));
  return groupUses(own, u => u.local ?? u.label).map(g => g.text);
}
/** An event's uses on its one registry line (docs/mockup-registry-oneline A): each label without the event's own
 *  name ("시작 트리거 · X" on X is "시작 트리거"), repeats counted ("×2"), and a kind used at several different
 *  places as its count ("카메라 복구 · 14곳"). */
export function shortUses(name: string, uses: EventUse[]): string[] {
  const own = ' · ' + name;
  const kinds = new Map<string, string[]>();
  for (const u of uses) {
    const label = u.label.endsWith(own) ? u.label.slice(0, -own.length) : u.label;
    const kind = label.split(' · ')[0];
    kinds.set(kind, [...(kinds.get(kind) ?? []), label]);
  }
  return [...kinds].map(([kind, labels]) =>
    new Set(labels).size > 1
      ? tr('{kind} · {n}곳', {kind, n: labels.length})
      : labels.length > 1
        ? `${labels[0]} ×${labels.length}`
        : labels[0]
  );
}
/** The kind of card a use sits on, from its node: the colour its words take on the registry card. */
export type UseKind = 'qte' | 'start' | 'link' | 'hkx';
export const useKind = (node: string): UseKind =>
  node.startsWith('qte:')
    ? 'qte'
    : node.startsWith('startCard:')
      ? 'start'
      : node.startsWith('transition:')
        ? 'link'
        : 'hkx';
/** The card kind of each of shortUses' texts, in their order. */
export function shortUseKinds(uses: EventUse[]): UseKind[] {
  const kinds = new Map<string, UseKind>();
  for (const u of uses) {
    const kind = u.label.split(' · ')[0];
    if (!kinds.has(kind)) kinds.set(kind, useKind(u.node));
  }
  return [...kinds.values()];
}
/** Uses with the same label, in first-seen order; `text` adds the count ("×21") when repeated. */
export type UseGroup = {label: string; text: string; uses: EventUse[]};
export function groupUses(uses: EventUse[], labelOf = (u: EventUse) => u.label): UseGroup[] {
  const groups = new Map<string, EventUse[]>();
  for (const u of uses) {
    const label = labelOf(u);
    groups.set(label, [...(groups.get(label) ?? []), u]);
  }
  return [...groups].map(([label, list]) => ({
    label,
    text: list.length > 1 ? `${label} ×${list.length}` : label,
    uses: list,
  }));
}
/** Every use of each event name (lowercase key): moments naming it and the fixed event references. */
export function eventUses(w: Workspace): Map<string, EventUse[]> {
  const uses = new Map<string, EventUse[]>();
  const add = (name: string | null | undefined, use: Omit<EventUse, 'name'>) => {
    if (!name) return;
    const list = uses.get(eventKey(name)) ?? [];
    list.push({name, ...use});
    uses.set(eventKey(name), list);
  };
  for (const s of eventSlots(w))
    if (s.mark.basis === 'event')
      add(s.mark.event, {label: s.label, node: s.node, owner: s.owner, step: s.step, local: s.local});
  // A start card on an event (format 6): the event starts what it goes to.
  for (const s of w.starts)
    if (s.mode === 'event')
      add(s.event, {
        label: tr('시작 트리거 · {name}', {name: s.event}),
        node: 'startCard:' + s.uid,
        owner: s.to && 'action' in s.to ? s.to.action : '',
        local: tr('시작 트리거'),
      });
  for (const a of w.actions) {
    const p = a.config,
      name = p.name || p.actionId;
    if (a.cameraEnabled && a.camera?.restore === 'event')
      add(cameraReset(w, a.camera), {
        label: tr('카메라 복구 · {name}', {name}),
        node: playNode(w, a.uid),
        owner: a.uid,
        local: tr('페어 카메라 복구'),
      });
  }
  for (const l of w.links)
    if (l.mode === 'event') {
      const from = w.actions.find(a => a.uid === l.from)?.config.name ?? l.from,
        to = w.actions.find(a => a.uid === l.to)?.config.name ?? l.to;
      add(l.event, {
        label: tr('전환 수신 · {from} → {to}', {from, to}),
        node: 'transition:' + l.id,
        owner: l.from,
        local: tr('전환 수신 · → {to}', {to}),
      });
    }
  for (const q of w.qtes ?? []) {
    const owner = {node: qteCard(w, q), owner: q.owner, step: q.step || undefined};
    add(q.stopEvent, {label: tr('QTE 중지 · {v0}', {v0: qteName(w, q)}), ...owner, local: qteLocal(tr('QTE 중지'), q)});
    for (const [outcome, r] of Object.entries(q.results))
      if (r.mode === 'event') {
        const kind = tr('QTE {v0} 시 보냄', {v0: outcomeLabels[outcome] ?? outcome});
        add(r.event, {label: `${kind} · ${qteName(w, q)}`, ...owner, local: qteLocal(kind, q)});
      }
  }
  return uses;
}
// ── The registry node's rows ────────────────────────────────────────────────────────────────────
/** A row of the registry node: a stored registration, or a name the project only refers to. */
export type RegistryEntry = {name: string; row?: EventRow; uses: EventUse[]};
export function registryEntries(w: Workspace): RegistryEntry[] {
  const uses = eventUses(w),
    out: RegistryEntry[] = [],
    seen = new Set<string>();
  for (const row of w.eventRegistry ?? []) {
    seen.add(eventKey(row.name));
    out.push({name: row.name, row, uses: uses.get(eventKey(row.name)) ?? []});
  }
  const referenced = [...uses.entries()]
    .filter(([key]) => !seen.has(key))
    .map(([, list]) => ({name: list[0].name, uses: list}))
    .sort((a, b) => a.name.localeCompare(b.name));
  out.push(...referenced);
  return out;
}

// ── Edits ───────────────────────────────────────────────────────────────────────────────────────
const withRows = (w: Workspace, fn: (rows: EventRow[]) => void): Workspace => {
  const next = clone(w),
    rows = next.eventRegistry ?? [];
  fn(rows);
  next.eventRegistry = rows.length ? rows : undefined;
  if (!next.eventRegistry) delete next.eventRegistry;
  pruneValues(next);
  return next;
};
export function addEventRow(w: Workspace, name: string): Workspace {
  if (!eventNameOk(name)) throw Error(tr('이벤트 이름이 잘못되었습니다.'));
  if ((w.eventRegistry ?? []).some(r => eventKey(r.name) === eventKey(name)))
    throw Error(tr('이미 등록된 이벤트입니다.'));
  return withRows(w, rows => registerIn(rows, name));
}
export const newEventName = (w: Workspace) =>
  nextId('NewEvent', [...(w.eventRegistry ?? []).map(r => r.name), ...eventUses(w).keys()]);
export function removeEventRow(w: Workspace, id: string): Workspace {
  const row = w.eventRegistry?.find(r => r.id === id);
  if (!row) return w;
  const used = eventUses(w).get(eventKey(row.name)) ?? [];
  if (used.length)
    throw Error(tr('용도에서 쓰는 이벤트입니다. 먼저 참조를 바꾸세요: ') + used.map(u => u.label).join(', '));
  return withRows(w, rows =>
    rows.splice(
      rows.findIndex(r => r.id === id),
      1
    )
  );
}
/** Renames a registration and every reference to it (case ignored), in the settings kept for an action's other kind
 *  (variants) too: they come back when its kind is switched. */
export function renameEvent(w: Workspace, oldName: string, name: string): Workspace {
  if (!eventNameOk(name)) throw Error(tr('이벤트 이름이 잘못되었습니다.'));
  const clash = registryEntries(w).some(
    e => eventKey(e.name) === eventKey(name) && eventKey(e.name) !== eventKey(oldName)
  );
  if (clash) throw Error(tr('이미 있는 이벤트 이름입니다.'));
  const next = clone(w),
    key = eventKey(oldName);
  for (const r of next.eventRegistry ?? []) if (eventKey(r.name) === key) r.name = name;
  const kept = next.actions.flatMap(a => Object.values(a.variants).map(v => ({...v, uid: a.uid}) as Action));
  for (const s of eventSlots({...next, actions: [...next.actions, ...kept]}))
    if (s.mark.basis === 'event' && eventKey(s.mark.event) === key) s.mark.event = name;
  const same = (v: string | undefined) => !!v && eventKey(v) === key;
  for (const s of next.starts) if (s.mode === 'event' && same(s.event)) s.event = name;
  for (const a of [...next.actions, ...kept]) if (a.camera && same(a.camera.reset)) a.camera.reset = name;
  if (same(next.globals.cameraReset ?? undefined)) next.globals.cameraReset = name;
  for (const l of next.links) if (same(l.event)) l.event = name;
  for (const q of next.qtes ?? []) {
    if (same(q.stopEvent)) q.stopEvent = name;
    for (const r of Object.values(q.results)) if (r.mode === 'event' && same(r.event)) r.event = name;
  }
  return next;
}
export function setFunctions(w: Workspace, name: string, functions: Effect[]): Workspace {
  return withRows(w, rows => {
    const row = registerIn(rows, name);
    row.functions = functions;
  });
}
/** A function added to an event: its kind '' until the user picks one (11-02: nothing is chosen for them). */
export function addFunction(w: Workspace, name: string, op: EventOp | '' = ''): Workspace {
  return withRows(w, rows => {
    const row = registerIn(rows, name);
    row.functions.push({
      id: nextId(
        'fn',
        row.functions.map(f => f.id)
      ),
      values: {op, ...unchosen(op)},
    });
  });
}
/** What a function starts with when added or given another kind (11-02): its choices left for the user — a strike's
 *  whom and how, a ragdoll's direction, a sound's place, a cost's unit, and in a pair the actor it applies to. Read from
 *  a file, a choice left out is the runtime's default instead and shows as that. */
export function unchosen(op: string, pair = false): Record<string, string> {
  const fields = fieldsOf(op);
  return {
    ...(op === 'strike' ? {pick: '', hand: '', block: '', reaction: ''} : {}),
    ...(isGrip(op) ? {hand: ''} : {}),
    ...Object.fromEntries(['direction', 'bone', 'measure'].filter(k => fields.includes(k)).map(k => [k, ''])),
    ...(pair && op && !opInfo[op as EventOp]?.player ? {target: ''} : {}),
  };
}
