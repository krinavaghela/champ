import { useCallback, useEffect, useState } from "react";
import { categoriesOf } from "./people.js";

import { SHOT_MODE } from "./shot.js";

const KEY = SHOT_MODE ? "champ:shot" : "champ:v1";
const OLD_KEY = "chimpion:v1"; // name before the rename; read once so nobody loses progress

export const DEFAULT_STATE = {
  onboarded: false,
  profile: {
    name: "",
    teacher: "einstein",
    subjects: [],
    level: "",
    goal: "",
    minutes: 15,
    reminder: { h: 7, m: 30, ampm: "PM" },
    placement: 0,
    avatar: "🦊",
    age: "",
    language: "English",
  },
  // Accessibility & display
  settings: { textSize: "normal", reduceMotion: false, captions: true },
  // Parent area (opened through a grown-ups-only check)
  parent: { limitMin: 0 },
  progress: {
    day: "",
    minutesToday: 0,
    xp: 0,
    streak: 0,
    week: [false, false, false, false, false, false, false],
    lessonsDone: [],
    log: {}, // date -> minutes learned (for the parent dashboard)
    lessonsByDay: {}, // date -> lessons finished that day
    quiz: { right: 0, total: 0, missed: [] }, // knowledge checks
    concepts: [],
  },
  // Learning journal: predictions, reflections, saved questions, notes and drawings
  journal: [],
  // counters the Animal Mindset badges are earned from
  stats: {
    questions: 0,
    voiceQuestions: 0,
    whyQuestions: 0,
    explains: 0,
    minutesTotal: 0,
    goalsHit: 0,
    met: [],
    fields: [],
    hallsSeen: [],
  },
  badges: {}, // badge id -> ISO date earned
};

function load() {
  try {
    const raw = localStorage.getItem(KEY) || (SHOT_MODE ? null : localStorage.getItem(OLD_KEY));
    if (!raw) return DEFAULT_STATE;
    const s = JSON.parse(raw);
    return {
      ...DEFAULT_STATE,
      ...s,
      profile: { ...DEFAULT_STATE.profile, ...s.profile },
      progress: { ...DEFAULT_STATE.progress, ...s.progress },
      settings: { ...DEFAULT_STATE.settings, ...s.settings },
      parent: { ...DEFAULT_STATE.parent, ...s.parent },
      journal: Array.isArray(s.journal) ? s.journal : [],
      stats: { ...DEFAULT_STATE.stats, ...s.stats },
      badges: { ...s.badges },
    };
  } catch {
    return DEFAULT_STATE;
  }
}

// Local calendar day (not UTC), so "today" changes at the learner's own midnight.
export const dayKey = (d = new Date()) => {
  const z = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
};
const today = () => dayKey();
const yesterday = () => dayKey(new Date(Date.now() - 86400000));
// Monday of this week, so the week strip on Home starts fresh every Monday.
const weekOf = () => {
  const d = new Date();
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return dayKey(d);
};

// A "learning day" (finishing a lesson, or reaching the daily goal) keeps the streak going, once per day,
// and ticks today on the week strip.
function learnedToday(p) {
  if (p.lastStreakDay === today()) return p;
  const week = [...p.week];
  week[(new Date().getDay() + 6) % 7] = true;
  return { ...p, streak: p.lastStreakDay === yesterday() ? p.streak + 1 : 1, lastStreakDay: today(), week };
}

// New day: reset today's minutes. Missed a whole day: the streak starts again. New week: clear the week strip.
function rollover(s) {
  const p = s.progress;
  const t = today();
  let next = p;
  if (p.day !== t) next = { ...next, day: t, minutesToday: 0 };
  const last = p.lastStreakDay || p.lastGoalDay;
  if (p.streak > 0 && last && last !== t && last !== yesterday()) next = { ...next, streak: 0 };
  if (p.weekOf !== weekOf()) next = { ...next, weekOf: weekOf(), week: [false, false, false, false, false, false, false] };
  return next === p ? s : { ...s, progress: next };
}
const addUnique = (arr, items) => [...new Set([...arr, ...items])];

export function useAppState() {
  const [state, setState] = useState(() => rollover(load()));
  const [saveError, setSaveError] = useState(false);

  // A tab left open past midnight still rolls over to the new day.
  useEffect(() => {
    const check = () => setState((s) => rollover(s));
    const id = setInterval(check, 60000);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
      setSaveError(false);
    } catch {
      // Storage is full (usually too many drawings). Tell the learner instead of silently losing progress.
      setSaveError(true);
    }
  }, [state]);

  const update = useCallback((fn) => setState((s) => (typeof fn === "function" ? fn(s) : { ...s, ...fn })), []);
  const setProfile = useCallback(
    (patch) => setState((s) => ({ ...s, profile: { ...s.profile, ...patch } })),
    []
  );
  const addMinutes = useCallback(
    (mins, xp = 0) =>
      setState((s) => {
        const p = s.progress;
        const before = p.minutesToday;
        const after = before + mins;
        // The daily goal counts once per day, even if the goal is changed afterwards.
        const hitGoal = p.lastGoalDay !== today() && before < s.profile.minutes && after >= s.profile.minutes;
        const base = hitGoal ? learnedToday(p) : p;
        return {
          ...s,
          progress: {
            ...base,
            minutesToday: after,
            xp: p.xp + xp,
            lastGoalDay: hitGoal ? today() : p.lastGoalDay,
            log: { ...p.log, [today()]: (p.log?.[today()] || 0) + mins },
          },
          stats: { ...s.stats, minutesTotal: s.stats.minutesTotal + mins, goalsHit: s.stats.goalsHit + (hitGoal ? 1 : 0) },
        };
      }),
    []
  );
  // Called each time the learner asks their teacher something.
  const recordQuestion = useCallback(
    ({ text, voice, teacher, explain }) =>
      setState((s) => {
        const st = s.stats;
        return {
          ...s,
          stats: {
            ...st,
            questions: st.questions + 1,
            voiceQuestions: st.voiceQuestions + (voice ? 1 : 0),
            whyQuestions: st.whyQuestions + (/\bwhy\b/i.test(text) ? 1 : 0),
            explains: st.explains + (explain ? 1 : 0),
            met: addUnique(st.met, [teacher]),
            fields: addUnique(st.fields, categoriesOf(teacher).map((c) => c.id)),
          },
        };
      }),
    []
  );
  const markHallSeen = useCallback(
    (id) =>
      setState((s) => (s.stats.hallsSeen.includes(id) ? s : { ...s, stats: { ...s.stats, hallsSeen: [...s.stats.hallsSeen, id] } })),
    []
  );
  const reset = useCallback(() => setState(DEFAULT_STATE), []);

  // Returns the new entry's id, so the caller can offer Undo.
  const addJournal = useCallback((entry) => {
    const id = Date.now() + Math.random().toString(36).slice(2, 6);
    setState((s) => ({ ...s, journal: [{ id, date: new Date().toISOString(), ...entry }, ...s.journal].slice(0, 300) }));
    return id;
  }, []);
  const removeJournal = useCallback((id) => setState((s) => ({ ...s, journal: s.journal.filter((e) => e.id !== id) })), []);
  const setSettings = useCallback((patch) => setState((s) => ({ ...s, settings: { ...s.settings, ...patch } })), []);
  const setParent = useCallback((patch) => setState((s) => ({ ...s, parent: { ...s.parent, ...patch } })), []);
  // Called when a story lesson ends. Replaying a finished lesson is welcome, but it does not
  // add XP, quiz results or "lessons today" again (so badges and the parent dashboard stay honest).
  const completeLesson = useCallback(
    ({ id, concepts = [], right = 0, total = 0, missed = [], xp = 50 }) =>
      setState((s) => {
        const p = s.progress;
        const d = today();
        if (p.lessonsDone.includes(id)) return s;
        return {
          ...s,
          progress: {
            ...learnedToday(p),
            lessonsDone: p.lessonsDone.includes(id) ? p.lessonsDone : [...p.lessonsDone, id],
            lessonsByDay: { ...p.lessonsByDay, [d]: (p.lessonsByDay?.[d] || 0) + 1 },
            quiz: { right: p.quiz.right + right, total: p.quiz.total + total, missed: [...missed, ...p.quiz.missed].slice(0, 30) },
            concepts: [...new Set([...p.concepts, ...concepts])],
            xp: p.xp + xp,
          },
        };
      }),
    []
  );

  return { state, saveError, update, setProfile, addMinutes, recordQuestion, markHallSeen, reset, addJournal, removeJournal, setSettings, setParent, completeLesson };
}
