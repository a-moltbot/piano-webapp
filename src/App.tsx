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
  const engineRef = useRef(createPianoEngine());
  const keyDefs = useMemo(() => buildKeyDefs(), []);

  const [audioEnabled, setAudioEnabled] = useState(false);
  const [transpose, setTranspose] = useState(0); // semitones from C
  const [pressed, setPressed] = useState<Record<string, boolean>>({});

  const transposeName = formatKeyName(transpose);

  const noteFor = (kd: KeyDef) => transposeNoteName(kd.baseNote, transpose);

  const press = async (kd: KeyDef) => {
    const phys = kd.physical;
    if (pressed[phys]) return;

    if (!audioEnabled) {
      await engineRef.current.start();
      setAudioEnabled(true);
    }

    const note = noteFor(kd);
    engineRef.current.noteOn(note);
    setPressed((p) => ({ ...p, [phys]: true }));
  };

  const release = (kd: KeyDef) => {
    const phys = kd.physical;
    if (!pressed[phys]) return;
    const note = noteFor(kd);
    engineRef.current.noteOff(note);
    setPressed((p) => ({ ...p, [phys]: false }));
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;

      if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
        e.preventDefault();
        setTranspose((t) => t - 1);
        return;
      }
      if (e.key === "ArrowRight" || e.key === "ArrowUp") {
        e.preventDefault();
        setTranspose((t) => t + 1);
        return;
      }

      const kd = keyDefs.find((k) => k.physical === e.key.toLowerCase());
      if (!kd) return;
      void press(kd);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const kd = keyDefs.find((k) => k.physical === e.key.toLowerCase());
      if (!kd) return;
      release(kd);
    };

    window.addEventListener("keydown", onKeyDown, { passive: false });
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [keyDefs, pressed, audioEnabled, transpose]);

  useEffect(() => {
    return () => engineRef.current.dispose();
  }, []);

  const row = (rowKind: RowKind) => {
    const keys = keyDefs.filter((k) => k.row === rowKind);
    return (
      <div className="grid grid-cols-7 gap-2">
        {keys.map((k) => {
          const isDown = !!pressed[k.physical];
          return (
            <button
              key={`${rowKind}-${k.physical}`}
              className={
                "select-none rounded-2xl border border-white/10 px-3 py-6 text-left shadow-sm active:scale-[0.99] " +
                (isDown
                  ? "bg-white/20"
                  : rowKind === "mid"
                  ? "bg-white/10"
                  : "bg-white/5 hover:bg-white/10")
              }
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                void press(k);
              }}
              onPointerUp={() => release(k)}
              onPointerCancel={() => release(k)}
              onPointerLeave={() => release(k)}
            >
              <div className="text-lg font-semibold">{k.solfege}</div>
              <div className="mt-1 text-xs opacity-80">
                {k.physical.toUpperCase()} • {noteFor(k)}
              </div>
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
          <div className="flex flex-wrap gap-x-4 gap-y-1 opacity-90">
            <span>Rows: Z/X/C/B/N/M/, (−1 octave) • A/S/D/H/J/K/L (C4) • Q/W/E/Y/U/I/O (+1 octave)</span>
            <span>Arrow keys: transpose semitone (default C)</span>
          </div>
          <div className="mt-2 flex gap-2">
            <button
              className="rounded-xl border border-white/10 bg-white/10 px-3 py-2 text-sm hover:bg-white/15"
              onClick={() => setTranspose(0)}
            >
              Reset to C
            </button>
            <button
              className="rounded-xl border border-white/10 bg-white/10 px-3 py-2 text-sm hover:bg-white/15"
              onClick={async () => {
                await engineRef.current.start();
                setAudioEnabled(true);
              }}
            >
              {audioEnabled ? "Audio enabled" : "Tap to enable audio"}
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
