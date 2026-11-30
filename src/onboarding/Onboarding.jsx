import { AnimatePresence, motion, useMotionValue, animate } from "framer-motion";
import { useEffect, useMemo, useRef, useState } from "react";
import Character from "../components/Character.jsx";
import { LogoMark } from "../components/Logo.jsx";
import { Bubble, Button, Confetti, Flask, TopBar, Wheel, Stagger, popItem, bouncy, spring, useMouth } from "../components/ui.jsx";
import { TEACHERS, TEACHER_LIST } from "../lib/teachers.js";
import { speaker } from "../lib/voice.js";

// Five screens, then straight into the first lesson. Everything else is asked later, when it is needed
// (daily goal in Profile, the microphone the first time you tap the mic).
const STEPS = ["welcome", "name", "teacher", "meet", "style"];

export default function Onboarding({ profile, setProfile, onDone }) {
  const [i, setI] = useState(() => {
    const q = new URLSearchParams(location.search).get("step");
    const k = q == null ? -1 : isNaN(q) ? STEPS.indexOf(q) : Number(q);
    return k >= 0 && k < STEPS.length ? k : 0;
  });
  const [dir, setDir] = useState(1);
  const go = (d) => {
    setDir(d);
    setI((x) => Math.max(0, Math.min(STEPS.length - 1, x + d)));
  };
  const next = () => (i === STEPS.length - 1 ? onDone({ start: true }) : go(1));
  const back = i > 0 ? () => go(-1) : undefined;
  const step = STEPS[i];
  const t = TEACHERS[profile.teacher];
  const showBar = i >= 1;

  useEffect(() => () => speaker.cancel(), []);

  return (
    <div className="screen" style={{ "--tc": t.color, "--ts": t.soft }}>
      <motion.div
        className="screen__bg"
        initial={false}
        animate={{ background: "rgba(0,0,0,0)" }}
        transition={{ duration: 0.5 }}
      />
      {showBar && <TopBar step={i} total={STEPS.length - 1} onBack={back} />}
      <AnimatePresence mode="popLayout" custom={dir} initial={false}>
        <motion.div
          key={step}
          className="step"
          custom={dir}
          variants={{
            enter: (d) => ({ x: d > 0 ? 120 : -120, opacity: 0 }),
            center: { x: 0, opacity: 1 },
            exit: (d) => ({ x: d > 0 ? -120 : 120, opacity: 0 }),
          }}
          initial="enter"
          animate="center"
          exit="exit"
          transition={{ x: { type: "spring", stiffness: 300, damping: 32 }, opacity: { duration: 0.22 } }}
        >
          {step === "welcome" && <Welcome onNext={next} onSkip={() => onDone()} />}
          {step === "name" && <NameStep profile={profile} setProfile={setProfile} onNext={next} />}
          {step === "teacher" && <TeacherStep profile={profile} setProfile={setProfile} onNext={next} />}
          {step === "meet" && <MeetStep profile={profile} onNext={next} />}
          {step === "style" && <StyleStep profile={profile} setProfile={setProfile} onNext={next} />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

/* ---------------------------------------------------------------- helpers */

function Header({ title, sub }) {
  return (
    <div className="head">
      <motion.h1 initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ ...bouncy, delay: 0.05 }}>
        {title}
      </motion.h1>
      {sub && (
        <motion.p initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring, delay: 0.14 }}>
          {sub}
        </motion.p>
      )}
    </div>
  );
}

function Footer({ children }) {
  return (
    <motion.div className="footer" initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ ...spring, delay: 0.2 }}>
      {children}
    </motion.div>
  );
}

function PeekTeacher({ teacher, mood = "idle", say, size = 120 }) {
  return (
    <div className="peek">
      <motion.div initial={{ y: 80, rotate: -8 }} animate={{ y: 0, rotate: 0 }} transition={{ ...bouncy, delay: 0.1 }}>
        <Character teacher={teacher} mood={mood} size={size} />
      </motion.div>
      <AnimatePresence mode="wait">{say && <Bubble key={say} text={say} from="left" className="peek__bubble" />}</AnimatePresence>
    </div>
  );
}

// A teacher render that fills the lower part of the screen, behind the text and buttons.
function HeroArt({ teacher, mood = "happy", mouth = 0, k }) {
  return (
    <div className="hero-art" aria-hidden="true">
      <motion.div
        key={k || teacher}
        className="hero-art__in"
        initial={{ y: 90, scale: 0.97 }}
        animate={{ y: 0, scale: 1 }}
        transition={{ type: "spring", stiffness: 140, damping: 18 }}
      >
        <Character teacher={teacher} mood={mood} mouth={mouth} size={390} />
      </motion.div>
    </div>
  );
}

/* ---------------------------------------------------------------- steps */

function Welcome({ onNext, onSkip }) {
  const [k, setK] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setK((x) => (x + 1) % TEACHER_LIST.length), 2600);
    return () => clearInterval(id);
  }, []);
  const tt = TEACHER_LIST[k];
  return (
    <div className="welcome welcome--hero">
      <motion.div className="welcome__logo" initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ ...bouncy, delay: 0.05 }}>
        <LogoMark size={44} animate />
        <b>Champ</b>
      </motion.div>
      <Header
        title={<>A school with history's greatest teachers</>}
        sub="Learn AI through stories with Einstein, Curie, Turing and more. Endlessly patient, always listening."
      />
      <motion.div key={tt.id + "n"} className="hero-name" initial={{ y: 8, scale: 0.9 }} animate={{ y: 0, scale: 1 }} transition={bouncy}>
        {tt.name}
      </motion.div>
      <HeroArt teacher={tt.id} k={tt.id} />
      <Footer>
        <Button onClick={onNext}>Get started</Button>
        <Button variant="ghost" onClick={onSkip}>
          I already have an account
        </Button>
        <p className="disclaimer">Teachers are cartoon AI characters inspired by real people. They are not the real people.</p>
      </Footer>
    </div>
  );
}

function NameStep({ profile, setProfile, onNext }) {
  const ref = useRef(null);
  useEffect(() => {
    const id = setTimeout(() => ref.current?.focus(), 450);
    return () => clearTimeout(id);
  }, []);
  const ok = profile.name.trim().length > 0;
  return (
    <>
      <PeekTeacher teacher={profile.teacher} mood={ok ? "happy" : "listening"} say={ok ? `Lovely to meet you, ${profile.name.trim()}!` : "Hi there! What should we call you?"} />
      <Header title="What's your name?" />
      <motion.div className="field" initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ ...bouncy, delay: 0.2 }}>
        <input
          ref={ref}
          value={profile.name}
          maxLength={24}
          placeholder="Your first name"
          onChange={(e) => setProfile({ name: e.target.value })}
          onKeyDown={(e) => e.key === "Enter" && ok && onNext()}
        />
      </motion.div>
      <Footer>
        <Button disabled={!ok} onClick={onNext}>
          Continue
        </Button>
      </Footer>
    </>
  );
}

function TeacherStep({ profile, setProfile, onNext }) {
  const idx = TEACHER_LIST.findIndex((x) => x.id === profile.teacher);
  const x = useMotionValue(0);
  const W = 262;
  useEffect(() => {
    animate(x, -idx * W, { type: "spring", stiffness: 300, damping: 30 });
  }, [idx, x]);
  const select = (k) => {
    const n = (k + TEACHER_LIST.length) % TEACHER_LIST.length;
    speaker.cancel();
    setProfile({ teacher: TEACHER_LIST[n].id });
  };
  const t = TEACHERS[profile.teacher];
  return (
    <>
      <Header title="Choose your teacher" sub="Swipe to meet them. You can switch any time." />
      <div className="carousel">
        <motion.div
          className="carousel__track"
          style={{ x }}
          drag="x"
          dragConstraints={{ left: -(TEACHER_LIST.length - 1) * W, right: 0 }}
          dragElastic={0.15}
          onDragEnd={(_, info) => {
            const k = Math.round((-x.get() - info.velocity.x * 0.12) / W);
            select(Math.max(0, Math.min(TEACHER_LIST.length - 1, k)));
            if (k === idx) animate(x, -idx * W, { type: "spring", stiffness: 300, damping: 30 });
          }}
        >
          {TEACHER_LIST.map((tt, k) => (
            <motion.div
              key={tt.id}
              className="tcard"
              animate={{ scale: k === idx ? 1 : 0.86, opacity: k === idx ? 1 : 0.55, rotate: k === idx ? 0 : k < idx ? -4 : 4 }}
              transition={spring}
              onClick={() => select(k)}
              style={{ "--c": tt.color, "--cs": tt.soft }}
            >
              <div className="tcard__art">
                <Character teacher={tt.id} size={150} mood={k === idx ? "happy" : "idle"} />
              </div>
              <h3>{tt.name}</h3>
              <span className="tcard__field">{tt.field}</span>
              <p>“{tt.tagline}”</p>
            </motion.div>
          ))}
        </motion.div>
      </div>
      <div className="dots">
        {TEACHER_LIST.map((tt, k) => (
          <motion.span key={tt.id} animate={{ width: k === idx ? 22 : 8, background: k === idx ? t.color : "#D9CFC3" }} onClick={() => select(k)} />
        ))}
      </div>
      <Footer>
        <Button variant="soft" onClick={() => { speaker.teacher = t.id; speaker.say(t.hello); }}>
          <SpeakerIcon /> Hear {t.short}'s voice
        </Button>
        <Button onClick={() => { speaker.cancel(); onNext(); }}>Learn with {t.short}</Button>
      </Footer>
    </>
  );
}

function MeetStep({ profile, onNext }) {
  const t = TEACHERS[profile.teacher];
  const { mouth, talking } = useMouth();
  const line = `Nice to meet you, ${profile.name || "friend"}! ${t.hello}`;
  useEffect(() => {
    speaker.teacher = t.id;
    const id = setTimeout(() => speaker.say(line), 500);
    return () => {
      clearTimeout(id);
      speaker.cancel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="meet meet--hero">
      <Header title={`Nice to meet you, ${profile.name?.trim() || "friend"}!`} sub={`${t.short} will call you by your name in every lesson.`} />
      <Bubble text={line} from="bottom" className="meet__bubble" speed={22} />
      <HeroArt teacher={t.id} mood={talking ? "talking" : "happy"} mouth={mouth} />
      <Footer>
        <Button onClick={() => { speaker.cancel(); onNext(); }}>Nice to meet you too!</Button>
      </Footer>
    </div>
  );
}

function SpeakerIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" style={{ marginRight: 6 }}>
      <path d="M4 9v6h4l5 4V5L8 9H4Z" fill="currentColor" />
      <path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}


/* ---------------------------------------------------------------- feedback style */

export const FEEDBACK = [
  { id: "soft", face: "😌", c: "#3DDC97", title: "Gentle", text: "Lots of encouragement. I only point out the mistake we are working on." },
  { id: "balanced", face: "🙂", c: "#59B7FF", title: "Balanced", text: "I correct the mistake we are working on, plus one more thing to grow." },
  { id: "strict", face: "🧐", c: "#FFB84C", title: "Challenge me", text: "I point out every slip and push you to explain each step." },
];

function StyleStep({ profile, setProfile, onNext }) {
  const t = TEACHERS[profile.teacher];
  const cur = profile.feedback || "balanced";
  const f = FEEDBACK.find((x) => x.id === cur);
  return (
    <div className="style-step">
      <Header title="Learn in your favourite feedback style" sub={`How should ${t.short} help when you get something wrong?`} />
      <div className="fcards">
        {FEEDBACK.map((x, k) => (
          <motion.button
            key={x.id}
            className={`fcard ${cur === x.id ? "fcard--on" : ""}`}
            style={{ "--c": x.c }}
            initial={{ y: 40, opacity: 0, rotate: (k - 1) * 6 }}
            animate={{ y: cur === x.id ? -8 : 0, opacity: 1, rotate: (k - 1) * 5 }}
            transition={{ ...bouncy, delay: 0.1 + k * 0.07 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => setProfile({ feedback: x.id })}
            aria-pressed={cur === x.id}
          >
            <span className="fcard__face" aria-hidden="true">{x.face}</span>
            <b>{x.title}</b>
          </motion.button>
        ))}
      </div>
      <AnimatePresence mode="wait">
        <motion.p key={f.id} className="fcard__note" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
          {f.text}
        </motion.p>
      </AnimatePresence>
      <HeroArt teacher={t.id} mood="listening" />
      <Footer>
        <Button onClick={() => { if (!profile.feedback) setProfile({ feedback: cur }); onNext(); }}>Start my first lesson</Button>
        <p className="disclaimer">You can change this any time in a lesson.</p>
      </Footer>
    </div>
  );
}

/* ---------------------------------------------------------------- commit (tap and hold) */
