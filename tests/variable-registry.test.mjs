import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdirSync, writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {compileWorkspace, parseWorkspace, validateWorkspace} from '../src/workspace.ts';
import {importWorkspaceXml} from '../src/importXml.ts';
import {checker, needsChecker} from './local.mjs';
import {addVariable, newVariableName, removeVariable, setVariable, variableUses} from '../src/variables.ts';

// Graph variables a file registers (runtime 1.1.0, <VariableRegistry>), edited in the registry card's 변수 section
// (docs/mockup-registry-values ② A). A file may hold registrations alone.
const XML = `<?xml version="1.0" encoding="utf-8"?>
<AnimationSet version="6" id="Vars">
  <EventRegistry>
    <Event name="MyDodge">
      <Do op="iframeOn" duration="0.5"/>
    </Event>
  </EventRegistry>
  <VariableRegistry>
    <Variable name="iMy_MoveInput" type="int" source="strafeInput"/>
    <Variable name="iMy_Hit" type="int"/>
    <Variable name="bMy_FollowUp" type="bool"/>
    <Variable name="fMy_Scale" type="float"/>
  </VariableRegistry>
</AnimationSet>
`;

test('registered graph variables read back as written, in a file without actions', needsChecker, () => {
  const w = importWorkspaceXml(XML, 'Vars.xml');
  assert.deepEqual(
    validateWorkspace(w).filter(i => i.level === 'error'),
    []
  );
  assert.deepEqual(w.variables, [
    {name: 'iMy_MoveInput', type: 'int', source: 'strafeInput'},
    {name: 'iMy_Hit', type: 'int'},
    {name: 'bMy_FollowUp', type: 'bool'},
    {name: 'fMy_Scale', type: 'float'},
  ]);
  const xml = compileWorkspace(w);
  assert.match(xml, /<Variable name="iMy_MoveInput" type="int" source="strafeInput"\s*\/>/);
  assert.deepEqual(importWorkspaceXml(xml, 'Vars.xml').variables, w.variables);
  // The saved project keeps them too.
  assert.deepEqual(parseWorkspace(JSON.stringify(w)).variables, w.variables);
  mkdirSync('tests/generated/variable-registry', {recursive: true});
  writeFileSync('tests/generated/variable-registry/Vars.xml', xml);
  const out = execFileSync(checker, ['tests/generated/variable-registry/Vars.xml'], {encoding: 'utf8'});
  assert.match(out, /Valid/);
  assert.match(out, /iMy_MoveInput/);
});

test('what the runtime refuses is refused on reading', () => {
  const bad = (inner, message) =>
    assert.throws(
      () =>
        importWorkspaceXml(
          `<?xml version="1.0" encoding="utf-8"?><AnimationSet version="6" id="V"><VariableRegistry>${inner}</VariableRegistry></AnimationSet>`,
          'V.xml'
        ),
      message
    );
  bad('', /VariableRegistry/);
  bad('<Variable name="a" type="bool" source="moveInput"/>', /int/);
  bad('<Variable name="a" type="int"/><Variable name="A" type="int"/>', /VariableRegistry/);
  bad('<Variable name="a b" type="int"/>', /VariableRegistry/);
  bad('<Variable name="a" type="text"/>', /type/);
  bad('<Variable name="a"/>', /type/);
  bad('<Variable name="a" type="int" source="keys"/>', /source/);
});

test('the 변수 section adds, changes and removes variables as the runtime takes them', needsChecker, () => {
  let w = importWorkspaceXml(XML, 'Vars.xml');
  const name = newVariableName(w);
  assert.equal(name, 'iMyVar1');
  w = addVariable(w, name);
  assert.deepEqual(w.variables.at(-1), {name: 'iMyVar1', type: 'int'});
  assert.throws(() => addVariable(w, 'iMyVar1'), /두 번|twice/);
  assert.equal(newVariableName(w), 'iMyVar2');
  // A source makes it an int; another type drops the source.
  w = setVariable(w, 2, {name: 'bMy_FollowUp', type: 'bool', source: 'moveInput'});
  assert.deepEqual(w.variables[2], {name: 'bMy_FollowUp', type: 'int', source: 'moveInput'});
  w = setVariable(w, 2, {name: 'bMy_FollowUp', type: 'float', source: 'moveInput'});
  assert.deepEqual(w.variables[2], {name: 'bMy_FollowUp', type: 'float'});
  assert.throws(() => setVariable(w, 1, {name: 'bad name', type: 'int'}), /영문|letters/);
  assert.throws(() => setVariable(w, 1, {name: 'imy_moveinput', type: 'int'}), /두 번|twice/);
  w = setVariable(w, 1, {name: ' iMy_Renamed ', type: 'int'});
  assert.equal(w.variables[1].name, 'iMy_Renamed');
  const xml = compileWorkspace(w);
  assert.match(xml, /<Variable name="iMyVar1" type="int"\s*\/>/);
  assert.match(xml, /<Variable name="bMy_FollowUp" type="float"\s*\/>/);
  mkdirSync('tests/generated/variable-registry', {recursive: true});
  writeFileSync('tests/generated/variable-registry/Edited.xml', xml);
  assert.match(execFileSync(checker, ['tests/generated/variable-registry/Edited.xml'], {encoding: 'utf8'}), /Valid/);
  // The last one taken away takes the <VariableRegistry> with it.
  let one = importWorkspaceXml(
    XML.replace(
      /<VariableRegistry>[\s\S]*<\/VariableRegistry>/,
      '<VariableRegistry><Variable name="a" type="int"/></VariableRegistry>'
    ),
    'V.xml'
  );
  one = removeVariable(one, 0);
  assert.equal(one.variables, undefined);
  assert.doesNotMatch(compileWorkspace(one), /VariableRegistry/);
});

test('a variable lists the condition cards that check it', () => {
  const w = importWorkspaceXml(
    `<?xml version="1.0" encoding="utf-8"?>
<AnimationSet version="6" id="V">
  <VariableRegistry><Variable name="iV_Stance" type="int"/></VariableRegistry>
  <Condition id="Stance">
    <Row to="A"><Check kind="graphVariable" variable="iV_Stance" type="int" compare="eq" value="1"/></Row>
  </Condition>
  <Start key="V" condition="Stance"/>
  <Action id="A" clip="Animations\V\A.hkx"/>
</AnimationSet>`,
    'V.xml'
  );
  const uses = variableUses(w, 'iV_Stance');
  assert.equal(uses.length, 1);
  assert.match(uses[0].label, /Stance/);
  assert.deepEqual(variableUses(w, 'iV_Other'), []);
});
