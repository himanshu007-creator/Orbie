import { Check, ChevronLeft, ChevronRight, Download, Plug, Plus, Shield, Trash2, Upload, X } from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import type { HomeDraft } from '@receipts/core';
import { applyConfig } from '../scene/layout.ts';
import { flyToOverview, flyToRoom } from '../scene/shots.ts';
import { noteInput, scene } from '../scene/store.ts';
import type { App } from '../state/app.ts';
import { useStore } from '../state/store.ts';
import { sfx } from '../ui/sfx.ts';
import { go } from '../shell/route.ts';
import { Select, type Option } from '../ui/Select.tsx';
import { Connect } from './Connect.tsx';
import {
  MAX_DEVICES,
  MAX_ROOMS,
  PRESETS,
  STYLE_CHOICES,
  addDevice,
  addRoom,
  draft,
  parseImport,
  problems,
  removeDevice,
  removeRoom,
  renameRoom,
  setLevel,
  toggleProtected,
  type Preset,
} from './draft.ts';
import { TEMPLATES } from '@receipts/core';

type Step = 'start' | 'connect' | 'rooms' | 'devices' | 'review';
const STEPS: { id: Exclude<Step, 'connect'>; label: string }[] = [
  { id: 'start', label: 'Start' },
  { id: 'rooms', label: 'Rooms' },
  { id: 'devices', label: 'Devices' },
  { id: 'review', label: 'Review' },
];

const FLOORS: Option<0 | -1>[] = [
  { value: 0, label: 'Upstairs' },
  { value: -1, label: 'Basement' },
];

const download = (home: HomeDraft) => {
  const a = Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(new Blob([JSON.stringify(home, null, 2)], { type: 'application/json' })),
    download: 'home.json',
  });
  a.click();
  URL.revokeObjectURL(a.href);
};

/** A new device drops in with a bounce and a soft sound, and Orbie claps. */
const celebrate = (id: string) => {
  scene.set((s) => ({ born: { ...s.born, [id]: performance.now() }, mascot: 'happy' }));
  sfx.pop();
  setTimeout(() => scene.set({ mascot: 'idle' }), 1500);
};

function Start({ onPick, onConnect }: { onPick(home: HomeDraft): void; onConnect(): void }) {
  const [error, setError] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const { home, error } = parseImport(await f.text());
    if (home) onPick(home);
    setError(error ?? '');
  };
  return (
    <>
      <h2>Where do you want to start?</h2>
      <div className="choices">
        {TEMPLATES.map((t) => (
          <button key={t.id} type="button" className="choice" onClick={() => onPick(structuredClone(t.home))}>
            <b>{t.label}</b>
            <small>
              {t.home.devices.length
                ? `${t.home.rooms.length} rooms, ${t.home.devices.length} devices`
                : 'One room, no devices'}
            </small>
          </button>
        ))}
        <button type="button" className="choice" onClick={onConnect}>
          <b>
            <Plug size={14} aria-hidden /> Connect Home Assistant
          </b>
          <small>Import the devices you already have</small>
        </button>
        <button type="button" className="choice" onClick={() => file.current?.click()}>
          <b>
            <Upload size={14} aria-hidden /> Import home.json
          </b>
          <small>A file you saved earlier</small>
        </button>
      </div>
      <input
        ref={file}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={onFile}
        aria-label="Import home.json"
      />
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </>
  );
}

function Rooms({ home, set }: { home: HomeDraft; set(h: HomeDraft): void }) {
  const [name, setName] = useState('');
  return (
    <>
      <h2>Rooms</h2>
      <ul className="rows">
        {home.rooms.map((r) => (
          <li key={r.id}>
            <input
              aria-label={`Name of ${r.name}`}
              value={r.name}
              maxLength={24}
              onChange={(e) => set(renameRoom(home, r.id, e.target.value))}
            />
            <Select
              label={`Floor of ${r.name}`}
              value={r.level}
              options={FLOORS}
              onChange={(level) => set(setLevel(home, r.id, level))}
            />
            <button
              type="button"
              className="soft icon"
              aria-label={`Remove ${r.name}`}
              disabled={home.rooms.length <= 1}
              onClick={() => set(removeRoom(home, r.id))}
            >
              <Trash2 size={16} aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      <form
        className="add"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          set(addRoom(home, name.trim()));
          setName('');
        }}
      >
        <input
          aria-label="New room name"
          placeholder="Add a room, for example Office"
          value={name}
          maxLength={24}
          onChange={(e) => setName(e.target.value)}
        />
        <button type="submit" className="soft" disabled={home.rooms.length >= MAX_ROOMS || !name.trim()}>
          <Plus size={16} aria-hidden /> Add
        </button>
      </form>
      <small className="dim">
        {home.rooms.length} of {MAX_ROOMS} rooms
      </small>
    </>
  );
}

function Devices({ home, set }: { home: HomeDraft; set(h: HomeDraft): void }) {
  const [room, setRoom] = useState(home.rooms[0]!.id);
  const [name, setName] = useState('');
  const [style, setStyle] = useState(STYLE_CHOICES[0]!.style);
  const [guard, setGuard] = useState(false);
  const [aliases, setAliases] = useState('');
  const current = home.rooms.some((r) => r.id === room) ? room : home.rooms[0]!.id;

  const add = (p: Omit<Preset, 'label'>) => {
    const next = addDevice(home, current, p);
    if (next === home) return;
    set(next);
    celebrate(next.devices.at(-1)!.id);
    flyToRoom(current);
    noteInput();
  };
  const choice = STYLE_CHOICES.find((c) => c.style === style)!;

  return (
    <>
      <h2>Devices</h2>
      <div className="field">
        <span>Room</span>
        <Select<string>
          label="Room"
          value={current}
          options={home.rooms.map((r) => ({ value: r.id, label: r.name }))}
          onChange={setRoom}
        />
      </div>
      <div className="chips-row" role="group" aria-label="One-tap presets">
        {PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            className="soft"
            disabled={home.devices.length >= MAX_DEVICES}
            onClick={() => add(p)}
          >
            <Plus size={14} aria-hidden /> {p.label}
          </button>
        ))}
      </div>
      <form
        className="custom"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          add({
            name: name.trim(),
            kind: choice.kind,
            style,
            protected: guard,
            initial: choice.kind === 'lock' ? 'locked' : undefined,
            aliases: aliases
              .split(',')
              .map((a) => a.trim())
              .filter(Boolean),
          });
          setName('');
          setAliases('');
          setGuard(false);
        }}
      >
        <input
          aria-label="Device name"
          placeholder="Name, for example Reading lamp"
          value={name}
          maxLength={32}
          onChange={(e) => setName(e.target.value)}
        />
        <div className="styles" role="radiogroup" aria-label="Style">
          {STYLE_CHOICES.map((c) => (
            <button
              key={c.style}
              type="button"
              role="radio"
              aria-checked={style === c.style}
              className="style"
              onClick={() => setStyle(c.style)}
            >
              {c.label}
            </button>
          ))}
        </div>
        <label className="check">
          <input type="checkbox" checked={guard} onChange={(e) => setGuard(e.target.checked)} />
          <span>
            <b>
              <Shield size={14} aria-hidden /> Protect this device
            </b>{' '}
            Never turned off without your OK.
          </span>
        </label>
        <input
          aria-label="Other names (optional)"
          placeholder="Other names it answers to, comma separated"
          value={aliases}
          onChange={(e) => setAliases(e.target.value)}
        />
        <button type="submit" className="btn" disabled={!name.trim() || home.devices.length >= MAX_DEVICES}>
          <Plus size={16} aria-hidden /> Add device
        </button>
      </form>
      <ul className="rows tight">
        {home.devices
          .filter((d) => d.room === current)
          .map((d) => (
            <li key={d.id}>
              <span>{d.name}</span>
              <button
                type="button"
                className="soft icon"
                aria-pressed={!!d.protected}
                aria-label={`${d.protected ? 'Unprotect' : 'Protect'} ${d.name}`}
                onClick={() => set(toggleProtected(home, d.id))}
              >
                <Shield size={16} aria-hidden />
              </button>
              <button
                type="button"
                className="soft icon"
                aria-label={`Remove ${d.name}`}
                onClick={() => set(removeDevice(home, d.id))}
              >
                <X size={16} aria-hidden />
              </button>
            </li>
          ))}
      </ul>
      <small className="dim">
        {home.devices.length} of {MAX_DEVICES} devices
      </small>
    </>
  );
}

function Review({ home, onSave, saving }: { home: HomeDraft; onSave(): void; saving: boolean }) {
  const issues = problems(home);
  // The camera tours each room, then pulls back, so you can see what you built.
  useEffect(() => {
    const timers = home.rooms.map((r, i) => setTimeout(() => flyToRoom(r.id), 400 + i * 1800));
    timers.push(setTimeout(() => flyToOverview(), 400 + home.rooms.length * 1800));
    return () => timers.forEach(clearTimeout);
  }, [home.rooms]);
  return (
    <>
      <h2>Review</h2>
      <p>
        {home.name}: {home.rooms.length} rooms, {home.devices.length} devices,{' '}
        {home.devices.filter((d) => d.protected).length} protected.
      </p>
      {issues.length > 0 && (
        <ul className="error" role="alert">
          {issues.map((i) => (
            <li key={i}>{i}</li>
          ))}
        </ul>
      )}
      <div className="actions">
        <button type="button" className="btn big" disabled={issues.length > 0 || saving} onClick={onSave}>
          <Check size={18} aria-hidden /> Save and open the demo
        </button>
        <button type="button" className="soft big" onClick={() => download(home)}>
          <Download size={16} aria-hidden /> Download home.json
        </button>
      </div>
    </>
  );
}

/** The wizard: a form on the left and, behind it, the live 3D preview of the home being built. */
export function Setup({ app }: { app: App }) {
  const home = useStore(draft, (d) => d.home);
  const config = useStore(app.store, (s) => s.config);
  const [step, setStep] = useState<Step>('start');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!draft.get().home && config) draft.set({ home: structuredClone(config) });
  }, [config]);
  useEffect(() => {
    if (home) applyConfig(home);
  }, [home]);
  // Leaving the wizard puts the saved home back on stage, whether or not anything was saved.
  useEffect(
    () => () => {
      draft.set({ home: undefined });
      void app.loadHome();
    },
    [app],
  );

  if (!home) return null;
  const set = (h: HomeDraft) => draft.set({ home: h });
  const at = STEPS.findIndex((s) => s.id === (step === 'connect' ? 'start' : step));
  const next = STEPS[at + 1];
  const back = STEPS[at - 1];

  return (
    <aside className="setup" data-hud aria-label="Set up my home">
      <header>
        <button type="button" className="soft" onClick={() => go('#/app')}>
          <ChevronLeft size={16} aria-hidden /> Back to the demo
        </button>
        <ol className="stepper" aria-label="Steps">
          {STEPS.map((s, i) => (
            <li key={s.id} aria-current={s.id === step ? 'step' : undefined} data-done={i < at}>
              {s.label}
            </li>
          ))}
        </ol>
      </header>
      <div className="step" key={step}>
        {step === 'start' && (
          <Start
            onConnect={() => setStep('connect')}
            onPick={(h) => {
              set(h);
              setStep('rooms');
            }}
          />
        )}
        {step === 'connect' && (
          <Connect
            app={app}
            onBack={() => setStep('start')}
            onDone={(h) => {
              set(h);
              setStep('review');
            }}
          />
        )}
        {step === 'rooms' && <Rooms home={home} set={set} />}
        {step === 'devices' && <Devices home={home} set={set} />}
        {step === 'review' && (
          <Review
            home={home}
            saving={saving}
            onSave={() => {
              setSaving(true);
              void app.saveHome(home).then(
                () => go('#/app'),
                () => setSaving(false),
              );
            }}
          />
        )}
      </div>
      {step !== 'start' && step !== 'connect' && (
        <footer>
          {back && (
            <button type="button" className="soft" onClick={() => setStep(back.id)}>
              <ChevronLeft size={16} aria-hidden /> {back.label}
            </button>
          )}
          {next && (
            <button type="button" className="btn" onClick={() => setStep(next.id)}>
              {next.label} <ChevronRight size={16} aria-hidden />
            </button>
          )}
        </footer>
      )}
    </aside>
  );
}
