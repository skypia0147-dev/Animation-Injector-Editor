import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdirSync, writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {compileWorkspace, validateWorkspace} from '../src/workspace.ts';
import {importWorkspaceXml} from '../src/importXml.ts';
import {defaultFields, hasRegistryValues, runValues, withRegistryValues} from '../src/eventRegistry.ts';
import {checker, needsChecker} from './local.mjs';

// Runtime 1.1.0: a registered function may hold numbers itself, as its defaults for a sender whose action gives
// none (a clip another mod's action plays, swapped in by OAR: For Honor in Skyrim - Kyoshin's special move).
const XML = `<?xml version="1.0" encoding="utf-8"?>
<AnimationSet version="6" id="Kyoshin">
  <EventRegistry>
    <Event name="Kyoshin_Kaze">
      <Do op="strike" pick="area" radius="800" angle="60" up="200" down="100" ratio="5" block="ignore" reaction="stagger" strength="1"/>
    </Event>
    <Event name="Kyoshin_Pay">
      <Do op="cost" measure="percent" stamina="100" magicka="100"/>
    </Event>
    <Event name="Katana_IN"/>
  </EventRegistry>
</AnimationSet>
`;

test('numbers a registered function holds are read, kept and written back', needsChecker, () => {
  const w = importWorkspaceXml(XML, 'Kyoshin.xml');
  assert.deepEqual(
    validateWorkspace(w).filter(i => i.level === 'error'),
    []
  );
  const [kaze, pay] = w.eventRegistry;
  assert.equal(kaze.functions[0].values.radius, '800');
  assert.ok(hasRegistryValues(kaze.functions[0].values) && hasRegistryValues(pay.functions[0].values));
  // Without a node's numbers, the registry's run; a node's replace them.
  assert.equal(runValues(undefined, kaze, kaze.functions[0]).ratio, '5');
  const node = {config: {eventValues: {[`${kaze.id}/${kaze.functions[0].id}`]: {op: 'strike', radius: '300'}}}};
  const run = runValues(node, kaze, kaze.functions[0]);
  assert.equal(run.radius, '300');
  assert.equal(run.ratio, undefined);
  assert.equal(run.pick, 'area');
  const xml = compileWorkspace(w);
  const strike = xml.match(/<Do op="strike"[^>]*>/)[0];
  for (const attr of ['pick="area"', 'radius="800"', 'angle="60"', 'ratio="5"', 'block="ignore"', 'strength="1"'])
    assert.ok(strike.includes(attr), attr);
  const cost = xml.match(/<Do op="cost"[^>]*>/)[0];
  for (const attr of ['measure="percent"', 'stamina="100"', 'magicka="100"']) assert.ok(cost.includes(attr), attr);
  mkdirSync('tests/generated/registry-values', {recursive: true});
  writeFileSync('tests/generated/registry-values/Kyoshin.xml', xml);
  assert.match(execFileSync(checker, ['tests/generated/registry-values/Kyoshin.xml'], {encoding: 'utf8'}), /Valid/);
});

test('a registered number out of range is refused on reading', () => {
  assert.throws(
    () => importWorkspaceXml(XML.replace('strength="1"', 'strength="3"'), 'Kyoshin.xml'),
    /strike|타격|0~1|strength|세기/
  );
});

// The registry card's 기본 수치 (docs/mockup-registry-values ①): on holds numbers (the first at its default when it
// had none), off takes them all away; no duration is ever a default (the runtime refuses one there).
test("기본 수치 turns a registered function's own numbers on and off", needsChecker, () => {
  const w = importWorkspaceXml(XML, 'Kyoshin.xml');
  const kaze = w.eventRegistry[0].functions[0].values;
  assert.ok(!defaultFields('strike').includes('duration'));
  assert.ok(defaultFields('strike').includes('radius'));
  const off = withRegistryValues(kaze, false);
  assert.equal(hasRegistryValues(off), false);
  assert.equal(off.pick, 'area');
  assert.equal(off.radius, undefined);
  assert.equal(withRegistryValues(kaze, true), kaze, 'numbers it has stay');
  const on = withRegistryValues(off, true);
  assert.ok(hasRegistryValues(on));
  assert.equal(on.delay, '0');
  assert.equal(on.duration, undefined);
  // A function without numbers has no 기본 수치 at all.
  assert.deepEqual(defaultFields('hide'), ['delay']);
  assert.deepEqual(defaultFields('gripHold'), []);
  // Written and loaded: the registry's delay="0" alone makes the runtime run the defaults.
  const next = structuredClone(w);
  next.eventRegistry[0].functions[0].values = on;
  next.eventRegistry[1].functions[0].values = withRegistryValues(next.eventRegistry[1].functions[0].values, false);
  const xml = compileWorkspace(next);
  assert.match(
    xml,
    /<Do op="strike" pick="area" block="ignore" reaction="stagger" delay="0"\s*\/>|<Do op="strike"[^>]*delay="0"/
  );
  assert.match(xml, /<Do op="cost" measure="percent"\s*\/>/);
  assert.ok(hasRegistryValues(importWorkspaceXml(xml, 'Kyoshin.xml').eventRegistry[0].functions[0].values));
  writeFileSync('tests/generated/registry-values/Defaults.xml', xml);
  assert.match(execFileSync(checker, ['tests/generated/registry-values/Defaults.xml'], {encoding: 'utf8'}), /Valid/);
});

// 11-30: delay="0" marks a registered function's numbers as on when all of them are defaults; beside another number it
// says nothing more and is not written.
test('a registered delay="0" is left out when another number is written', () => {
  const xml = `<?xml version="1.0" encoding="utf-8"?>
<AnimationSet version="6" id="Kyoshin">
  <EventRegistry>
    <Event name="Kyoshin_Kaze">
      <Do op="strike" pick="area" block="ignore" reaction="stagger" radius="800" ratio="5" delay="0"/>
    </Event>
  </EventRegistry>
</AnimationSet>
`;
  const out = compileWorkspace(importWorkspaceXml(xml, 'Kyoshin.xml'));
  assert.match(out, /<Do op="strike"[^>]*radius="800"/);
  assert.doesNotMatch(out, /delay=/);
});
