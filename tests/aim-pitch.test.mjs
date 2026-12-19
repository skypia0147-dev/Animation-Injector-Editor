import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {compileWorkspace, validateWorkspace} from '../src/workspace.ts';
import {importWorkspaceXml} from '../src/importXml.ts';
import {checker, needsChecker, runtimeSource} from './local.mjs';

// Aim up and down (runtime 1.2.0 <Action aimPitch>, 12-19): the player's upper body follows where it looks.
const XML = `<?xml version="1.0" encoding="utf-8"?>
<AnimationSet version="6" id="MyMoveset">
  <Start event="attackStart" to="Attack1"/>
  <Action id="Attack1" clip="Animations\\MCO_attack1.hkx" attack="attackStart" aimPitch="30"/>
  <Action id="Attack2" clip="Animations\\MCO_attack2.hkx" attack="attackStart"/>
</AnimationSet>
`;
const errors = w => validateWorkspace(w).filter(i => i.level === 'error');

test('an action aimPitch reads in, writes back unchanged and loads', needsChecker, () => {
  const w = importWorkspaceXml(XML);
  assert.deepEqual(errors(w), []);
  const by = id => w.actions.find(a => a.config.actionId === id).config;
  assert.equal(by('Attack1').aimPitch, 30);
  assert.equal(by('Attack2').aimPitch, undefined);
  const xml = compileWorkspace(w);
  assert.equal(compileWorkspace(importWorkspaceXml(xml)), xml);
  assert.equal(xml.match(/aimPitch="30"/g).length, 1);
  mkdirSync('tests/generated/aim-pitch', {recursive: true});
  writeFileSync('tests/generated/aim-pitch/MyMoveset.xml', xml);
  execFileSync(checker, ['tests/generated/aim-pitch/MyMoveset.xml']);
});

test('what the runtime refuses about an aimPitch is refused', () => {
  const bads = ['0"', '61"', '30" body="upper"', '30" rig="wolf"', '30" view="first"'];
  for (const bad of bads.map(b => 'aimPitch="' + b))
    assert.throws(() => importWorkspaceXml(XML.replace('aimPitch="30"', bad)), bad);
  const w = importWorkspaceXml(XML);
  w.actions.find(a => a.config.actionId === 'Attack1').config.aimPitch = 90;
  assert.ok(errors(w).some(i => /aimPitch/.test(i.message)));
});

for (const edition of ['AMCO', 'ADXP']) {
  const path = join(
    runtimeSource,
    'ports/NBTP_MCO',
    edition,
    'SKSE/Plugins/AnimationInjector/NBTP_MCO',
    edition + '.xml'
  );
  test(`the MCO add-on's ${edition} edition keeps every aimPitch through the editor`, {skip: !existsSync(path)}, () => {
    const source = readFileSync(path, 'utf8');
    const count = s => (s.match(/ aimPitch="30"/g) ?? []).length;
    assert.ok(count(source) > 200);
    assert.equal(count(compileWorkspace(importWorkspaceXml(source))), count(source));
  });
}
