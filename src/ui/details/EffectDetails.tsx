import type {Effect} from '../../workspace.ts';
import {operations} from '../../workspace.ts';
import {
  eventOps,
  pairRoles,
  pairRoleLabels,
  opInfo,
  fieldsOf,
  valueFields,
  settingDefault,
  settingLabel,
  settingLabels,
  settingRange,
  isSpan,
  windowOns,
  spanRange,
  isBooleanSetting,
  ragdollDirections,
  ragdollForce,
  ragdollLabels,
  soundBones,
  textSettings,
  isMagic,
  isGrip,
  magicActions,
  magicOps,
  unchosen,
  type EventOp,
} from '../../eventRegistry.ts';
import type {LabelId} from '../../labels.ts';
import {t} from '../../i18n/index.ts';
import {Property as Prop} from './Property.tsx';
import {DetailRow} from './DetailRow.tsx';
import {Unchosen} from './Unchosen.tsx';
import {tr} from '../../i18n/korean.ts';
import {StrikeFields} from './StrikeFields.tsx';
import {SoundSourceFields} from './SoundFile.tsx';
import {GripField} from './GripFields.tsx';

const advanced = ['delay'];
/**
 * One function's settings: a registered event's (`registry`), or a pair's clip-time effect (with its
 * time unless the timeline edits it). Values are strings like the XML; defaults are left unset.
 */
export function EffectDetails({
  effect,
  change,
  timeline = false,
  registry = false,
  self = false,
  pair = false,
  valuesOnly = false,
  noDuration = false,
}: {
  effect: Effect;
  change: (e: Effect) => void;
  timeline?: boolean;
  registry?: boolean;
  /** An ordinary action's clip-time function (runtime 0.12.274): on the actor playing it, no target. */
  self?: boolean;
  /** A pair's clip-time effect (runtime 0.12.275): one 적용 choice, for a function that changes an actor. */
  pair?: boolean;
  /** A registered function's numbers on an HKX node (runtime 0.12.281): what it acts with is the registry's. */
  valuesOnly?: boolean;
  /** A registered function's own numbers (its defaults, runtime 1.1.0): no duration, which the runtime refuses in the
   *  registry outside a window's span. */
  noDuration?: boolean;
}) {
  const v = effect.values,
    set = (key: string, value: string | undefined) => {
      const values = {...v};
      if (value === undefined) delete values[key];
      else values[key] = value;
      change({...effect, values});
    },
    setMany = (patch: Record<string, string | undefined>) => {
      const values = {...v};
      for (const [key, value] of Object.entries(patch))
        if (value === undefined) delete values[key];
        else values[key] = value;
      change({...effect, values});
    };
  const info = opInfo[v.op as EventOp];
  const field = (key: string) => {
    const id = key as LabelId;
    if (isBooleanSetting(key))
      return (
        <Prop
          key={key}
          id={id}
          value={(v[key] ?? settingDefault[key] ?? 'false') === 'true'}
          initial={(settingDefault[key] ?? 'false') === 'true'}
          change={value => set(key, String(value))}
        />
      );
    // A sound's source (mockup ②): 출처 파일 | 등록 사운드, its file from the library or 찾아보기 (runtime 0.12.296).
    if (v.op === 'sound' && (key === 'plugin' || key === 'form')) return null;
    if (key === 'file')
      return (
        <SoundSourceFields
          key={key}
          values={v}
          setMany={setMany}
          row={(label, control, k) => (
            <DetailRow key={k} label={label}>
              {control}
            </DetailRow>
          )}
        />
      );
    // A grip's hands and views (runtime 1.0.9, docs/mockup-grip-hold).
    if (isGrip(v.op) && (key === 'hand' || key === 'view'))
      return <GripField key={key} name={key} values={v} set={set} />;
    if (key === 'plugin' || key === 'form')
      return <Prop key={key} id={id} value={v[key] ?? ''} change={value => set(key, value || undefined)} />;
    // A mod event's name and text (runtime 0.12.296): text, not numbers.
    if (textSettings.includes(key))
      return (
        <Prop
          key={key}
          id={id}
          label={settingLabel(v.op, key)}
          value={v[key] ?? ''}
          change={value => set(key, value || undefined)}
        />
      );
    if (key === 'bone')
      return (
        <Prop
          key={key}
          id="kind"
          label={settingLabels.bone}
          value={v.bone ?? 'spine'}
          change={value => set('bone', value === 'spine' ? undefined : value)}
          options={soundBones()}
        />
      );
    // A cost's unit (runtime 10-31): the values as written, or percent of each maximum.
    if (key === 'measure')
      return (
        <DetailRow key={key} label={settingLabels.measure}>
          <select
            value={v.measure === '' ? '' : v.measure === 'percent' ? 'percent' : 'value'}
            onChange={e => set('measure', e.target.value === 'percent' ? 'percent' : undefined)}
          >
            {v.measure === '' && <Unchosen />}
            <option value="value">{tr('수치')}</option>
            <option value="percent">{tr('최대치의 %')}</option>
          </select>
        </DetailRow>
      );
    if (key === 'restore')
      return (
        <DetailRow key={key} label={settingLabels.restore}>
          <input
            type="checkbox"
            checked={v.restore === 'end'}
            onChange={e => set('restore', e.target.checked ? 'end' : undefined)}
          />
        </DetailRow>
      );

    // A ragdoll's direction picks where the push comes from; its force defaults by direction (runtime 0.12.278).
    if (key === 'direction')
      return (
        <DetailRow key={key} label={settingLabels.direction}>
          {/* Six directions are a list (mockup ⑦). */}
          <select
            aria-label={settingLabels.direction}
            value={v.direction ?? 'down'}
            onChange={e => set('direction', e.target.value === 'down' ? undefined : e.target.value)}
          >
            {v.direction === '' && <Unchosen />}
            {ragdollDirections.map(d => (
              <option key={d} value={d}>
                {ragdollLabels[d]}
              </option>
            ))}
          </select>
        </DetailRow>
      );
    if (key === 'force') {
      const def = ragdollForce[v.direction ?? 'down'] ?? 1;
      return (
        <Prop
          key={key}
          id={id}
          label={settingLabels.force}
          value={v.force === undefined ? def : Number(v.force)}
          initial={def}
          max={20}
          change={value => set('force', value === def ? undefined : String(value))}
        />
      );
    }
    // A window's span is a registered function's (runtime 11-02): 0 is none.
    if (isSpan(v.op, key))
      return registry ? (
        <Prop
          key={key}
          id={id}
          label={tr('지속 시간(초)')}
          value={Number(v[key] ?? 0)}
          initial={0}
          min={spanRange[0]}
          max={spanRange[1]}
          change={value => set(key, value ? String(value) : undefined)}
        />
      ) : null;
    const [min, max] = settingRange(key) ?? [0, 600],
      def = Number(settingDefault[key] ?? 0);
    return (
      <Prop
        key={key}
        id={id}
        label={settingLabels[key]}
        value={v[key] === undefined ? def : Number(v[key])}
        initial={def}
        min={min}
        max={max}
        change={value => set(key, String(value))}
      />
    );
  };
  // A window's span is a registered function's own (runtime 11-02).
  const fields = (
    valuesOnly ? valueFields(v.op) : [...fieldsOf(v.op), ...(registry && windowOns.includes(v.op) ? ['duration'] : [])]
  ).filter(k => !(noDuration && k === 'duration'));
  return (
    <>
      {!timeline && (
        <>
          <Prop
            id="kind"
            label={tr('기능')}
            value={v.op}
            change={op => (v.op ? set('op', op) : setMany({op, ...unchosen(op, pair && !registry)}))}
            options={(registry ? eventOps : operations)
              // The magic function is one choice; its action is below (11-01).
              .filter(op => !isMagic(op) || op === (isMagic(v.op) ? v.op : magicOps[0]))
              .map(op => [op, isMagic(op) ? tr('마법 효과') : opInfo[op].label])}
          />
          {!registry && (
            <DetailRow label={t('time.afterStart')} hint={t('detail.effectTimeHint')}>
              <input
                type="number"
                min={0}
                max={600}
                step={0.05}
                value={v.at ?? ''}
                onChange={e => set('at', e.target.value || undefined)}
              />
            </DetailRow>
          )}
        </>
      )}
      {/* A registered event's function changes its sender (0.12.273) and an ordinary action's the actor playing it;
          a pair's clip time has no sender, so a function that changes an actor names the role (0.12.275). A
          player-only one (shake, time) runs when the player is in the pair. */}
      {pair && !registry && !self && !info?.player && (
        <Prop
          id="receiver"
          label={v.op === 'strike' ? tr('공격하는 쪽') : tr('적용')}
          value={v.target ?? 'both'}
          change={value => set('target', value === 'both' ? undefined : value)}
          options={pairRoles.map(x => [x, pairRoleLabels[x]])}
        />
      )}
      {isMagic(v.op) && !valuesOnly && (
        <DetailRow label={tr('동작')}>
          <span className="moment-seg" role="group" aria-label={tr('동작')}>
            {magicActions().map(([op, label]) => (
              <button key={op} type="button" aria-pressed={v.op === op} onClick={() => v.op !== op && set('op', op)}>
                {label}
              </button>
            ))}
          </span>
        </DetailRow>
      )}
      {v.op === 'strike' ? (
        // Whom and how are the registry's, the numbers a node's (runtime 0.12.281); a clip-time strike holds both.
        <StrikeFields
          values={v}
          set={set}
          setMany={setMany}
          kinds={!valuesOnly}
          numbers={!registry}
          duration={!noDuration}
        />
      ) : (
        fields.filter(k => !advanced.includes(k)).map(field)
      )}
      {/* 지연 is one field: a row like the others, not a folded 고급 (docs/mockup-layout-audit ⑪). A function that
          has none (활 발사, runtime 0.12.303) shows none. */}
      {advanced.filter(k => fields.includes(k)).map(field)}
    </>
  );
}
