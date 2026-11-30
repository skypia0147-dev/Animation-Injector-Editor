import {RuntimeEventFields} from './RuntimeEventFields.tsx';
import './inspector.css';
import {pairedRigs} from '../../pairedRigs.ts';
import {CarryFields} from './CarryFields.tsx';
import type {Action, Workspace, Pair, CameraRestore} from '../../workspace.ts';
import {defaultPair, defaultCamera} from '../../workspace.ts';
import {cameraReset} from '../../sharedSettings.ts';
import {createProject} from '../../model.ts';
import type {Project} from '../../model.ts';
import {playbackKind, playbackKinds} from '../../actionTypes.ts';
import type {ActionKind} from '../../actionTypes.ts';
import type {LibraryEntry} from '../../assets.ts';
import {t, useLanguage} from '../../i18n/index.ts';
import {labelText} from '../../labels.ts';
import {DetailPanel, DetailCategory as Category, DetailRow, DetailFocus} from './DetailRow.tsx';
import {useContext} from 'react';
import {Property as Prop} from './Property.tsx';
import {TimeField} from './TimeField.tsx';
import {EventPicker} from './EventPicker.tsx';
import {StepFiles, ViewFields, type ViewRow} from './ViewFields.tsx';
import {markerNames} from './markerCatalog.ts';
import {useEventChoices} from '../../graph/MomentFields.tsx';
import {ClipWindowFields, ExitField} from './ClipWindowFields.tsx';
import {AnglePreview} from './AnglePreview.tsx';
import {AttackDataField} from './AttackDataField.tsx';
import {exitSummary, setSingleAttack} from './inspectorModel.ts';
import {tr} from '../../i18n/korean.ts';
import {
  actionRig,
  familyLabel,
  partnerRig,
  resolvePairRole,
  sameFamily,
  withRig,
  withRigOf,
} from '../../creatureRig.ts';
import {pairSourcePath, usePairInfo} from '../../graph/pairFacing.ts';
import type {PairedRig} from '../../pairedRigs.ts';
export function StateDetails({
  action: a,
  w,
  change,
  switchKind,
  status,
  onGlobalSettings,
  library,
  selectedAsset,
  stepId,
  integrated = false,
  edit,
}: {
  action: Action;
  w: Workspace;
  change: (a: Action) => void;
  /** Whole-workspace edit, for settings that change another action too (the carry's putdown). */
  edit?: (f: (w: Workspace) => Workspace) => void;
  switchKind: (k: ActionKind) => void;
  status: (s: string) => void;
  onGlobalSettings: () => void;
  library: LibraryEntry[];
  selectedAsset?: LibraryEntry;
  stepId?: string;
  integrated?: boolean;
}) {
  // Re-render on a language switch: the labels below are tr() text.
  useLanguage();
  const focused = useContext(DetailFocus);
  // A pair's two roles' skeletons as its HKX tells them (graph/pairFacing.ts), once read.
  const pairInfo = usePairInfo(a.pair ? pairSourcePath(w, a) : '');
  // An event to end at or to open and close a window by: the project's names and the ones this HKX sends (11-30:
  // Precision's recoil clip sends recoilStop, which could not be picked until it was registered by hand).
  const eventChoices = useEventChoices(w, a, markerNames(w));
  const p = a.config,
    pair = a.pair,
    d = createProject(),
    dp = defaultPair(),
    kind = playbackKind(a);
  // The action's camera restore (its settings when off too); a new one starts on the project's event.
  const camera: CameraRestore = a.camera ?? {...defaultCamera(), reset: w.globals.cameraReset ?? ''},
    setCamera = (c: CameraRestore) => change({...a, camera: c});
  const patch = (v: Partial<Project>) => change({...a, config: {...p, ...v}}),
    pp = (v: Partial<Pair>) => {
      if (pair) change({...a, pair: {...pair, ...v}});
    };
  // View settings touch the workspace (the asset library); without `edit` only this action changes.
  const editAll = edit ?? ((f: (w: Workspace) => Workspace) => change(f(w).actions.find(x => x.uid === a.uid) ?? a));
  const detailRow: ViewRow = (id, label, control, hint) => (
    <DetailRow key={id} id={id} label={label} hint={hint}>
      {control}
    </DetailRow>
  );
  const number = (id: any, key: keyof Project, max = 600) => (
    <Prop id={id} value={p[key]} initial={d[key]} change={v => patch({[key]: v})} max={max} />
  );
  // A distance or an angle steps by whole units (the wheel's notch, docs/mockup-layout-fixes ①); seconds by 0.05.
  const pairNumber = (id: any, key: keyof Pair, max = 600, step = 0.05) => (
    <Prop id={id} value={pair?.[key]} initial={dp[key]} change={v => pp({[key]: v})} max={max} step={step} />
  );
  const pairCheck = (id: any, key: keyof Pair) => (
    <Prop id={id} value={pair?.[key]} initial={dp[key]} change={v => pp({[key]: v})} />
  );
  // The end trigger's own lines (시점, 종료), not inside another named row (docs/mockup-layout-fixes ②).
  const clock = (_id: 'exitTime', value: Project['exit'], change: (m: Project['exit']) => void) => (
    <ExitField w={w} action={a} value={value} change={change} events={eventChoices} />
  );
  return (
    <DetailPanel>
      {/* In the HKX card (integrated) 재생 설정 is item rows (docs/mockup-playback-settings): the kind and the file
          are the card's top, finding the partner and the pair play are its features. */}
      {/* In the HKX card the name is the card's head; it is edited under 식별 정보 (docs/mockup-card-layout). */}
      {integrated ? null : (
        <Category
          sectionId="playback"
          group="playback"
          title={a.nodeAuthored ? t('node.hkxPlay') + tr(' · 동작 설정') : t('node.state')}
          initialOpen
        >
          <Prop id="name" value={p.name} change={name => patch({name})} />
          <Prop
            id="kind"
            value={kind}
            change={switchKind}
            options={playbackKinds.map(k => [k, t('actionKind.' + k)])}
          />
          <ViewFields w={w} action={a} edit={editAll} row={detailRow} />
        </Category>
      )}
      {p.steps
        .filter(s => !integrated && (!stepId || s.id === stepId))
        .map(s => (
          <Category
            key={s.id}
            sectionId={'clip-' + s.id}
            group="playback"
            initialOpen={integrated}
            title={t('node.hkxPlay') + ' · ' + s.label}
          >
            <StepFiles
              w={w}
              action={a}
              step={s}
              library={library}
              selected={selectedAsset}
              status={status}
              edit={editAll}
              row={detailRow}
              change={(clip, localPath) =>
                change({
                  ...a,
                  config: withRigOf(
                    a,
                    {...p, steps: p.steps.map(x => (x.id === s.id ? {...x, clip, localPath} : x))},
                    localPath
                  ),
                })
              }
            />
            <Prop
              id="name"
              value={s.label}
              change={label => patch({steps: p.steps.map(x => (x.id === s.id ? {...x, label} : x))})}
            />
            {!pair && <ClipWindowFields w={w} action={a} step={s.id} change={change} events={eventChoices} />}
          </Category>
        ))}
      {integrated && !pair && (
        <Category
          sectionId="detection"
          group="playback"
          title={tr('입력 감지')}
          summary={tr('선택한 HKX의 연결 키에 적용')}
        >
          <ClipWindowFields w={w} action={a} step={stepId || p.entry} change={change} events={eventChoices} />
        </Category>
      )}
      {integrated && (
        <Category sectionId="exit" group="playback" title={tr('종료')} initialOpen summary={exitSummary(a)}>
          {p.steps.length > 1 && <div className="inspector-scope">{tr('동작 전체 적용')}</div>}
          {clock('exitTime', p.exit, exit => patch({exit}))}
        </Category>
      )}
      <Category
        sectionId="attack"
        group="playback"
        title={integrated ? tr('공격 데이터') : tr('공격 설정')}
        summary={
          p.steps.length === 1 ? p.steps[0].attack || p.attack || tr('지정 안 함') : p.attack || tr('클립별 설정')
        }
      >
        {p.steps.length === 1 ? (
          <AttackDataField
            w={w}
            label={tr('공격 데이터')}
            value={p.steps[0].attack || p.attack}
            change={value => change(setSingleAttack(a, value))}
          />
        ) : (
          <>
            <AttackDataField w={w} value={p.attack} change={attack => patch({attack})} />
            {p.steps
              .filter(s => !stepId || s.id === stepId)
              .map(s => (
                <AttackDataField
                  key={s.id}
                  w={w}
                  override
                  label={tr('이 HKX · ') + s.label}
                  value={s.attack}
                  change={attack => patch({steps: p.steps.map(x => (x.id === s.id ? {...x, attack} : x))})}
                />
              ))}
          </>
        )}
      </Category>
      <Category
        sectionId="state-condition"
        title={t('node.stateCondition')}
        summary={t('detail.' + (p.air === 'deny' ? 'ground' : p.air === 'only' ? 'air' : 'both'))}
      >
        {/* The HKX's air rule, on every way in (format 5: a cooldown is its start's, on the start card). A state
            check (weapon, attacking, stamina) is a condition branch's test. */}
        <Prop
          id="location"
          value={p.air}
          initial="deny"
          change={air => patch({air})}
          options={[
            ['deny', t('detail.ground')],
            ['only', t('detail.air')],
            ['allow', t('detail.both')],
          ]}
        />
        <p className="effect-note">
          {tr(
            '어느 경로로 와도 적용됩니다. 쿨다운은 시작 카드에서 정합니다. 무기·공격 중·스태미나 검사는 조건 분기에서 합니다.'
          )}
        </p>
      </Category>
      {p.carryRelease && !pair && (
        <Category title={t('node.carryRelease')} initialOpen>
          <DetailRow label={t('carryRelease.at')} hint={t('carryRelease.hint')}>
            <TimeField
              value={p.carryRelease.at}
              change={at => patch({carryRelease: {at}})}
              label={t('carryRelease.at')}
              events={markerNames(w)}
            />
          </DetailRow>
        </Category>
      )}
      {p.suppress && (
        <Category title={t('node.suppress')} initialOpen>
          {/* An action's own block holds while it plays (runtime XmlV2: kActive, no blockWhen on <Action>): no timing
              to choose (11-27; the choice 11-02 asked for was never written). A start's block has its own timing. */}
          <RuntimeEventFields
            events={p.suppress.events}
            blocking
            change={events => patch({suppress: {...p.suppress!, events, when: 'active'}})}
          />
        </Category>
      )}
      {!integrated && (
        <Category title={t('node.blendIn')}>
          {!focused && (
            <Prop
              id="enabled"
              value={a.enterBlendEnabled}
              initial={true}
              change={enterBlendEnabled => change({...a, enterBlendEnabled})}
            />
          )}
          {number('blend', 'enterBlend', 5)}
        </Category>
      )}
      {!integrated && (
        <Category title={t('node.blendOut')}>
          {!focused && (
            <Prop
              id="enabled"
              value={a.exitBlendEnabled}
              initial={true}
              change={exitBlendEnabled => change({...a, exitBlendEnabled})}
            />
          )}
          {clock('exitTime', p.exit, exit => patch({exit}))}
          {number('blend', 'exitBlend', 5)}
        </Category>
      )}
      {pair && (
        <>
          {!integrated && (
            <Category
              sectionId="pair-target"
              group="playback"
              title={t('node.findPartner')}
              summary={`${familyLabel(actionRig(a))} → ${familyLabel(partnerRig(a))} · ${pair.range} · ${pair.angle}°`}
              advanced={
                // Read from the HKX's start pose (graph/pairFacing.ts): a pair played from behind does not turn the two
                // to face each other.
                <DetailRow id="reorient">
                  <span>{t(pair.reorientSupport ? 'detail.facingFront' : 'detail.facingBack')}</span>
                </DetailRow>
              }
            >
              <PairRoleRow
                id="initiator"
                label={tr('시작 스켈레톤')}
                hint={tr(
                  '페어를 시작하는 쪽(가해자)의 스켈레톤입니다. 페어 HKX의 트랙 이름으로 찾으며, 크리처면 그 크리처가 이 페어를 시작합니다.'
                )}
                value={actionRig(a)}
                candidates={pairInfo?.rigs?.[0]}
                change={rig => change({...a, config: withRig(p, rig)})}
              />
              <PairRoleRow
                id="target"
                label={tr('대상 스켈레톤')}
                hint={tr(
                  '페어 HKX를 제작할 때 사용한 상대 스켈레톤입니다. 해당 계열만 대상으로 찾으며, 내보내기는 인간과 상대의 경로에 HKX를 함께 배치합니다.'
                )}
                value={partnerRig(a)}
                candidates={pairInfo?.rigs?.[1]}
                change={targetRig => pp({targetRig})}
              />
              {pairNumber('range', 'range', 10000, 1)}
              {pairNumber('angle', 'angle', 360, 5)}
              <AnglePreview angle={pair.angle} />
            </Category>
          )}
          {!integrated && (
            <Category
              sectionId="pair-play"
              group="playback"
              title={t('node.pairedPlay')}
              summary={t('row.lossBlend') + ' · ' + (pair.lossEnabled ? 'ON' : 'OFF')}
            >
              {pairCheck('lossBlend', 'lossEnabled')}
              {pairNumber('blend', 'lossBlend', 5)}
              {pairCheck('interruptOnThirdPartyHit', 'interruptOnThirdPartyHit')}
            </Category>
          )}
          <CarryFields action={a} w={w} change={change} edit={edit} focused={!!focused} compact={integrated} />
        </>
      )}
      {/* Camera restore: any action (10-16, runtime 0.12.260); it was a pair's before. */}
      <Category
        sectionId="camera"
        title={t('node.cameraRestore')}
        summary={a.cameraEnabled ? cameraReset(w, camera) : tr('사용 안 함')}
      >
        {!focused && (
          <Prop
            id="enabled"
            value={!!a.cameraEnabled}
            initial={false}
            change={cameraEnabled =>
              change({
                ...a,
                cameraEnabled,
                camera,
              })
            }
          />
        )}
        {w.globals.cameraReset !== null && (
          <Prop
            id="mode"
            label={tr('복구 이벤트 기준')}
            hint={tr(
              '프로젝트 공통은 프로젝트 설정의 이벤트를 모든 동작이 함께 씁니다. 이 동작만은 이 동작에만 다른 이벤트를 씁니다.'
            )}
            value={camera.own ? 'own' : 'project'}
            initial="project"
            options={[
              ['project', tr('프로젝트 공통')],
              ['own', tr('이 동작만')],
            ]}
            change={scope => {
              const {own: _, ...rest} = camera;
              // Its own event starts as the project's, then is changed below.
              setCamera(
                scope === 'own'
                  ? {...rest, own: true, reset: camera.own ? rest.reset : (w.globals.cameraReset ?? '')}
                  : rest
              );
            }}
          />
        )}
        {camera.own || w.globals.cameraReset === null ? (
          <Prop id="restoreMarker" value={camera.reset} change={reset => setCamera({...camera, reset})}>
            <EventPicker
              label={labelText('restoreMarker')}
              empty={tr('없음')}
              value={camera.reset}
              events={markerNames(w)}
              change={reset => setCamera({...camera, reset})}
            />
          </Prop>
        ) : (
          <DetailRow id="restoreMarker">
            {/* The project's event, read only here: its name and a link to where it is set, on one line. */}
            <span className="detail-inline">
              <span>{w.globals.cameraReset}</span>
              <button className="moment-link" onClick={onGlobalSettings} title={t('detail.restoreSettings')}>
                ↗
              </button>
            </span>
          </DetailRow>
        )}
        <Prop
          id="restoreWhen"
          value={camera.restore}
          initial="end"
          change={restore => setCamera({...camera, restore})}
          options={['end', 'event'].map(v => [v, t('detail.' + (v === 'event' ? 'marker' : v))])}
        />
        <Prop
          id="timeout"
          value={camera.timeout}
          initial={10}
          max={60}
          change={timeout => setCamera({...camera, timeout})}
        />
      </Category>
      <Category sectionId="identifiers" group="info" title={tr('식별 정보')} summary={p.actionId} initialOpen>
        {integrated && <Prop id="name" value={p.name} change={name => patch({name})} />}
        <Prop id="internalId" label="Action ID" value={p.actionId} change={actionId => patch({actionId})} />
        {integrated &&
          p.steps
            .filter(s => s.id === (stepId || p.entry))
            .map(s => (
              <Prop
                key={s.id}
                id="name"
                label={tr('클립 표시 이름')}
                value={s.label}
                change={label => patch({steps: p.steps.map(x => (x.id === s.id ? {...x, label} : x))})}
              />
            ))}
        {p.steps
          .filter(s => !stepId || s.id === stepId)
          .map(s => (
            <DetailRow key={s.id} label={tr('클립 ID · ') + s.label}>
              <code>{s.id}</code>
            </DetailRow>
          ))}
        <DetailRow id="graphs">
          <span>{pair ? tr('페어 동기화 경로') : 'FullBodyPlayerIdles'}</span>
        </DetailRow>
      </Category>
    </DetailPanel>
  );
}

/** A pair role's skeleton (docs/mockup-creature-pair 2안): what its HKX tells, shown as found; one button per skeleton
 *  family when the HKX cannot tell them apart (giant and lurker); a choice when there is no HKX to read. */
function PairRoleRow({
  id,
  label,
  hint,
  value,
  candidates,
  change,
}: {
  id: string;
  label: string;
  hint: string;
  value: PairedRig;
  candidates?: PairedRig[];
  change: (rig: PairedRig) => void;
}) {
  const resolved = candidates?.length ? resolvePairRole(candidates, value) : undefined;
  if (resolved?.choices.length)
    return (
      <DetailRow label={label} hint={hint}>
        <span className="pair-role-choices">
          {resolved.choices.map(rig => (
            <button
              key={rig}
              type="button"
              className={sameFamily(rig, value) ? 'active' : ''}
              aria-pressed={sameFamily(rig, value)}
              onClick={() => change(rig)}
            >
              {familyLabel(rig)}
            </button>
          ))}
        </span>
      </DetailRow>
    );
  if (resolved?.rig)
    return (
      <DetailRow label={label} hint={hint}>
        <span className="pair-role-found">
          {familyLabel(value)}
          <small>{tr('HKX에서 찾음')}</small>
        </span>
      </DetailRow>
    );
  return (
    <DetailRow label={label} hint={hint}>
      <select aria-label={label} data-role={id} value={value} onChange={e => change(e.target.value as PairedRig)}>
        {pairedRigs.map(r => (
          <option key={r.id} value={r.id}>{`${r.label} · ${r.id}`}</option>
        ))}
      </select>
    </DetailRow>
  );
}
