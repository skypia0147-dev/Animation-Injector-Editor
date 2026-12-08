import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {compileWorkspace, validateWorkspace} from '../src/workspace.ts';
import {importWorkspaceXml} from '../src/importXml.ts';
import {cardIssues} from '../src/cardChecks.ts';
import {checker, needsChecker, runtimeSource} from './local.mjs';

// Playback speed (runtime 1.1.7 <Action speed speedStart>, 12-06): the clip plays at a graph float variable's value.
// The MCO add-on's two editions: AMCO follows the weapon's speed (weaponSpeedMult), ADXP the moveset's own
// MCO_AttackSpeed, set to 1 when an attack starts and changed by the clip's @SGVF annotations.
const XML = `<?xml version="1.0" encoding="utf-8"?>
<AnimationSet version="6" id="MyMoveset">
  <Start event="attackStart" to="Attack1"/>
  <Action id="Attack1" clip="Animations\\MCO_attack1.hkx" attack="attackStart" speed="weaponSpeedMult">
    <Transition event="attackStart" to="Attack2" from="0.3" until="end"/>
  </Action>
  <Action id="Attack2" clip="Animations\\MCO_attack2.hkx" attack="attackStart" speed="MCO_AttackSpeed" speedStart="1.25"/>
</AnimationSet>
`;
const errors = w => [...validateWorkspace(w), ...cardIssues(w)].filter(i => i.level === 'error');

test('an action speed and its start value read in, write back unchanged and load', needsChecker, () => {
  const w = importWorkspaceXml(XML);
  assert.deepEqual(errors(w), []);
  const by = id => w.actions.find(a => a.config.actionId === id).config;
  assert.equal(by('Attack1').speed, 'weaponSpeedMult');
  assert.equal(by('Attack1').speedStart, undefined);
  assert.equal(by('Attack2').speed, 'MCO_AttackSpeed');
  assert.equal(by('Attack2').speedStart, 1.25);
  const xml = compileWorkspace(w);
  assert.equal(compileWorkspace(importWorkspaceXml(xml)), xml);
  assert.match(xml, /speed="weaponSpeedMult"/);
  assert.match(xml, /speed="MCO_AttackSpeed" speedStart="1.25"/);
  mkdirSync('tests/generated/action-speed', {recursive: true});
  writeFileSync('tests/generated/action-speed/MyMoveset.xml', xml);
  execFileSync(checker, ['tests/generated/action-speed/MyMoveset.xml']);
});

test('what the runtime refuses about an action speed is refused on reading', () => {
  for (const bad of [
    XML.replace('speed="weaponSpeedMult"', 'speed="weapon-speed"'),
    XML.replace('speed="weaponSpeedMult"', 'speed="weaponSpeedMult" body="upper"'),
    XML.replace('speed="weaponSpeedMult"', 'speedStart="1"'),
    XML.replace('speedStart="1.25"', 'speedStart="0"'),
    XML.replace('speedStart="1.25"', 'speedStart="11"'),
  ])
    assert.throws(() => importWorkspaceXml(bad));
});

// The add-on's generated XML (the richest file: 268~277 actions, every one with a speed) reads and writes back as the
// same actions, and the written file loads.
const editions = ['AMCO', 'ADXP'].map(v => [
  v,
  join(runtimeSource, 'ports', 'NBTP_MCO', v, 'SKSE', 'Plugins', 'AnimationInjector', 'NBTP_MCO', v + '.xml'),
]);
for (const [edition, path] of editions)
  test(
    `the MCO add-on's ${edition} edition keeps every speed through the editor`,
    {
      skip: existsSync(path) && !needsChecker.skip ? false : `${path} or the checker not found`,
    },
    () => {
      const source = readFileSync(path, 'utf8');
      const w = importWorkspaceXml(source);
      const xml = compileWorkspace(w);
      const count = s => (s.match(/ speed="/g) ?? []).length;
      assert.ok(count(source) > 200, edition);
      assert.equal(count(xml), count(source));
      assert.equal((xml.match(/ speedStart="/g) ?? []).length, (source.match(/ speedStart="/g) ?? []).length);
      mkdirSync('tests/generated/action-speed', {recursive: true});
      writeFileSync(`tests/generated/action-speed/${edition}.xml`, xml);
      execFileSync(checker, [`tests/generated/action-speed/${edition}.xml`]);
    }
  );

test('a bad speed variable or a speed on a part is the card problem, before the checker sees it', () => {
  const w = importWorkspaceXml(XML);
  const a = w.actions.find(a => a.config.actionId === 'Attack1');
  a.config.speed = 'weapon-speed';
  assert.ok(errors(w).some(i => i.node === a.uid && /speed/.test(i.message)));
  a.config.speed = 'weaponSpeedMult';
  a.config.body = 'upper';
  assert.ok(errors(w).some(i => i.node === a.uid && /speed/.test(i.message)));
});
