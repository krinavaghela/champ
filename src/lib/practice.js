// Practice replies: used when no AI is available (for example on the public website, which has no server).
// They follow the same teaching rules as the real teacher: ask first, hint second, never hand over the answer.
// They read the lesson context string that every screen already passes to the teacher.

const STOP = new Set(
  "about above after again against because before being below between both could does doing down during each from further have having here into itself just more most other over same should some such than that their them then there these they this those through under until very what when where which while with would your yours when will make makes made like also only many much into onto upon".split(" ")
);

function parse(lesson = "") {
  const key = (lesson.match(/answer key:\s*([\s\S]+)$/i) || [])[1]?.replace(/\)\s*$/, "").trim() || "";
  const hint = (lesson.match(/Hint you may give:\s*"([^"]+)"/) || [])[1] || "";
  const challenge = (lesson.match(/explain "([^"]+)"/) || [])[1] || "";
  let topic = challenge;
  if (!topic) {
    const head = lesson.split(/[,.(]/)[0].trim();
    if (head && head.length < 60 && !/^open conversation/i.test(head)) topic = head;
  }
  return { key, hint, topic: topic ? topic.charAt(0).toLowerCase() + topic.slice(1) : "" };
}

const words = (s) =>
  [...new Set((s.toLowerCase().match(/[a-z][a-z'-]+/g) || []).filter((w) => w.length > 3 && !STOP.has(w)))];

// Loose match so "learning" matches "learns" and "steps" matches "step".
const stem = (w) => w.replace(/(ing|ed|es|s)$/, "");

const UNSURE = /^(idk|i don'?t know|no idea|not sure|dunno|\?+|help|i'?m stuck|what\??)$/i;

export function practiceReply({ messages, lesson }) {
  const userTurns = messages.filter((m) => m.role === "user");
  const turn = Math.max(0, userTurns.length - 1);
  const said = (userTurns[userTurns.length - 1]?.content || "").trim();
  const { key, hint, topic } = parse(lesson);
  const T = topic || "this idea";

  if (UNSURE.test(said) || said.split(/\s+/).length < 2) {
    return hint && turn >= 1
      ? `[warmly] That's completely fine. Here's a small hint: ${hint} What do you think now?`
      : `[warmly] That's completely fine, not knowing is where every discovery starts. Let's make it smaller: what is one thing you noticed in the story about ${T}?`;
  }

  // Explaining back, or the daily challenge: compare the learner's words with the answer key.
  if (key) {
    const keyWords = words(key);
    const mine = new Set(words(said).map(stem));
    const hit = keyWords.filter((w) => mine.has(stem(w)));
    const topicWords = new Set(words(T).map(stem));
    const miss = keyWords.filter((w) => !mine.has(stem(w)) && !topicWords.has(stem(w)));
    const share = keyWords.length ? hit.length / keyWords.length : 0;
    if (share >= 0.45 || (hit.length >= 3 && turn >= 1)) {
      return `[excited] Yes! You explained ${T} in your own words${hit.length ? `, and you used the big ideas: ${hit.slice(0, 3).join(", ")}` : ""}. That is real understanding. What would you like to explore next?`;
    }
    if (hit.length) {
      return `[thoughtfully] Good start, you mentioned ${hit.slice(0, 2).join(" and ")}. There's one more piece. Can you tell me how ${miss[0] || "the last step"} fits in?`;
    }
    return turn === 0
      ? `[curious] I can see you're thinking. Let's build it step by step. In the story, what happened first, and why?`
      : `[warmly] Let me give you a nudge: think about the word "${miss[0] || T}". How does it connect to ${T}?`;
  }

  // Stuck on a question inside a lesson: ask, then hint, then let them try.
  if (hint) {
    if (turn === 0) return `[curious] Good, you're thinking it through. Look at each answer and ask yourself: does it match what happened in the story? Which one feels closest, and why?`;
    if (turn === 1) return `[warmly] Here's a small hint: ${hint} Want to try the question again?`;
    return `[warmly] You're closer than you think. Go back and pick the answer that matches the hint. If it's not right, that's useful too: we learn from it.`;
  }

  // Open conversation.
  const ladder = [
    `[curious] Ooh, good question${topic ? ` about ${T}` : ""}. Before I explain, what do you think? Even a wild guess helps me see how you're thinking.`,
    `[thoughtfully] I like how you're thinking. Let's test your idea: if it's right, what would you expect to happen next?`,
    `Nice. Now try saying the whole idea in your own words, as if you were teaching a friend.`,
    `[warmly] That's a real explanation, and you did the thinking yourself. Shall we try the next lesson, or would you like to ask me something new?`,
  ];
  return ladder[Math.min(turn, ladder.length - 1)];
}
