import { useEffect, useRef, useState } from "react";
import { Headphones, Play, Square } from "lucide-react";

export type PracticeVerse = { numberInSurah: number; text: string; audioUrl: string };

/** A user-initiated practice session only: listening never verifies memorization or earns XP. */
export function QuranListening({ verses, reciter, initialAyah }: { verses: PracticeVerse[]; reciter: string; initialAyah: number }) {
  const [selected, setSelected] = useState(initialAyah);
  const [repeat, setRepeat] = useState(3);
  const [hidden, setHidden] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [completed, setCompleted] = useState(0);
  const [error, setError] = useState("");
  const audio = useRef<HTMLAudioElement>(null);
  const session = useRef({ generation: 0, active: false, completed: 0 });
  const verse = verses.find(a=>a.numberInSurah===selected) ?? verses[0];

  useEffect(() => {
    const element = audio.current;
    return () => {
      session.current.active = false;
      session.current.generation++;
      element?.pause();
    };
  }, []);

  function endSession(message = "") {
    session.current.active = false;
    session.current.generation++;
    audio.current?.pause();
    setPlaying(false);
    setError(message);
  }

  function play(element: HTMLAudioElement) {
    const generation = session.current.generation;
    element.play().catch(() => {
      if (session.current.active && session.current.generation === generation)
        endSession("Audio is unavailable. Check your connection and try again.");
    });
  }

  function start() {
    const element = audio.current;
    if (!element || !verse?.audioUrl || session.current.active) return;
    session.current = { generation: session.current.generation + 1, active: true, completed: 0 };
    setCompleted(0);
    setError("");
    setPlaying(true);
    element.currentTime = 0;
    play(element);
  }

  function onEnded() {
    const element = audio.current;
    if (!element || !session.current.active) return;
    const count = ++session.current.completed;
    setCompleted(count);
    if (count >= repeat) {
      endSession();
      return;
    }
    element.currentTime = 0;
    play(element);
  }

  if (!verse) return <p>There are no ayat in this assignment.</p>;
  return <div className="qj-listening">
    <div className="qj-listening-heading"><Headphones size={20}/><strong>Listening practice</strong></div>
    <p className="qj-subtitle">{reciter} · Listen carefully, then recite from memory.</p>
    <div className="qj-listening-options">
      <label>Ayah<select disabled={playing} value={verse.numberInSurah} onChange={e=>{setSelected(Number(e.target.value));setCompleted(0);setError("");setHidden(false);}}>
        {verses.map(a=><option key={a.numberInSurah} value={a.numberInSurah}>{a.numberInSurah}</option>)}
      </select></label>
      <label>Repetitions<select disabled={playing} value={repeat} onChange={e=>{setRepeat(Number(e.target.value));setCompleted(0);setError("");}}>
        {[1,3,5,10].map(n=><option key={n} value={n}>{n}×</option>)}
      </select></label>
    </div>
    {hidden?<p className="qj-subtitle">Try reciting the ayah without looking.</p>:<p lang="ar" dir="rtl" className="qj-arabic">{verse.text}</p>}
    <audio ref={audio} src={verse.audioUrl} preload="none" onEnded={onEnded} onError={()=>{if(session.current.active)endSession("Audio is unavailable. Try again.");}}/>
    <div className="qj-listening-actions">
      {playing?<button type="button" className="qj-button" onClick={()=>endSession()}><Square size={16}/> Stop</button>
        :<button type="button" className="qj-button" disabled={!verse.audioUrl} onClick={start}><Play size={16}/> Listen {repeat}×</button>}
      <button type="button" className="qj-practice-toggle" onClick={()=>setHidden(v=>!v)}>{hidden?"Reveal ayah":"Hide text"}</button>
    </div>
    <progress max={repeat} value={completed} aria-label="Listening repetitions"/>
    <p role="status" className="qj-subtitle">{completed===repeat?"MashaAllah! Now recite it back.":completed+" of "+repeat+" listens complete"}</p>
    {error && <p role="alert">{error}</p>}
  </div>;
}
