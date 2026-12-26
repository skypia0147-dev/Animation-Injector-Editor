import {MINIMUM_RUNTIME_VERSION} from './xmlFormat.ts';
import {runtimeStartEvents} from './runtimeExtensions.ts';
import type {Workspace} from './workspace.ts';
import {workspaceXml} from './workspace.ts';
import type {Xml} from './xml.ts';

// The oldest Animation Injector that plays a project, read from the XML the editor writes for it. An older one skips
// the whole file at the first name it does not know, so each rule is a name or value some version added. Checked
// against the parser of every released version (2026-12-18); a runtime that adds one gets a rule here. What an HKX
// itself carries (its AI. annotation commands) is not looked at.

type Rule = [version: string, needs: (n: Xml, parents: Xml[]) => boolean];
const card = (n: Xml) => n.name === 'Action' || n.name === 'Pair';
const has = (n: Xml, ...names: string[]) => names.some(k => n.attrs[k] !== undefined);
const check = (n: Xml, ...kinds: string[]) => n.name === 'Check' && kinds.includes(n.attrs.kind);
const op = (n: Xml, ...ops: string[]) => n.name === 'Do' && ops.includes(n.attrs.op);
/** A function's numbers (the runtime's kNumbers, XmlV2.cpp). A registered function held none before 1.1.0. */
const numbers =
  'delay stamina magicka health strength duration factor ease damage force ratio amount radius angle up down edge volume value number'.split(
    ' '
  );
/** A registered window's duration is how long it lasts, not one of its numbers. */
const windows = ['iframeOn', 'armorOn', 'rotateOn', 'timeOn', 'guardOn'];

const rules: Rule[] = [
  // A creature's own action, and a pair a creature starts.
  ['1.0.3', n => card(n) && has(n, 'rig')],
  ['1.0.4', n => check(n, 'recentEvent')],
  ['1.0.4', n => check(n, 'actorStatus') && (n.attrs.option ?? '').split(',').includes('attacking')],
  ['1.0.8', n => card(n) && has(n, 'otherView')],
  ['1.0.8', n => n.name === 'Pair' && has(n, 'view') && n.attrs.view !== 'third'],
  ['1.0.8', n => n.name === 'Transition' && has(n, 'press', 'end')],
  ['1.0.9', n => card(n) && has(n, 'body', 'facing', 'signal')],
  ['1.0.9', n => op(n, 'gripHold', 'gripRelease')],
  ['1.0.9', n => check(n, 'foot')],
  ['1.0.9', n => n.name === 'Locomotion'],
  // An older parser reads the line, but no older runtime sends the event.
  ['1.0.9', n => n.name === 'Start' && (runtimeStartEvents as readonly string[]).includes(n.attrs.event)],
  ['1.1.0', n => card(n) && has(n, 'optional')],
  ['1.1.0', n => n.name === 'Start' && has(n, 'combat')],
  ['1.1.0', n => n.name === 'Transition' && (n.attrs.on === 'npc' || has(n, 'cooldown', 'bufferFrom'))],
  ['1.1.0', n => check(n, 'graphVariable') || (check(n, 'distance') && n.attrs.measure === 'reach')],
  ['1.1.0', n => op(n, 'animEvent', 'attackDataOn', 'attackDataOff')],
  [
    '1.1.0',
    (n, parents) =>
      n.name === 'Do' &&
      parents[1]?.name === 'EventRegistry' &&
      numbers.some(k => has(n, k) && !(k === 'duration' && windows.includes(n.attrs.op))),
  ],
  ['1.1.0', n => n.name === 'VariableRegistry'],
  // More than 256 actions in one file.
  ['1.1.0', n => n.name === 'AnimationSet' && n.children.filter(card).length > 256],
  ['1.1.1', n => card(n) && n.attrs.body === 'lower'],
  ['1.1.7', n => card(n) && has(n, 'speed')],
  ['1.1.8', n => check(n, 'held')],
  ['1.1.8', n => n.name === 'Transition' && (n.attrs.from ?? '').startsWith('end')],
  // The signal that makes an action count as a stagger: before 1.1.9 a name like any other.
  ['1.1.9', n => card(n) && n.attrs.signal?.toLowerCase() === 'staggered'],
  ['1.2.0', n => op(n, 'graphSet')],
  ['1.2.0', n => card(n) && has(n, 'aimPitch')],
  ['1.2.0', n => n.name === 'Variable' && n.attrs.source === 'foot'],
  ['1.2.0', n => n.name === 'Walk' || n.name === 'Run'],
  ['1.2.0', (n, parents) => n.name === 'Start' && parents[0]?.name === 'Locomotion'],
  ['1.2.4', n => op(n, 'guardOn', 'guardOff')],
];
const number = (v: string) => v.split('.').reduce((sum, part) => sum * 1000 + Number(part), 0);

/** `parents`: the nearest first. */
export function runtimeOfXml(n: Xml, parents: Xml[] = []): string {
  let out = MINIMUM_RUNTIME_VERSION;
  const raise = (v: string) => {
    if (number(v) > number(out)) out = v;
  };
  for (const [version, needs] of rules) if (needs(n, parents)) raise(version);
  for (const c of n.children) raise(runtimeOfXml(c, [n, ...parents]));
  return out;
}
/** The project's, or undefined while it is too unfinished to be written. */
export function requiredRuntime(w: Workspace): string | undefined {
  try {
    return runtimeOfXml(workspaceXml(w));
  } catch {
    return undefined;
  }
}
