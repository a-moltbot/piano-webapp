import { useEffect, useMemo, useRef, useState } from "react";
import { createPianoEngine } from "./piano";
import { formatKeyName, KEY_LAYOUT, SOLFEGE, transposeNoteName } from "./noteMap";

type RowKind = "high" | "mid" | "low";

type KeyDef = {
  row: RowKind;
  physical: string;
  solfege: string;
  baseNote: string; // e.g. C4
};

function buildKeyDefs(): KeyDef[] {
  const degrees = SOLFEGE; // 7

  const mkRow = (row: RowKind, octave: number) => {
    const physical = KEY_LAYOUT[row];
    return physical.map((k, i) => {
      const d = degrees[i];
      return {
        row,
        physical: k,
        solfege: d.solfege,
        baseNote: `${d.note}${octave}`,
      };
    });
  };

  // mid row is the reference (C4). high +1 octave, low -1 octave.
  return [...mkRow("high", 5), ...mkRow("mid", 4), ...mkRow("low", 3)];
}

export default function App() {
  // IMPORTANT: don't call createPianoEngine() during render.
  // React re-renders often (hover/pressed/help) and that would create + connect new audio graphs repeatedly,
  // causing distortion to ramp up over time.
  const engineRef = useRef<ReturnType<typeof createPianoEngine> | null>(null);
  if (!engineRef.current) {
    engineRef.current = createPianoEngine();
  }
  const keyDefs = useMemo(() => buildKeyDefs(), []);

  const [audioEnabled, setAudioEnabled] = useState(false);
  const [transpose, setTranspose] = useState(0); // semitones from C
  const [pressed, setPressed] = useState<Record<string, boolean>>({});
  // Important: remember the exact note we attacked per physical key.
  // Otherwise, changing transpose while holding a key will "release" the wrong note,
  // leaking voices until the graph overloads (crackle -> silence).
  const activeNotesRef = useRef<Record<string, string>>({});
  const [hovered, setHovered] = useState<string | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);

  const transposeName = formatKeyName(transpose);

  const noteFor = (kd: KeyDef) => transposeNoteName(kd.baseNote, transpose);

  const startInFlight = useRef<Promise<void> | null>(null);

  const ensureAudioStarted = async () => {
    if (audioEnabled) return true;
    // Prevent spamming Tone.start() from repeated key presses.
    try {
      if (!startInFlight.current) {
        startInFlight.current = engineRef.current!.start();
      }
      await startInFlight.current;
      setAudioEnabled(true);
      return true;
    } catch {
      // Browser refused (not a valid user gesture). Keep audio disabled.
      return false;
    } finally {
      startInFlight.current = null;
    }
  };

  const press = async (kd: KeyDef) => {
    const phys = kd.physical;
    if (pressed[phys]) return;

    const ok = await ensureAudioStarted();
    if (!ok) {
      // Require explicit click/tap on the Enable Audio button.
      return;
    }

    const note = noteFor(kd);
    activeNotesRef.current[phys] = note;
    engineRef.current!.noteOn(note);
    setPressed((p) => ({ ...p, [phys]: true }));
  };

  const release = (kd: KeyDef) => {
    const phys = kd.physical;
    if (!pressed[phys]) return;

    const note = activeNotesRef.current[phys] ?? noteFor(kd);
    delete activeNotesRef.current[phys];
    engineRef.current!.noteOff(note);
    setPressed((p) => ({ ...p, [phys]: false }));
  };

  const releaseAll = () => {
    const active = activeNotesRef.current;
    for (const phys of Object.keys(active)) {
      engineRef.current!.noteOff(active[phys]);
      delete active[phys];
    }
    setPressed({});
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;

      if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
        e.preventDefault();
        releaseAll();
        setTranspose((t) => t - 1);
        return;
      }
      if (e.key === "ArrowRight" || e.key === "ArrowUp") {
        e.preventDefault();
        releaseAll();
        setTranspose((t) => t + 1);
        return;
      }

      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      const kd = keyDefs.find((d) => d.physical === k);
      if (!kd) return;
      void press(kd);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      const kd = keyDefs.find((d) => d.physical === k);
      if (!kd) return;
      release(kd);
    };

    const onBlur = () => releaseAll();
    const onVis = () => {
      if (document.hidden) releaseAll();
    };

    window.addEventListener("keydown", onKeyDown, { passive: false });
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [keyDefs, pressed, audioEnabled, transpose]);

  useEffect(() => {
    return () => engineRef.current?.dispose();
  }, []);

  const row = (rowKind: RowKind) => {
    const keys = keyDefs.filter((k) => k.row === rowKind);
    return (
      <div className="grid grid-cols-7 gap-2">
        {keys.map((k) => {
          const isDown = !!pressed[k.physical];
          const showDetails = helpOpen || hovered === k.physical;
          return (
            <button
              key={`${rowKind}-${k.physical}`}
              className={
                "relative select-none rounded-2xl border border-white/10 px-3 py-6 text-left shadow-sm active:scale-[0.99] " +
                (isDown
                  ? "bg-white/20"
                  : rowKind === "mid"
                  ? "bg-white/10"
                  : "bg-white/5 hover:bg-white/10")
              }
              onPointerEnter={() => setHovered(k.physical)}
              onPointerLeave={() => {
                setHovered((h) => (h === k.physical ? null : h));
                release(k);
              }}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                void press(k);
              }}
              onPointerUp={() => release(k)}
              onPointerCancel={() => release(k)}
            >
              <div className="text-lg font-semibold">{k.solfege}</div>
              {showDetails ? (
                <div className="mt-1 text-xs opacity-80">
                  {k.physical.toUpperCase()} • {noteFor(k)}
                </div>
              ) : (
                <div className="mt-1 text-xs opacity-40">&nbsp;</div>
              )}
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <div className="min-h-full bg-gradient-to-b from-zinc-950 to-zinc-900 text-zinc-50">
      <div className="mx-auto flex max-w-md flex-col gap-4 p-4">
        <header className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Piano</h1>
            <p className="text-sm opacity-80">Phone-first electric-ish piano • low-latency Tone.js</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-right">
            <div className="text-xs opacity-80">Key</div>
            <div className="text-lg font-semibold">{transposeName}</div>
          </div>
        </header>

        <div className="rounded-2xl border border-white/10 bg-white/5 p-3 text-sm leading-relaxed">
          <div className="flex items-center justify-between gap-2">
            <div className="opacity-90">Arrow keys transpose (default C).</div>
            <button
              className="rounded-xl border border-white/10 bg-white/10 px-3 py-2 text-sm hover:bg-white/15"
              onClick={() => setHelpOpen((v) => !v)}
            >
              {helpOpen ? "Hide help" : "Help"}
            </button>
          </div>

          {helpOpen ? (
            <div className="mt-2 space-y-1 text-xs opacity-80">
              <div>Keybinds:</div>
              <div>+1 octave: Q W E U I O P</div>
              <div>C4 row: A S D J K L ;</div>
              <div>-1 octave: Z X C M , . /</div>
              <div className="pt-1">Tip: hover (or long-press) keys to see note labels.</div>
            </div>
          ) : null}

          <div className="mt-3 flex flex-wrap gap-2">
            <button
              className="rounded-xl border border-white/10 bg-white/10 px-3 py-2 text-sm hover:bg-white/15"
              onClick={() => {
                releaseAll();
                setTranspose(0);
              }}
            >
              Reset to C
            </button>
            <button
              className="rounded-xl border border-white/10 bg-white/10 px-3 py-2 text-sm hover:bg-white/15"
              onClick={() => releaseAll()}
            >
              Panic (stop notes)
            </button>
            <button
              className="rounded-xl border border-white/10 bg-white/10 px-3 py-2 text-sm hover:bg-white/15"
              onClick={async () => {
                const ok = await ensureAudioStarted();
                if (!ok) {
                  // no-op; browser will keep it suspended
                }
              }}
            >
              {audioEnabled ? "Audio enabled" : "Click to enable audio"}
            </button>
          </div>
        </div>

        <main className="flex flex-col gap-3">
          {row("high")}
          {row("mid")}
          {row("low")}
        </main>

        <footer className="pt-2 text-center text-xs opacity-60">
          Tip: on iOS, flip silent mode off and use headphones for best results.
        </footer>
      </div>
    </div>
  );
}
