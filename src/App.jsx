import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { openInfo } from "./lib/info.js";
import { LogoMark } from "./components/Logo.jsx";
import { TEACHER_LIST } from "./lib/teachers.js";
import { renderUrl } from "./components/Character.jsx";
import { useBack } from "./lib/back.js";
import { useCallback, useEffect, useRef, useState } from "react";
import VoiceDock from "./components/VoiceDock.jsx";
import { Button, Toast } from "./components/ui.jsx";
import Character from "./components/Character.jsx";
import Onboarding from "./onboarding/Onboarding.jsx";
import Home from "./screens/Home.jsx";
import TutorSession from "./screens/TutorSession.jsx";
import Info from "./screens/Info.jsx";
import FogLesson from "./screens/FogLesson.jsx";
import StoryLesson from "./screens/StoryLesson.jsx";
import { BadgeModal } from "./screens/Badges.jsx";
import { useAppState, dayKey } from "./lib/store.js";
import { qualified } from "./lib/badges.js";
import { getTeacher } from "./lib/teachers.js";
import { categoriesOf } from "./lib/people.js";
import { LESSONS } from "./lib/course.js";
import { speaker } from "./lib/voice.js";
import { shot } from "./lib/shot.js";

export default function App() {
  const app = useAppState();
  const { state, saveError, update, setProfile, setParent, addMinutes, recordQuestion, markHallSeen, reset, removeJournal, completeLesson } = app;
  const [overlay, setOverlay] = useState(() =>
    shot("lesson") ? { type: "lesson", id: shot("lesson") } : shot("ask") ? { type: "ask" } : null
  ); // {type:"ask"|"lesson", ...}
  const [newBadges, setNewBadges] = useState([]);
  const [toast, setToast] = useState(null);
  const notify = useCallback((t) => setToast({ id: Date.now(), ...t }), []);
  const clearToast = useCallback(() => setToast(null), []);
  const explainCounted = useRef(false);
  // Questions, predictions and explanations are kept in the Journal. Say so (once per visit), with Undo.
  const journalNotice = useRef(false);
  const addJournal = useCallback(
    (entry) => {
      const id = app.addJournal(entry);
      if (!journalNotice.current) {
        journalNotice.current = true;
        notify({ text: "Saved to your Journal, so you can look back later.", undo: () => removeJournal(id), ms: 5000 });
      }
      return id;
    },
    [app.addJournal, removeJournal, notify]
  );
  const { settings, parent, progress } = state;

  const finishOnboarding = () => update((s) => ({ ...s, onboarded: true, profile: { ...s.profile, name: s.profile.name || "Friend" } }));

  // Award any Animal Mindset Badge the learner now qualifies for.
  // The celebration waits until the lesson or live session is closed, so it never interrupts the teacher.
  useEffect(() => {
    if (!state.onboarded) return;
    const fresh = qualified(state).filter((id) => !state.badges[id]);
    if (!fresh.length) return;
    const now = new Date().toISOString();
    update((s) => ({ ...s, badges: { ...s.badges, ...Object.fromEntries(fresh.map((id) => [id, now])) } }));
    setNewBadges((q) => [...q, ...fresh]);
  }, [state, update]);

  // onAsk(teacherId?, {lesson, opener, kind}?)
  const openTutor = (teacher, opts) => {
    explainCounted.current = false;
    if (opts) return setOverlay({ type: "ask", teacher, ...opts });
    if (!teacher || teacher === state.profile.teacher) {
      const doneIds = state.progress.lessonsDone;
      const lastDone = [...LESSONS].reverse().find((l) => doneIds.includes(l.id));
      const current = LESSONS.find((l) => !doneIds.includes(l.id));
      const l = lastDone || current;
      return setOverlay({ type: "ask", topic: l?.concepts?.[0] || l?.topic });
    }
    const p = getTeacher(teacher);
    const hall = categoriesOf(teacher)[0];
    setOverlay({
      type: "ask",
      teacher,
      lesson: `Open conversation. The learner chose you from the ${hall?.name || "teachers"} hall to learn about your field. You are known for: ${p.known} Start from what the learner is curious about, and connect it to your work.`,
      opener: `${p.hello}`,
    });
  };

  const openLesson = (id) => setOverlay({ type: "lesson", id });
  // About / Help / Privacy, opened from anywhere with openInfo(section).
  const [info, setInfo] = useState(null);
  useEffect(() => {
    const open = (e) => setInfo(e.detail || "about");
    window.addEventListener("champ:info", open);
    return () => window.removeEventListener("champ:info", open);
  }, []);
  useBack(!!info, () => setInfo(null));
  // Back closes the open lesson or live session instead of leaving the app.
  useBack(!!overlay, () => {
    speaker.cancel();
    setOverlay(null);
  });
  const lesson = overlay?.type === "lesson" ? LESSONS.find((l) => l.id === overlay.id) : null;
  const lessonIdx = lesson ? LESSONS.indexOf(lesson) : -1;
  const doneCount = progress.lessonsDone.filter((id) => LESSONS.some((l) => l.id === id)).length;
  const today = dayKey();
  // Extra time a grown-up unlocked today (saved, so a reload doesn't take it away).
  const extraMin = parent.extra?.day === today ? parent.extra.min : 0;
  const timeUp = state.onboarded && parent.limitMin > 0 && progress.minutesToday >= parent.limitMin + extraMin;

  // Learning time is counted live, one minute at a time, while a lesson or live session is open
  // and the app is on screen. Closing the tab never loses minutes, and the screen-time limit applies mid-lesson.
  const learning = !!overlay;
  const learnedSec = useRef(0); // carries part-minutes across lessons, so short sessions still add up
  useEffect(() => {
    if (!learning) return;
    const id = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      learnedSec.current += 10;
      if (learnedSec.current >= 60) {
        learnedSec.current -= 60;
        addMinutes(1, 5);
      }
    }, 10000);
    return () => clearInterval(id);
  }, [learning, addMinutes]);
  useEffect(() => {
    if (timeUp && overlay) {
      speaker.cancel();
      setOverlay(null);
    }
  }, [timeUp, overlay]);

  const fontScale = { normal: 1, large: 1.12, xl: 1.25 }[settings.textSize] || 1;

  return (
    // Honour the system "Reduce motion" setting, or force it from Profile → Accessibility.
    <MotionConfig reducedMotion={settings.reduceMotion ? "always" : "user"}>
      <div className="device-wrap">
        <DeskPanel />
        <div className={`device ${settings.reduceMotion ? "calm" : ""}`} style={{ "--fs": fontScale, fontSize: `${fontScale * 16}px` }}>
          <AnimatePresence mode="wait">
            {!state.onboarded ? (
              <motion.div key="onb" className="fill" exit={{ opacity: 0, scale: 0.96 }} transition={{ duration: 0.3 }}>
                <Onboarding profile={state.profile} setProfile={setProfile} onDone={(o) => { finishOnboarding(); if (o?.start) openLesson(LESSONS[0].id); }} />
              </motion.div>
            ) : (
              <motion.div key="home" className="fill" initial={{ opacity: 0, scale: 1.04 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.4 }}>
                <Home
                  {...app}
                  onLesson={openLesson}
                  onAsk={openTutor}
                  onSeen={markHallSeen}
                  notify={notify}
                  onReset={() => {
                    setOverlay(null);
                    reset();
                  }}
                />
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {lesson?.special === "fog" && (
              <FogLesson
                key="fog"
                profile={state.profile}
                lessonId={lesson.id}
                onClose={() => setOverlay(null)}
                onComplete={(l) => completeLesson({ id: l.id, concepts: l.concepts || ["gradient descent", "loss"] })}
                onExplain={() => {
                  explainCounted.current = false;
                  setOverlay({
                    type: "ask",
                    kind: "explain",
                    lesson: "Gradient descent (the learner just finished the foggy-mountain story and is now explaining it back in their own words; give feedback against this answer key: the slope or gradient points uphill, so we step the opposite way; the stride is the learning rate, too big overshoots and too small is slow; a flat spot may be only a local minimum; for a machine the mountain is its error or loss).",
                    opener: "Wonderful work in the fog! Now, in your own words, how does a machine use the slope to learn? Take all the time you need.",
                  });
                }}
              />
            )}
            {lesson && lesson.special !== "fog" && (
              <StoryLesson
                key={lesson.id}
                lesson={lesson}
                next={LESSONS[lessonIdx + 1]}
                profile={state.profile}
                partsDone={doneCount}
                total={LESSONS.length}
                onClose={() => setOverlay(null)}
                onNext={openLesson}
                onFinish={completeLesson}
                addJournal={addJournal}
                recordQuestion={recordQuestion}
                setProfile={setProfile}
              />
            )}
            {overlay?.type === "ask" && (
              <TutorSession
                key="ask"
                profile={state.profile}
                setProfile={setProfile}
                teacherId={overlay.teacher}
                lesson={overlay.lesson}
                opener={overlay.opener}
                topic={overlay.topic}
                onClose={() => setOverlay(null)}
                onQuestion={({ text, voice, teacher }) => {
                  const explain = overlay.kind === "explain" && !explainCounted.current;
                  if (explain) explainCounted.current = true;
                  recordQuestion({ text, voice, teacher, explain });
                  addJournal({ type: "question", teacher, text });
                  // Daily challenge: +20 XP once per day. Checked inside the update, so repeat answers never pay twice.
                  if (overlay.kind === "challenge") {
                    let paid = false;
                    update((s) => {
                      if (s.progress.challengeDay === dayKey()) return s;
                      paid = true;
                      return { ...s, progress: { ...s.progress, challengeDay: dayKey(), xp: s.progress.xp + 20 } };
                    });
                    setTimeout(() => paid && notify({ text: "Daily challenge done! +20 XP 🎯" }), 0);
                  }
                }}
              />
            )}
          </AnimatePresence>

          <AnimatePresence>
            {newBadges.length > 0 && !overlay && (
              <BadgeModal key={newBadges[0]} id={newBadges[0]} earned celebrate state={state} onClose={() => setNewBadges((q) => q.slice(1))} />
            )}
          </AnimatePresence>

          <AnimatePresence>{timeUp && <BreakScreen teacher={state.profile.teacher} name={state.profile.name} onMore={() => setParent({ extra: { day: today, min: extraMin + 15 } })} />}</AnimatePresence>
          {saveError && (
            <div className="save-error" role="alert">
              Champ's storage on this device is full, so new progress can't be saved. Delete a few drawings in Journal to free space.
            </div>
          )}

          {/* Lessons and live sessions have their own Stop controls, so the floating dock steps aside there. */}
          <VoiceDock hidden={!!overlay || !state.onboarded} />
          <AnimatePresence>{info && <Info key="info" section={info} onClose={() => setInfo(null)} />}</AnimatePresence>
          <Toast toast={toast} onDone={clearToast} />
        </div>
      </div>
    </MotionConfig>
  );
}

// Wide screens: what Champ is, beside the app (hidden on phones).
function DeskPanel() {
  return (
    <aside className="desk" aria-label="About Champ">
      <div className="desk__brand">
        <LogoMark size={40} />
        <b>Champ</b>
      </div>
      <h1>Learn AI from history's greatest teachers</h1>
      <p className="desk__lead">18 short story lessons for curious learners aged 10 to 16, taught by cartoon scientists who listen and never rush you.</p>
      <ul className="desk__points">
        <li><b>The teacher never gives the answer first.</b> You predict, try it, check, then explain it back in your own words.</li>
        <li><b>Talk or type.</b> Ask your teacher anything, any time, and stop them whenever you like.</li>
        <li><b>Private by design.</b> No accounts and no ads. Progress stays in this browser.</li>
      </ul>
      <div className="desk__faces" aria-hidden="true">
        {TEACHER_LIST.map((tt) => (
          <img key={tt.id} src={renderUrl(tt.id, "face")} alt="" />
        ))}
      </div>
      <p className="desk__note">Teachers are cartoon AI characters inspired by real people, not the real people.</p>
      <p className="desk__links">
        <button onClick={() => openInfo("about")}>About</button>
        <button onClick={() => openInfo("help")}>Help</button>
        <button onClick={() => openInfo("privacy")}>Privacy</button>
        <a href="https://github.com/krinavaghela/champ" target="_blank" rel="noreferrer">Code</a>
      </p>
    </aside>
  );
}

// Screen-time limit reached (set in the parent dashboard): a friendly pause, unlockable by a grown-up.
function BreakScreen({ teacher, name, onMore }) {
  const [gate, setGate] = useState(false);
  const [val, setVal] = useState("");
  const newQ = () => ({ a: 6 + Math.floor(Math.random() * 7), b: 6 + Math.floor(Math.random() * 7) });
  const [q, setQ] = useState(newQ);
  const t = getTeacher(teacher);
  useEffect(() => {
    speaker.teacher = t.id;
    speaker.say(`Great learning today, ${name || "friend"}! Time for a break. Your brain grows while you rest.`);
  }, [t.id, name]);
  return (
    <motion.div className="break" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} role="dialog" aria-modal="true" aria-label="Time for a break">
      <Character teacher={t.id} size={170} mood="happy" wave />
      <h2>Time for a break!</h2>
      <p>You've reached today's learning time. Go play, draw or tell someone what you learned. See you tomorrow!</p>
      {!gate ? (
        <button className="link" onClick={() => setGate(true)}>
          Grown-up: add 15 minutes
        </button>
      ) : (
        <form
          className="gate gate--inline"
          onSubmit={(e) => {
            e.preventDefault();
            if (Number(val) === q.a * q.b) onMore();
            else setQ(newQ());
            setVal("");
          }}
        >
          <p>Grown-ups: what is {q.a} × {q.b}?</p>
          <input inputMode="numeric" value={val} onChange={(e) => setVal(e.target.value.replace(/\D/g, ""))} aria-label="Answer" autoFocus />
          <Button type="submit" disabled={!val}>
            Unlock 15 minutes
          </Button>
        </form>
      )}
    </motion.div>
  );
}
