import { AnimatePresence, motion } from "framer-motion";
import TalkingFace from "../components/TalkingFace.jsx";
import { useBack } from "../lib/back.js";
import { useCallback, useEffect, useRef, useState } from "react";
import Character, { RENDERED, renderUrl } from "../components/Character.jsx";
import { Bubble, bouncy, spring, useMouth } from "../components/ui.jsx";
import { getTeacher } from "../lib/teachers.js";
import { canListen, createListener, speaker, stripTags } from "../lib/voice.js";
import { MuteButton, useSpeaking } from "../components/VoiceDock.jsx";
import { askTeacher, aiAvailable, aiReady } from "../lib/brain.js";
import { MicIcon } from "./Home.jsx";
import { FEEDBACK } from "../onboarding/Onboarding.jsx";
import { LANG_CODE } from "./Profile.jsx";

// Live, spoken session with the chosen teacher.
// phase: "greeting" | "idle" | "listening" | "thinking" | "speaking"
export default function TutorSession({ profile, setProfile, teacherId, lesson, opener, topic, onClose, onQuestion }) {
  const t = getTeacher(teacherId || profile.teacher);
  const { mouth, talking } = useMouth();
  const { muted } = useSpeaking();
  const [hint, setHint] = useState(() => {
    try {
      return !localStorage.getItem("champ:stopHint");
    } catch {
      return false;
    }
  });
  const [phase, setPhase] = useState("greeting");
  const [caption, setCaption] = useState("");
  const [heard, setHeard] = useState("");
  const [history, setHistory] = useState([]);
  const [handsFree, setHandsFree] = useState(canListen);
  const [typing, setTyping] = useState(false);
  // Practice mode: no real AI on this page (the public website has no server). Say so plainly.
  const [practice, setPractice] = useState(() => !aiAvailable());
  const [draft, setDraft] = useState("");
  const [mode, setMode] = useState(null);
  const [micState, setMicState] = useState("idle");
  const [showLog, setShowLog] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  useBack(showSettings || showLog, () => (showSettings ? setShowSettings(false) : setShowLog(false)));
  const [plus, setPlus] = useState(false);
  const chatEnd = useRef(null);
  const listener = useRef(null);
  const historyRef = useRef(history);
  historyRef.current = history;
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const handsFreeRef = useRef(handsFree);
  handsFreeRef.current = handsFree;

  // speaker events -> captions + phase
  useEffect(() => {
    speaker.teacher = t.id;
    const off = speaker.on((e) => {
      if (e.type === "sentence") setCaption(e.text);
      if (e.type === "start") setPhase((p) => (p === "listening" ? p : "speaking"));
      if (e.type === "end") {
        setPhase((p) => (p === "speaking" || p === "greeting" ? "idle" : p));
      }
    });
    return () => {
      off();
      speaker.cancel();
      listener.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // After the teacher finishes, listen again automatically (hands-free).
  useEffect(() => {
    if (phase === "idle" && handsFreeRef.current && !typing && historyRef.current.some((m) => m.role === "user")) {
      const id = setTimeout(() => phaseRef.current === "idle" && startListening(), 700);
      return () => clearTimeout(id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, typing]);

  const ask = useCallback(
    async (text, via) => {
      const q = text.trim();
      if (!q) return;
      onQuestion?.({ text: q, voice: via === "voice", teacher: t.id });
      speaker.cancel();
      setHeard(q);
      setCaption("");
      setPhase("thinking");
      const msgs = [...historyRef.current, { role: "user", content: q }];
      setHistory(msgs);

      let full = "";
      let pending = "";
      const flushSentences = (final = false) => {
        const parts = pending.split(/(?<=[.!?])\s+/);
        const keep = final ? "" : parts.pop();
        for (const s of parts) if (s.trim()) speaker.enqueue(s);
        pending = keep;
      };

      try {
        await askTeacher({
          messages: msgs,
          teacher: t.id,
          profile,
          lesson,
          onMode: (m) => {
            setMode(m);
            setPractice(m === "demo");
          },
          onDelta: (text) => {
            full += text;
            pending += text;
            flushSentences();
          },
        });
        flushSentences(true);
      } catch {
        full = "Hmm, my thinking machine hiccuped. Could you ask me that once more?";
        speaker.enqueue(full);
      }
      setHistory((h) => [...h, { role: "assistant", content: full }]);
      if (!speaker.speaking) setPhase("idle");
    },
    [t.id, profile, lesson]
  );

  const startListening = useCallback(() => {
    speaker.cancel();
    setTyping(false);
    setHeard("");
    if (!listener.current) {
      listener.current = createListener({
        onInterim: (txt) => setHeard(txt),
        onFinal: (txt) => ask(txt, "voice"),
        onState: (s) => {
          setMicState(s);
          if (s === "listening") setPhase("listening");
          if (s === "denied" || s === "error") {
            setPhase("idle");
            setTyping(true);
            setHandsFree(false);
          }
          if (s === "idle") setPhase((p) => (p === "listening" ? "idle" : p));
        },
      });
    }
    listener.current?.start();
  }, [ask]);

  // Greeting (or the lesson's opening question) when the session opens.
  useEffect(() => {
    const base =
      opener ||
      `Hello ${profile.name || "my friend"}! I'm listening. Ask me anything, or tell me what's confusing you. There's no rush.`;
    let alive = true;
    const started = Date.now();
    // Wait (briefly) to learn whether a real AI is here, so the greeting is honest about practice mode.
    aiReady().then((ok) => {
      if (!alive) return;
      setPractice(!ok);
      // With the AI teacher on, replies come in the learner's language, so the voice follows it. Lessons stay English.
      speaker.lang = ok ? LANG_CODE[profile.language] || "en" : "en";
      const line = ok ? base : `${base} Quick note: on this website I'm in practice mode, so my answers come from the lessons, not a live AI.`;
      setTimeout(() => {
        if (!alive) return;
        speaker.say(line);
        setHistory([{ role: "assistant", content: line }]);
      }, Math.max(0, 450 - (Date.now() - started)));
    });
    return () => {
      alive = false;
      speaker.lang = "en";
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stopTalking = () => {
    speaker.cancel();
    if (hint) {
      setHint(false);
      try {
        localStorage.setItem("champ:stopHint", "1");
      } catch {}
    }
  };

  const mood =
    phase === "listening" ? "listening" : phase === "thinking" ? "thinking" : talking ? "talking" : phase === "greeting" ? "happy" : "idle";
  const status =
    phase === "listening"
      ? heard
        ? "I'm listening… take your time"
        : "Listening…"
      : phase === "thinking"
        ? `${t.short} is thinking…`
        : talking
          ? `${t.short} is speaking`
          : typing
            ? "Type your question"
            : "Tap the mic to talk";

  // Suggestions follow what the learner is doing right now, never a lesson they haven't reached.
  const suggestions = teacherId
    ? ["What did you discover?", "Why does it matter today?", "Explain your big idea simply", "Where should I start?"]
    : lesson && /stuck on this question/.test(lesson)
      ? ["Give me a small hint", "Can you say that differently?", "Why is that the answer?"]
      : topic
        ? [`What is ${topic.toLowerCase()}?`, `Why does ${topic.toLowerCase()} matter?`, "Give me an example", "Can you say that differently?"]
        : ["What is AI?", "How does a machine learn?", "Give me an example", "What should I learn first?"];

  // The teacher's line that is being spoken right now (shown live, before it lands in history).
  const lastA = [...history].reverse().find((m) => m.role === "assistant");
  const liveLine = talking && caption && !(lastA && stripTags(lastA.content).includes(stripTags(caption))) ? caption : "";
  useEffect(() => {
    chatEnd.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [history.length, phase, liveLine, heard]);
  const rendered = RENDERED.has(t.id);
  const camScale = phase === "listening" ? 1.06 : 1 + mouth * 0.02;

  return (
    <motion.div
      className="tutor tutor--call"
      style={{ "--tc": t.color, "--ts": t.soft }}
      initial={{ y: "100%" }}
      animate={{ y: 0 }}
      exit={{ y: "100%" }}
      transition={{ type: "spring", stiffness: 260, damping: 30 }}
    >
      <div className="tutor__top">
        <motion.button className="iconbtn" onClick={onClose} whileTap={{ scale: 0.85 }} aria-label="Close">
          <svg width="22" height="22" viewBox="0 0 24 24">
            <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
          </svg>
        </motion.button>
        <div className="tutor__who">
          <b>{t.short}</b>
          <span>
            {practice ? (
              <>Practice mode</>
            ) : (
              <>
                <motion.i animate={{ opacity: [1, 0.3, 1] }} transition={{ duration: 1.4, repeat: Infinity }} /> Live lesson
              </>
            )}
          </span>
        </div>
        <motion.button className="iconbtn" onClick={() => setShowSettings(true)} whileTap={{ scale: 0.85 }} aria-label="Lesson settings">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
            <path d="M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z" stroke="currentColor" strokeWidth="2.2" />
            <path d="M19.4 13.5a7.6 7.6 0 0 0 0-3l2-1.6-2-3.4-2.4 1a7.6 7.6 0 0 0-2.6-1.5L14 2.5h-4l-.4 2.5A7.6 7.6 0 0 0 7 6.5l-2.4-1-2 3.4 2 1.6a7.6 7.6 0 0 0 0 3l-2 1.6 2 3.4 2.4-1a7.6 7.6 0 0 0 2.6 1.5l.4 2.5h4l.4-2.5a7.6 7.6 0 0 0 2.6-1.5l2.4 1 2-3.4-2-1.6Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
          </svg>
        </motion.button>
      </div>

      {/* the "video call" frame */}
      <motion.div
        className={`cam cam--${phase}`}
        initial={{ scale: 0.92, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 200, damping: 20, delay: 0.1 }}
        onClick={() => talking && stopTalking()}
      >
        {rendered ? (
          <motion.div
            className="cam__img"
            animate={{ scale: phase === "listening" ? 1.06 : 1, rotate: phase === "thinking" ? -0.8 : 0 }}
            transition={{ type: "spring", stiffness: 220, damping: 20 }}
          >
            <TalkingFace teacher={t.id} kind="talk" focusY={0.3} alt={`${t.name}, cartoon teacher, on a video call`} />
          </motion.div>
        ) : (
          <div className="cam__drawn">
            <Character teacher={t.id} size={190} mood={mood} mouth={mouth} nodding={phase === "listening" && !!heard} />
          </div>
        )}
        {practice ? (
          <span className="cam__live cam__live--practice" title="On this website the teacher uses answers from the lessons, not a live AI">PRACTICE MODE</span>
        ) : (
          <span className="cam__live"><i /> LIVE</span>
        )}
        {phase === "listening" && (
          <span className="cam__listen" aria-hidden="true">
            <Bars /> Listening
          </span>
        )}
        <AnimatePresence>
          {talking && (
            <motion.button
              className="cam__stop"
              onClick={(e) => { e.stopPropagation(); stopTalking(); }}
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.6, opacity: 0 }}
              transition={bouncy}
            >
              <span className="dock__square" /> Stop
              {hint && <span className="coachmark">Tap to stop me anytime</span>}
            </motion.button>
          )}
        </AnimatePresence>
      </motion.div>

      {/* chat */}
      <div className="chat" aria-live="polite">
        {history.map((m, k) =>
          m.role === "assistant" ? (
            <motion.div key={k} className="cmsg cmsg--t" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={spring}>
              <p>{stripTags(m.content)}</p>
              <div className="cmsg__tools">
                <button onClick={() => { speaker.cancel(); speaker.say(m.content); }} aria-label="Hear this again">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M4 9v6h4l5 4V5L8 9H4Z" fill="currentColor" /><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
                </button>
              </div>
            </motion.div>
          ) : (
            <motion.div key={k} className="cmsg cmsg--u" initial={{ opacity: 0, y: 12, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={spring}>
              <p>{m.content}</p>
            </motion.div>
          )
        )}
        {liveLine && (
          <div className="cmsg cmsg--t cmsg--live">
            <p>{stripTags(liveLine)}</p>
          </div>
        )}
        {phase === "listening" && heard && (
          <div className="cmsg cmsg--u cmsg--live">
            <p>{heard}</p>
          </div>
        )}
        {phase === "thinking" && (
          <div className="cmsg cmsg--t cmsg--dots" aria-label={`${t.short} is thinking`}>
            {[0, 1, 2].map((k) => (
              <motion.i key={k} animate={{ y: [0, -5, 0], opacity: [0.5, 1, 0.5] }} transition={{ duration: 0.7, repeat: Infinity, delay: k * 0.14 }} />
            ))}
          </div>
        )}
        <div ref={chatEnd} />
      </div>

      <div className="tutor__bottom tutor__bottom--call">
        {!heard && history.length <= 1 && phase !== "thinking" && (
          <div className="sugg">
            {suggestions.map((s, k) => (
              <motion.button key={s} className="sugg__b" onClick={() => ask(s)} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring, delay: 0.6 + k * 0.07 }} whileTap={{ scale: 0.94 }}>
                {s}
              </motion.button>
            ))}
          </div>
        )}
        <div className="status" role="status">
          <span>{status}</span>
        </div>

        <div className="askbar">
          <div className="plus-wrap">
            <motion.button className={`round round--plus ${plus ? "round--on" : ""}`} onClick={() => setPlus((x) => !x)} whileTap={{ scale: 0.88 }} aria-label="More options" aria-expanded={plus}>
              <motion.span animate={{ rotate: plus ? 45 : 0 }}>+</motion.span>
            </motion.button>
            <AnimatePresence>
              {plus && (
                <motion.div className="plus-menu" initial={{ opacity: 0, y: 10, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10, scale: 0.95 }} transition={spring}>
                  {canListen && <button onClick={() => { setPlus(false); setHandsFree((h) => !h); }}>{handsFree ? "✋ Turn off hands-free" : "♾️ Hands-free talking"}</button>}
                  <button onClick={() => { setPlus(false); setShowLog(true); }}>📝 Whole conversation</button>
                  <button onClick={() => { setPlus(false); setShowSettings(true); }}>⚙️ Lesson settings</button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          <form
            className="askbar__form"
            onSubmit={(e) => {
              e.preventDefault();
              if (!draft.trim()) return;
              ask(draft);
              setDraft("");
            }}
          >
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onFocus={() => setTyping(true)}
              placeholder={`Message ${t.short}…`}
              aria-label={`Type a message to ${t.short}`}
              enterKeyHint="send"
            />
            {draft.trim() && (
              <motion.button type="submit" className="askbar__send" initial={{ scale: 0.6 }} animate={{ scale: 1 }} whileTap={{ scale: 0.88 }} aria-label="Send">
                ↑
              </motion.button>
            )}
          </form>
          {canListen ? (
            <motion.button
              className={`mic mic--call mic--small ${phase === "listening" ? "mic--on" : ""} ${talking ? "mic--stop" : ""}`}
              onClick={() => (talking ? stopTalking() : phase === "listening" ? listener.current?.finish() : startListening())}
              whileTap={{ scale: 0.9 }}
              animate={phase === "listening" ? { scale: [1, 1.06, 1] } : { scale: 1 }}
              transition={phase === "listening" ? { duration: 1.2, repeat: Infinity } : bouncy}
              aria-label={talking ? `Stop ${t.short}` : phase === "listening" ? "Done speaking" : "Talk out loud"}
            >
              {phase === "listening" && [0, 1, 2].map((k) => (
                <motion.span key={k} className="mic__ring" animate={{ scale: [1, 1.9], opacity: [0.45, 0] }} transition={{ duration: 1.8, repeat: Infinity, delay: k * 0.6 }} />
              ))}
              {talking || phase === "listening" ? <span className="mic__stop" /> : <MicIcon size={26} />}
            </motion.button>
          ) : (
            talking && (
              <button className="mic mic--call mic--small mic--stop" onClick={stopTalking} aria-label={`Stop ${t.short}`}>
                <span className="mic__stop" />
              </button>
            )
          )}
          <MuteButton muted={muted} />
        </div>
        {micState === "denied" && <p className="perm__note">Microphone blocked. You can type instead.</p>}
      </div>

      <AnimatePresence>
        {showSettings && <LessonSettings profile={profile} setProfile={setProfile} onClose={() => setShowSettings(false)} />}
      </AnimatePresence>

      <AnimatePresence>
        {showLog && (
          <motion.div className="log" initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", stiffness: 300, damping: 32 }}>
            <div className="log__head">
              <b>Conversation</b>
              <button onClick={() => setShowLog(false)}>Done</button>
            </div>
            <div className="log__list">
              {history.map((m, k) => (
                <div key={k} className={`msg msg--${m.role}`}>
                  {stripTags(m.content)}
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

const SPEEDS = [0.75, 0.9, 1, 1.15, 1.25];
const LENGTHS = [
  { id: "short", label: "Short" },
  { id: "normal", label: "Normal" },
  { id: "long", label: "Longer" },
];

function LessonSettings({ profile, setProfile, onClose }) {
  const [speed, setSpeed] = useState(speaker.speed || 1);
  const fb = profile.feedback || "balanced";
  const len = profile.replyLength || "normal";
  const f = FEEDBACK.find((x) => x.id === fb);
  useEffect(() => {
    const k = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <motion.div className="sheet-wrap" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div
        className="sheet lsheet"
        role="dialog"
        aria-label="Lesson settings"
        initial={{ y: "100%" }}
        animate={{ y: 0 }}
        exit={{ y: "100%" }}
        transition={{ type: "spring", stiffness: 300, damping: 32 }}
        onClick={(e) => e.stopPropagation()}
      >
        <span className="sheet__grab" />
        <div className="lsheet__head">
          <button className="iconbtn" onClick={onClose} aria-label="Close settings">✕</button>
          <b>Lesson settings</b>
          <span style={{ width: 44 }} />
        </div>
        <div className="lgroup">
          <div className="lrow">
            <span>🎚️ Speech speed</span>
            <div className="seg-mini">
              {SPEEDS.map((v) => (
                <button key={v} className={speed === v ? "on" : ""} onClick={() => { setSpeed(v); speaker.setSpeed(v); }}>
                  {v}x
                </button>
              ))}
            </div>
          </div>
          <div className="lrow">
            <span>📝 Reply length</span>
            <div className="seg-mini">
              {LENGTHS.map((x) => (
                <button key={x.id} className={len === x.id ? "on" : ""} onClick={() => setProfile?.({ replyLength: x.id })}>
                  {x.label}
                </button>
              ))}
            </div>
          </div>
        </div>
        <p className="lsheet__label">Teacher feedback style</p>
        <div className="fstyles">
          {FEEDBACK.map((x) => (
            <button key={x.id} className={`fstyle ${fb === x.id ? "fstyle--on" : ""}`} style={{ "--c": x.c }} onClick={() => setProfile?.({ feedback: x.id })} aria-pressed={fb === x.id}>
              <span className="fcard__face">{x.face}</span>
              <b>{x.title}</b>
            </button>
          ))}
        </div>
        <p className="lsheet__note">{f.text}</p>
      </motion.div>
    </motion.div>
  );
}

function Bars() {
  return (
    <span className="sbars">
      {[0, 1, 2, 3, 4].map((k) => (
        <motion.i key={k} animate={{ scaleY: [0.3, 1, 0.4, 0.8, 0.3] }} transition={{ duration: 0.9, repeat: Infinity, delay: k * 0.1 }} />
      ))}
    </span>
  );
}
