// The locomotion (<Locomotion>, runtime 1.1.6; runtime/LadderSpec.h): with it every weapon state keeps its direction
// through a stop, cross-blends a turn to the opposite way and blends a walking turn (LOCOMOTION_FEATURES). It declares
// only the weapon kinds that get a locomotion tree of their own (<Tree>), the sets it leaves vanilla (<Except>) and the
// walk and the run apart from each other, each at a speed of its own (<Walk>, <Run>, runtime 1.2.0). Read and checked
// as the runtime's XmlV2 Locomotion() reads it (its messages), written back the same way; one card on the canvas edits
// it (graph/LocomotionCard.tsx).
import type {Xml} from './xml.ts';
import {node, shapeXml} from './xml.ts';
import type {Issue} from './model.ts';
import {tr} from './i18n/korean.ts';
import {ownTreeFiles} from './ownTreeFiles.ts';

/** The runtime's set names (runtime/LadderSpec.h kSets), in its order. */
export const LADDER_SETS = [
  '1HM',
  '2HM',
  '2HW',
  'H2H',
  'Bow',
  'CrossBow',
  'Magic',
  'MagicCast',
  'Sheathed',
  'Sneak',
  'Block1HM',
  'Block2HM',
  'BlockBow',
  'BlockSneak',
  'Block2HW',
  'BlockH2H',
] as const;
export type LadderSet = (typeof LADDER_SETS)[number];
/** The weapon kinds that move with another kind's tree in vanilla (runtime/LadderSpec.h kTreeKinds): two-handed
 *  axes and hammers (the 2HM tree) and unarmed (the 1HM tree). */
export const TREE_WEAPONS = ['2HW', 'H2H'] as const;
export type TreeWeapon = (typeof TREE_WEAPONS)[number];
/** `own`: a copy of the other kind's tree playing the weapon's own files. `2HM` (2HW only): the 2HM tree whole. */
export type TreeUse = 'own' | '2HM';
type TreeKind = {from: LadderSet; set: LadderSet; blockFrom: LadderSet; blockSet: LadderSet; shared: boolean};
export const TREE_KINDS: Record<TreeWeapon, TreeKind> = {
  '2HW': {from: '2HM', set: '2HW', blockFrom: 'Block2HM', blockSet: 'Block2HW', shared: true},
  H2H: {from: '1HM', set: 'H2H', blockFrom: 'Block1HM', blockSet: 'BlockH2H', shared: false},
};
export type Locomotion = {
  /** Per weapon kind, how it moves: absent = vanilla. */
  trees?: Partial<Record<TreeWeapon, TreeUse>>;
  /** The sets left vanilla (<Except set>); absent = none. */
  except?: LadderSet[];
  /** Walking apart from running (<Walk speed blend>, runtime 1.2.0 core/GaitSplit.h); absent = vanilla's mix. */
  walk?: GaitSplit;
  /** Running apart from walking (<Run speed blend>), the same way. */
  run?: GaitSplit;
};
/** Everyone's speed in that gait (units per second, every direction) and the seconds a file made at it, one with the
 *  gait's annotation (GAITS), takes to blend with the other gait. */
export type GaitSplit = {speed: number; blend: number};
/** The two gaits, in the order they are written: the element, the annotation a file of it plays alone with, and the
 *  speed a new declaration starts with. */
export const GAITS = {
  walk: {element: 'Walk', annotation: 'AI_WalkSplit', speed: 120},
  run: {element: 'Run', annotation: 'AI_RunSplit', speed: 320},
} as const;
export type Gait = keyof typeof GAITS;
export const GAIT_NAMES = Object.keys(GAITS) as Gait[];
/** The ranges the runtime takes (XmlV2 Locomotion), and the blend it uses when the file has none. */
export const GAIT_SPEED = {min: 1, max: 1000};
export const GAIT_BLEND = {min: 0, max: 2, initial: 0.3};
/** What the runtime adds to every set the declaration covers, with nothing to set (runtime core/LocomotionDrive:
 *  TurnStep, WalkFollow, the turn events). The card lists them read-only (docs/mockup-stance-remove 4). */
export const LOCOMOTION_FEATURES = () => [
  {
    name: tr('멈출 때 방향 유지'),
    value: tr('멈추는 동안 가던 방향 애니메이션'),
    hint: tr(
      '바닐라는 멈추는 동안 방향 값이 바뀌어 다른 방향 애니메이션을 훑고 지나갑니다. 이동 선언이 있으면 멈출 때 가던 방향을 유지합니다.'
    ),
  },
  {
    name: tr('반대 방향 전환'),
    value: tr('그 순간 자세에서 0.2초 교차 블렌드'),
    hint: tr('앞↔뒤, 좌↔우로 돌 때 다른 방향을 거치지 않고 그 순간의 자세에서 0.2초 동안 섞습니다.'),
  },
  {
    name: tr('걷는 중 방향 전환'),
    value: tr('0.15초에 걸쳐 방향 사이를 섞음'),
    hint: tr(
      '게임은 걸을 때도 방향 값을 0.08초 만에 바꿔 방향이 끊겨 보입니다. 걷는 속도(초당 60~200)에서는 방향 블렌드가 0.15초 시간 상수로 따라갑니다. 달리기·출발·정지·반대 방향 전환은 그대로입니다.'
    ),
  },
  {
    name: tr('달리다 반대 키'),
    value: tr('AI_Turn_* 이벤트 (하체 전환 동작용)'),
    hint: tr(
      '플레이어가 달리다 반대 키를 누르면 AI_Turn_RightToLeft·AI_Turn_LeftToRight·AI_Turn_ForwardToBack·AI_Turn_BackToForward 이벤트를 보냅니다. 이 이벤트로 시작하는 동작(부위: 하체)을 만들면 방향 전환 동작이 됩니다. 받는 동작이 없으면 아무 일도 없습니다.'
    ),
  },
];
/** The one file the runtime reads the locomotion from: SKSE/Plugins/AnimationInjector/Locomotion/Locomotion.xml
 *  (runtime/LadderSpec.h kLocomotionFile). Two mods' files meet at that path, so the mod manager's priority picks one
 *  whole; a <Locomotion> in any other file is not read. This is the folder's and the file's name. */
export const LOCOMOTION_FILE = 'Locomotion';
/** The canvas card of the project's ladders (graph/flat.ts). */
export const LOCOMOTION_NODE = 'locomotion';

const isSet = (s: string): s is LadderSet => (LADDER_SETS as readonly string[]).includes(s);
const isWeapon = (s: string): s is TreeWeapon => (TREE_WEAPONS as readonly string[]).includes(s);

export const setLabel = (s: LadderSet): string =>
  ({
    '1HM': tr('한손·맨손'),
    '2HM': tr('양손검'),
    '2HW': tr('양손 도끼·망치'),
    H2H: tr('맨손'),
    Bow: tr('활'),
    CrossBow: tr('석궁'),
    Magic: tr('마법 준비'),
    MagicCast: tr('시전하며 이동'),
    Sheathed: tr('무기 넣음'),
    Sneak: tr('잠행'),
    Block1HM: tr('막기 · 한손·맨손·마법'),
    Block2HM: tr('막기 · 양손'),
    BlockBow: tr('막기 · 활·석궁'),
    BlockSneak: tr('막기 · 잠행'),
    Block2HW: tr('막기 · 양손 도끼·망치'),
    BlockH2H: tr('막기 · 맨손'),
  })[s];
export const isBlockSet = (s: LadderSet) => s.startsWith('Block');
/** The weapon whose own tree a set's blenders belong to (the runtime makes them only with <Tree use="own">). */
export const treeWeaponOf = (s: LadderSet): TreeWeapon | undefined =>
  TREE_WEAPONS.find(w => TREE_KINDS[w].set === s || TREE_KINDS[w].blockSet === s);
export const treeUse = (l: Locomotion | undefined, weapon: TreeWeapon): TreeUse | undefined => l?.trees?.[weapon];
/** No declaration at all. A declaration with nothing in it is every set (<Locomotion/>). */
export const locomotionEmpty = (l: Locomotion | undefined) => !l;
/** Whether the runtime splits the set's blenders (runtime/LadderSpec.h Applies): not excepted, and for an own tree's
 *  set, that weapon has its own tree. */
export const setApplies = (l: Locomotion | undefined, s: LadderSet): boolean => {
  if (!l || l.except?.includes(s)) return false;
  const weapon = treeWeaponOf(s);
  return !weapon || treeUse(l, weapon) === 'own';
};
/** The sets the declaration covers, in the runtime's order. */
export const ladderSets = (l: Locomotion | undefined): LadderSet[] => LADDER_SETS.filter(s => setApplies(l, s));
/** The sets the game has with this declaration: all but an own tree's sets without that tree. */
export const offeredSets = (l: Locomotion | undefined): LadderSet[] =>
  LADDER_SETS.filter(s => {
    const weapon = treeWeaponOf(s);
    return !weapon || treeUse(l, weapon) === 'own';
  });

const required = (n: Xml, key: string) => {
  const s = n.attrs[key];
  if (!s) throw Error(tr('{name}.{k}: 필수 값', {name: n.name, k: key}));
  return s;
};

type Range = {min: number; max: number};
const inRange = (v: unknown, {min, max}: Range): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
const numeric = (s: string, range: Range) => {
  const v = /^-?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(s) ? Number(s) : NaN;
  if (!inRange(v, range)) throw Error(tr('숫자 범위 또는 형식 오류: ') + s);
  return v;
};

/** <Locomotion> as the runtime reads it; throws its message on what it refuses. */
export function readLocomotion(n: Xml): Locomotion {
  shapeXml(n, [], ['Tree', 'Except', 'Walk', 'Run']);
  const out: Locomotion = {};
  for (const t of n.children.filter(c => c.name === 'Tree')) {
    shapeXml(t, ['weapon', 'use']);
    const weapon = required(t, 'weapon'),
      use = required(t, 'use');
    if (!isWeapon(weapon)) throw Error(tr('weapon은 2HW 또는 H2H입니다: ') + weapon);
    if (use !== 'own' && use !== '2HM') throw Error(tr('use는 own 또는 2HM입니다: ') + use);
    if (use === '2HM' && !TREE_KINDS[weapon].shared) throw Error(tr('use="2HM"은 weapon="2HW"에만 씁니다'));
    if (out.trees?.[weapon]) throw Error(tr('같은 weapon을 두 번 지정했습니다: ') + weapon);
    (out.trees ??= {})[weapon] = use;
  }
  for (const e of n.children.filter(c => c.name === 'Except')) {
    shapeXml(e, ['set']);
    const set = required(e, 'set');
    if (!isSet(set)) throw Error(tr('set은 {sets} 중 하나입니다: ', {sets: LADDER_SETS.join(', ')}) + set);
    if (out.except?.includes(set)) throw Error(tr('같은 set을 두 번 뺐습니다: ') + set);
    (out.except ??= []).push(set);
  }
  for (const gait of GAIT_NAMES)
    for (const split of n.children.filter(c => c.name === GAITS[gait].element)) {
      shapeXml(split, ['speed', 'blend']);
      if (out[gait]) throw Error(tr('<{name}>는 하나만 씁니다', {name: split.name}));
      out[gait] = {
        speed: numeric(required(split, 'speed'), GAIT_SPEED),
        blend: split.attrs.blend === undefined ? GAIT_BLEND.initial : numeric(split.attrs.blend, GAIT_BLEND),
      };
    }
  return out;
}

/** <Locomotion> to write; none without a declaration. Trees, the excepted sets in the runtime's order, the gaits. */
export function locomotionXml(l: Locomotion | undefined): Xml | undefined {
  if (!l) return undefined;
  const trees = TREE_WEAPONS.filter(w => l.trees?.[w]).map(w => node('Tree', {weapon: w, use: l.trees![w]}));
  const except = LADDER_SETS.filter(s => l.except?.includes(s)).map(s => node('Except', {set: s}));
  const gaits = GAIT_NAMES.filter(g => l[g]).map(g => node(GAITS[g].element, {speed: l[g]!.speed, blend: l[g]!.blend}));
  return node('Locomotion', {}, [...trees, ...except, ...gaits]);
}

const fileKey = (clip: string) => clip.replaceAll('\\', '/').toLowerCase();
/** A file of a weapon's own tree (<Tree use="own">): its clip path, its group and the source it has. */
export type TreeFile = {
  weapon: TreeWeapon;
  clip: string;
  name: string;
  group: 'walk' | 'run' | 'strafe';
  localPath: string;
};
export const isTreeFile = (clip: string) =>
  TREE_WEAPONS.some(w => ownTreeFiles[w].some(f => fileKey(f.clip) === fileKey(clip)));
type WithFiles = {locomotion?: Locomotion; assets: {clip: string; localPath: string}[]};
/** The files the runtime looks for with the weapon's own tree (ownTreeFiles.ts), each with its source
 *  in the HKX library (`assets`); none unless the weapon has its own tree. A file without a source is not an error:
 *  the runtime plays the source kind's file in its place. */
export function treeFiles(w: WithFiles, weapon: TreeWeapon): TreeFile[] {
  if (treeUse(w.locomotion, weapon) !== 'own') return [];
  return ownTreeFiles[weapon].map(f => ({
    ...f,
    weapon,
    name: f.clip.split('\\').at(-1)!,
    localPath: w.assets.find(a => fileKey(a.clip) === fileKey(f.clip))?.localPath ?? '',
  }));
}
/** Every own tree's files. */
export const allTreeFiles = (w: WithFiles): TreeFile[] => TREE_WEAPONS.flatMap(weapon => treeFiles(w, weapon));
/** Which foot sync annotations an own tree's file lacks. The runtime takes such a file's foot timing and footsteps
 *  from its own FootLeft and FootRight annotations alone (OwnLocomotion), so both must be there. */
export function missingFeet(annotations: {text: string}[]): string[] {
  const has = (name: string) => annotations.some(a => a.text.split('|')[0].trim().toLowerCase() === name.toLowerCase());
  return ['FootLeft', 'FootRight'].filter(name => !has(name));
}

/** Whether a file of the gait plays with none of the other mixed in under <Walk> or <Run> (runtime core/GaitSplit.cpp:
 *  the whole annotation, ignoring case). */
export const playsAlone = (gait: Gait, annotations: {text: string}[]) =>
  annotations.some(a => a.text.toLowerCase() === GAITS[gait].annotation.toLowerCase());

/** What the runtime would refuse (the same rules as readLocomotion). */
export function locomotionIssues(l: Locomotion | undefined): Issue[] {
  if (!l) return [];
  const out: Issue[] = [];
  for (const w of TREE_WEAPONS)
    if (l.trees?.[w] === '2HM' && !TREE_KINDS[w].shared)
      out.push({level: 'error', node: LOCOMOTION_NODE, message: tr('use="2HM"은 weapon="2HW"에만 씁니다')});
  if (new Set(l.except).size !== (l.except?.length ?? 0))
    out.push({level: 'error', node: LOCOMOTION_NODE, message: tr('같은 set을 두 번 뺐습니다: ') + l.except!.join(' ')});
  for (const split of [l.walk, l.run])
    for (const [value, range] of split
      ? ([
          [split.speed, GAIT_SPEED],
          [split.blend, GAIT_BLEND],
        ] as const)
      : [])
      if (!inRange(value, range))
        out.push({level: 'error', node: LOCOMOTION_NODE, message: tr('숫자 범위 또는 형식 오류: ') + value});
  return out;
}

// Edits (the card's). Each takes the workspace's locomotion object, creating it when needed.
type WithLocomotion = {locomotion?: Locomotion};
/** The declaration, made (every set, no tree) when the project had none (the tree's +). */
export function ensureLocomotion(w: WithLocomotion): Locomotion {
  return (w.locomotion ??= {});
}
/** Leaves a set vanilla, or covers it again. */
export function setExcept(w: WithLocomotion, set: LadderSet, except: boolean) {
  const l = ensureLocomotion(w);
  const rest = (l.except ?? []).filter(s => s !== set);
  const next = except ? LADDER_SETS.filter(s => s === set || rest.includes(s)) : rest;
  if (next.length) l.except = next;
  else delete l.except;
}
/** How a weapon kind moves. Its two sets exist in the game only with its own tree; an exception of theirs stays, so
 *  that turning the tree off and on again loses nothing. */
export function setTreeUse(w: WithLocomotion, weapon: TreeWeapon, use: TreeUse | undefined) {
  const l = ensureLocomotion(w);
  if (use === '2HM' && !TREE_KINDS[weapon].shared) throw Error(tr('use="2HM"은 weapon="2HW"에만 씁니다'));
  if (use) (l.trees ??= {})[weapon] = use;
  else if (l.trees) {
    delete l.trees[weapon];
    if (!Object.keys(l.trees).length) delete l.trees;
  }
}
/** A gait apart from the other at a speed and blend of its own, or (undefined) vanilla's mix again. */
export function setGait(w: WithLocomotion, gait: Gait, split: Partial<GaitSplit> | undefined) {
  const l = ensureLocomotion(w);
  if (split) l[gait] = {speed: GAITS[gait].speed, blend: GAIT_BLEND.initial, ...l[gait], ...split};
  else delete l[gait];
}
export function removeLocomotion(w: WithLocomotion) {
  delete w.locomotion;
}

/** The project file's locomotion (workspace.ts checkShell): the shape the editor writes, nothing else. */
export function checkLocomotionShape(l: unknown) {
  if (l === undefined) return;
  const bad = () => {
    throw Error(tr('이동 선언 형식 오류'));
  };
  if (!l || typeof l !== 'object') bad();
  const {trees, except, walk, run, ...rest} = l as Record<string, unknown>;
  if (Object.keys(rest).length) bad();
  if (trees !== undefined) {
    if (!trees || typeof trees !== 'object') bad();
    for (const [weapon, use] of Object.entries(trees as Record<string, unknown>))
      if (!isWeapon(weapon) || (use !== 'own' && use !== '2HM')) bad();
  }
  if (except !== undefined) {
    if (!Array.isArray(except) || except.length > LADDER_SETS.length) bad();
    for (const s of except as unknown[]) if (typeof s !== 'string' || !isSet(s)) bad();
  }
  for (const split of [walk, run]) {
    if (split === undefined) continue;
    if (!split || typeof split !== 'object') bad();
    const {speed, blend, ...other} = split as Record<string, unknown>;
    if (Object.keys(other).length || typeof speed !== 'number' || typeof blend !== 'number') bad();
  }
}
