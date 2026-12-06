import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { aiReady } from "../lib/brain.js";

// About, Help and Privacy: plain answers for learners and their grown-ups.
const REPO = "https://github.com/krinavaghela/champ";

export const INFO_TABS = [
  { id: "about", label: "About" },
  { id: "help", label: "Help" },
  { id: "privacy", label: "Privacy" },
];

export default function Info({ section = "about", onClose }) {
  const [tab, setTab] = useState(section);
  const [live, setLive] = useState(false);
  useEffect(() => {
    let on = true;
    aiReady().then((ok) => on && setLive(ok));
    return () => {
      on = false;
    };
  }, []);
  useEffect(() => {
    const k = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  return (
    <motion.div
      className="info"
      role="dialog"
      aria-modal="true"
      aria-label="About, help and privacy"
      initial={{ y: "100%" }}
      animate={{ y: 0 }}
      exit={{ y: "100%" }}
      transition={{ type: "spring", stiffness: 280, damping: 32 }}
    >
      <div className="info__top">
        <button className="iconbtn" onClick={onClose} aria-label="Close">
          <svg width="22" height="22" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" /></svg>
        </button>
        <div className="seg info__seg" role="tablist">
          {INFO_TABS.map((x) => (
            <button key={x.id} role="tab" aria-selected={tab === x.id} className={`seg__b ${tab === x.id ? "seg__b--on" : ""}`} onClick={() => setTab(x.id)}>
              {tab === x.id && <motion.i layoutId="infopill" className="seg__pill" />}
              {x.label}
            </button>
          ))}
        </div>
      </div>

      <div className="info__body">
        {tab === "about" && (
          <>
            <h2>About Champ</h2>
            <p>Champ is a free learning app for curious learners aged 10 to 16. Cartoon teachers inspired by famous scientists teach AI through 18 short story lessons, one small idea at a time.</p>
            <h3>How Champ teaches</h3>
            <p>The teacher never gives the answer first. You predict, try it yourself, then check. If you get something wrong, you get a hint and a question, not the answer. At the end of a lesson, you explain the idea back in your own words.</p>
            <h3>The teachers</h3>
            <p>Every teacher is a cartoon AI character inspired by a real person. They are not the real people, and their words are written for Champ, not quoted from them. Your own teacher answers your questions. In each lesson, a guest scientist tells the story of their idea.</p>
            <h3>How the teacher answers</h3>
            <p>
              {live
                ? "Here, your teacher answers with Claude, an AI made by Anthropic, using your own Claude account."
                : "On this website the teacher is in practice mode: answers come from Champ's lessons, not from a live AI. In the Claude version of Champ, the teacher answers with Claude."}
            </p>
            <h3>Who made it</h3>
            <p>
              Champ was designed and built by Krina Vaghela, a Master of Digital Media student at Toronto Metropolitan University, as a project for Introduction to Game Design. The code is open:{" "}
              <a href={REPO} target="_blank" rel="noreferrer">github.com/krinavaghela/champ</a>.
            </p>
          </>
        )}

        {tab === "help" && (
          <>
            <h2>Help</h2>
            <Q q="How do I ask my teacher something?">Tap Ask (the teacher's face at the bottom), then type in the box or tap the microphone and talk. Your teacher listens, and there's no rush.</Q>
            <Q q="How do I stop the teacher talking?">Tap Stop, press Esc, or tap the speaker button to mute. With sound off, you still see everything as text.</Q>
            <Q q="Why does the voice sound like a computer?">On the website, teachers speak with your device's own voices. For the most natural voices, use Microsoft Edge (its "Natural" voices are excellent) or Chrome. On a Mac or iPhone, you can download better voices in Settings, under Accessibility, Spoken Content.</Q>
            <Q q="Why do other scientists teach my lessons?">Your teacher invites a guest to each lesson: the scientist behind that idea. Your own teacher is still there whenever you tap Ask.</Q>
            <Q q="Why is a lesson locked?">Lessons open in order, because each one builds on the last. Finish the next lesson to unlock the one after it. You can replay any finished lesson.</Q>
            <Q q="How do streaks work?">Each day you finish a lesson or reach your daily minutes, your streak grows by one. Miss a whole day and it starts again from one.</Q>
            <Q q="Where are my answers and drawings?">In your Journal. Your questions, predictions and explanations are saved there automatically so you can look back. You can delete any entry.</Q>
            <Q q="I lost my progress!">Champ saves everything in this browser on this device. Clearing your browser's data, a private window, or a different device or browser starts fresh.</Q>
            <Q q="For grown-ups">Open your profile (the avatar at the top right), then For parents and guardians. Behind a grown-ups-only question you'll find learning time, skills, a daily screen-time limit and Erase all data.</Q>
            <Q q="Found a problem?">
              Tell us on <a href={`${REPO}/issues`} target="_blank" rel="noreferrer">GitHub</a> (a grown-up can do this). Please don't include personal details.
            </Q>
          </>
        )}

        {tab === "privacy" && (
          <>
            <h2>Privacy</h2>
            <p className="info__lead">Champ has no accounts, no ads and no tracking, and it never asks for an email address.</p>
            <h3>What Champ stores</h3>
            <p>Your name, avatar, chosen teacher, settings, progress, badges and Journal (notes, drawings and questions) are stored only in this browser on this device. Champ has no server that collects them. To delete everything, open For parents and guardians and choose Erase all data, or clear this site's data in your browser.</p>
            <h3>On this website</h3>
            <p>What you type to your teacher stays on your device: practice replies are made on the device. Teachers speak with your device's voices. Some browsers use online voices (for example Microsoft's "Natural" voices or Google's voices). Those send the teacher's lines, which can include a few words you wrote, to that company to turn them into sound.</p>
            <p>The website is hosted by GitHub Pages, and the font comes from Google Fonts. Like any website, those services see your device's internet address when the page loads.</p>
            <h3>In the Claude version</h3>
            <p>When Champ runs inside Claude, the questions you ask your teacher are sent to Claude, made by Anthropic, through the Claude account of the person viewing it, so the teacher can answer.</p>
            <h3>Children</h3>
            <p>Champ is made for ages 10 to 16. It doesn't collect personal information. Use a first name or a nickname, and grown-ups can erase all data at any time.</p>
            <h3>Questions</h3>
            <p>
              Ask on <a href={`${REPO}/issues`} target="_blank" rel="noreferrer">GitHub</a>.
            </p>
          </>
        )}
      </div>
    </motion.div>
  );
}

function Q({ q, children }) {
  return (
    <details className="qa">
      <summary>{q}</summary>
      <p>{children}</p>
    </details>
  );
}
