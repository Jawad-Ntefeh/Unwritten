import { useState, type ReactNode } from 'react'
import {
  fieldPatch,
  providerById,
  providersFor,
  resolvedValues,
  slotProblem,
  SLOT_CAPABILITY,
  type FieldDef,
  type Slot,
  type SlotSettings,
} from '../ai/providers'
import { SystemWindow } from './system/SystemWindow'
import styles from './system/controls.module.css'

/**
 * The settings window of one AI slot, built entirely from the provider
 * registry: a new provider shows up here with its own fields and no UI work.
 * Keys stay in this browser and go only to the chosen provider (or the
 * player's own relay).
 */

export interface SlotSettingsProps {
  slot: Slot
  title: string
  settings: SlotSettings
  update: (patch: Partial<SlotSettings>) => void
  testConnection: () => Promise<string>
  /** Label of the "no provider" choice. */
  noneLabel: string
  /** Slot-specific controls shown beside the provider (tone, style). */
  extra?: ReactNode
  /** Shown under the fields (what the slot does, what it costs). */
  note?: ReactNode
  /** The latest error from the slot's work, if any. */
  error?: string | null
}

export function SlotSettingsWindow(props: SlotSettingsProps) {
  const { slot, settings, update } = props
  const capability = SLOT_CAPABILITY[slot]
  const def = providerById(settings.provider)
  const [test, setTest] = useState<string | null>(null)

  const change = (patch: Partial<SlotSettings>) => {
    setTest(null)
    update(patch)
  }

  return (
    <SystemWindow title={props.title}>
      <div className={styles.row}>
        <label className={styles.field}>
          Provider
          <select value={settings.provider} onChange={(e) => change({ provider: e.target.value })}>
            <option value="none">{props.noneLabel}</option>
            {providersFor(capability).map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
                {p.needsRelay ? ' (needs a relay)' : ''}
              </option>
            ))}
          </select>
        </label>
        {props.extra}
      </div>
      {def && (
        // Keyed by provider: drafts never carry one provider's key into another's form.
        <ProviderFields
          key={`${slot}:${def.id}`}
          {...props}
          change={change}
          test={test}
          setTest={setTest}
          fields={def.fields[capability] ?? []}
          needsRelay={def.needsRelay}
          keyNote={def.keyNote}
        />
      )}
    </SystemWindow>
  )
}

interface ProviderFieldsProps extends SlotSettingsProps {
  change: (patch: Partial<SlotSettings>) => void
  test: string | null
  setTest: (t: string | null) => void
  fields: readonly FieldDef[]
  needsRelay: boolean
  keyNote: string
}

function ProviderFields(props: ProviderFieldsProps) {
  const { settings, change, fields, slot } = props
  const capability = SLOT_CAPABILITY[slot]
  const values = resolvedValues(settings, capability)
  const own = settings.values[settings.provider] ?? {}
  const [testing, setTesting] = useState(false)
  const [keyDraft, setKeyDraft] = useState(settings.apiKey)
  const problem = slotProblem({ ...settings, apiKey: keyDraft }, slot)
  const listId = (f: FieldDef) => `${slot}-${settings.provider}-${f.id}-list`

  return (
    <>
      {fields.map((f) => {
        if (f.kind === 'secret') {
          return (
            <label key={f.id} className={styles.field}>
              {f.label}
              {f.required ? '' : ' (optional)'}
              <input
                type="password"
                autoComplete="off"
                spellCheck={false}
                value={keyDraft}
                placeholder={f.placeholder}
                onChange={(e) => setKeyDraft(e.target.value)}
                onBlur={() => keyDraft !== settings.apiKey && change({ apiKey: keyDraft.trim() })}
              />
            </label>
          )
        }
        if (f.kind === 'select') {
          return (
            <label key={f.id} className={styles.field}>
              {f.label}
              <select
                value={values[f.id]}
                onChange={(e) => change(fieldPatch(settings, f.id, e.target.value))}
              >
                {f.options?.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
          )
        }
        return (
          <label key={f.id} className={styles.field}>
            {f.label}
            {f.default ? ` (blank for ${f.default})` : ''}
            <DraftInput
              value={own[f.id] ?? ''}
              placeholder={f.default ?? f.placeholder}
              list={f.suggestions ? listId(f) : undefined}
              onCommit={(v) => change(fieldPatch(settings, f.id, v))}
            />
            {f.suggestions && (
              <datalist id={listId(f)}>
                {f.suggestions.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            )}
            {f.help && <span className={styles.note}>{f.help}</span>}
          </label>
        )
      })}
      <label className={styles.field}>
        Relay URL ({props.needsRelay ? 'required for this provider' : 'optional'})
        <DraftInput
          value={settings.relayUrl}
          placeholder="https://unwritten-relay.<you>.workers.dev"
          onCommit={(v) => change({ relayUrl: v })}
        />
      </label>
      <label className={styles.check}>
        <input
          type="checkbox"
          checked={settings.rememberKey}
          onChange={(e) => change({ rememberKey: e.target.checked })}
        />
        Remember the key on this device
      </label>
      <div className={styles.buttons}>
        <button
          className={styles.button}
          disabled={testing || problem !== null}
          title={problem ?? undefined}
          onClick={() => {
            if (keyDraft !== settings.apiKey) change({ apiKey: keyDraft.trim() })
            setTesting(true)
            // Let the key commit before the test reads the settings.
            void Promise.resolve()
              .then(() => props.testConnection())
              .then(props.setTest)
              .finally(() => setTesting(false))
          }}
        >
          {testing ? 'Testing…' : 'Test connection'}
        </button>
        {settings.apiKey && (
          <button
            className={`${styles.button} ${styles.danger}`}
            onClick={() => {
              setKeyDraft('')
              change({ apiKey: '', rememberKey: false })
            }}
          >
            Forget key
          </button>
        )}
      </div>
      {problem && <p className={styles.note}>{problem}</p>}
      {props.test && (
        <p className={props.test.startsWith('Connected') ? styles.pass : styles.error}>
          {props.test}
        </p>
      )}
      {props.error && <p className={styles.error}>{props.error}</p>}
      <p className={styles.note}>
        {props.note} Your key stays in this browser and is sent only to {props.keyNote}
        {settings.relayUrl.trim() ? ' through your relay' : ''}. Without “remember”, it is forgotten
        when this tab closes.
      </p>
    </>
  )
}

/** A text input that saves on blur or Enter, so typing does not start requests. */
function DraftInput(props: {
  value: string
  placeholder?: string
  list?: string
  onCommit: (value: string) => void
}) {
  const [draft, setDraft] = useState(props.value)
  const commit = () => draft.trim() !== props.value && props.onCommit(draft.trim())
  return (
    <input
      spellCheck={false}
      value={draft}
      placeholder={props.placeholder}
      list={props.list}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && commit()}
    />
  )
}
