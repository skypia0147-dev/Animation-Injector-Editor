// The held check (runtime 1.1.8, MCO's charge loop): <Check kind="held" control="…"/> reads in, writes back the
// same, and what the runtime refuses is refused on reading.
import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdirSync, writeFileSync} from 'node:fs';
import {importWorkspaceXml} from '../src/importXml.ts';
import {compileWorkspace} from '../src/workspace.ts';
import {checker, needsChecker} from './local.mjs';

const project = check => `<?xml version="1.0" encoding="utf-8"?>
<AnimationSet version="6" id="HeldTest">
  <Start event="attackPowerStartInPlace" to="Power"/>
  <Action id="Power" clip="Animations\power.hkx">
    <Transition condition="IntoLoop" event="MCO_ChargedAttack" from="end-0.12"/>
  </Action>
  <Action id="Loop" clip="Animations\loop.hkx" loop="true" maxHold="600"/>
  <Condition id="IntoLoop">
    <Row to="Loop">${check}</Row>
  </Condition>
</AnimationSet>
`;

test('a held check reads in and writes back as its control', () => {
  const xml = compileWorkspace(importWorkspaceXml(project('<Check kind="held" control="rightAttack"/>')));
  assert.match(xml, /<Check kind="held" control="rightAttack"\/>/);
  assert.doesNotMatch(xml, /kind="held"[^>]*option=/);
});

test('what the runtime refuses about a held check is refused on reading', () => {
  for (const bad of [
    '<Check kind="held"/>',
    '<Check kind="held" control="attack"/>',
    '<Check kind="held" option="rightAttack"/>',
    '<Check kind="held" control="rightAttack" subject="partner"/>',
    '<Check kind="alive" control="rightAttack"/>',
  ])
    assert.throws(() => importWorkspaceXml(project(bad)), bad);
});

test('the written held check loads in the runtime', needsChecker, () => {
  const xml = compileWorkspace(importWorkspaceXml(project('<Check kind="held" control="rightAttack"/>')));
  mkdirSync('tests/generated/held-control', {recursive: true});
  writeFileSync('tests/generated/held-control/HeldTest.xml', xml);
  execFileSync(checker, ['tests/generated/held-control/HeldTest.xml']);
});
