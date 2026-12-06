// Practice replies: used when no AI is available (for example on the public website, which has no server).
// They follow the same teaching rules as the real teacher: ask first, hint second, never hand over the answer.
// They read the lesson context string that every screen already passes to the teacher.

import { LESSONS } from "./course.js";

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

// Find the lesson a question is about, from its title, topic and key ideas.
const QWORDS = new Set("what whats how why explain tell define mean means meaning simple simply words please does work works about".split(" "));
// Everyday names for ideas, checked first.
const ALIAS = [
  [/\b(what('s| is| are)|define|meaning of)\b.*\btokens?\b|^\W*tokens?\W*$/i, "chopping-words", "A token is a small piece of text: a whole word, part of a word, or a punctuation mark. AI models read and write text as tokens, not letter by letter."],
  [/\b(what('s| is| are)|define)\b.*\bembeddings?\b/i, "meaning-map", "An embedding is a list of numbers that stands for a word's meaning. Words with similar meanings get similar numbers, so they sit close together on a map of meaning."],
  [/\b(what('s| is| are)|define)\b.*\b(weights?|parameters?)\b/i, "tiny-voter", "A weight is a number that says how much one input matters. Learning means slowly adjusting the weights until the answers come out right."],
  [/\b(what('s| is| are)|define)\b.*\battention\b/i, "who-to-listen-to", "Attention lets each word look back at the other words and decide which ones matter most for understanding it, like knowing who to listen to in a busy room."],
  [/\b(what('s| is| are)|define)\b.*\b(loss|error)\b/i, "fog", "The loss is a score for how wrong the model is. Training tries to make the loss as small as possible."],
  [/\b(what('s| is| are)|define|explain)\b.*\btransformers?\b/i, "the-transformer", "A transformer is the design inside most modern AI chatbots. It turns text into tokens, lets every token pay attention to the others, and uses that to guess the next token, again and again."],
  [/\b(what('s| is| are)|define)\b.*\btraining\b/i, "practice-makes-perfect", "Training means showing a model lots of examples and nudging its numbers each time it gets one wrong, until its mistakes get small."],
  [/\bneural net(work)?s?\b|\bneurons?\b|\bdeep learning\b/i, "many-voters"],
  [/\b(what is|what's|whats) (ai|artificial intelligence)\b|^\W*(ai|artificial intelligence)\W*$/i, "can-machines-think", "AI means machines doing things that seem to need intelligence, like understanding words, recognising pictures or learning from examples. Today most AI learns patterns from lots of examples instead of following hand-written rules."],
  [/\bmachine learning\b/i, "rules-or-learning"],
  [/\b(llm|large language model|chatgpt|chatbot|claude)s?\b/i, "the-transformer", "Chatbots like ChatGPT and Claude are large language models. They learned from huge amounts of text to guess the next word, one token at a time, using a transformer, and then people taught them to be helpful and honest."],
  [/\bhallucinat|\bbias|\bsafe(ty)?\b|\bethic/i, "fair-and-safe"],
  [/\bimage|\bpicture|\bvision\b|\bcnn\b/i, "seeing-in-patterns"],
];
function lessonFor(question) {
  for (const [re, id, answer] of ALIAS) if (re.test(question)) return { ...LESSONS.find((l) => l.id === id), answer };
  const q = words(question).filter((w) => !QWORDS.has(w)).map(stem);
  if (!q.length) return null;
  let best = null, bestScore = 0;
  for (const l of LESSONS) {
    const strong = new Set(words([l.title, l.topic, ...(l.concepts || [])].join(" ")).map(stem));
    const weak = new Set(words(`${l.sub || ""} ${l.explain?.key || ""}`).map(stem));
    const score = q.reduce((n, w) => n + (strong.has(w) ? 3 : weak.has(w) ? 1 : 0), 0);
    if (score > bestScore) { best = l; bestScore = score; }
  }
  return bestScore >= 3 ? best : null;
}
const firstSentences = (text, n = 2) => (text.match(/[^.!?]+[.!?]+/g) || [text]).slice(0, n).map((x) => x.trim()).join(" ");
// The fog lesson is a simulation without a written answer key, so it gets one here.
const KEY = {
  fog: "A machine learns by walking downhill on a hill of mistakes. It feels which way the ground slopes, then steps the opposite way, and the size of each step is called the learning rate.",
};
const keyOf = (l) => l?.answer || l?.explain?.key || KEY[l?.id] || "";
const isQuestion = (t) => /\?\s*$/.test(t) || /^(what|whats|what's|how|why|explain|tell me|define|can you|could you|who|where|when|is|are|does|do)\b/i.test(t);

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
      : topic
        ? `[warmly] That's completely fine, not knowing is where every discovery starts. Let's make it smaller: what is one thing you noticed in the story about ${T}?`
        : `[warmly] That's completely fine, not knowing is where every discovery starts. What's one thing you're curious about? Even a tiny question is a great start.`;
  }

  // A direct question about an idea ("What is a token?") is answered first, wherever the learner asks it.
  if (isQuestion(said)) {
    const l = lessonFor(said);
    if (keyOf(l)) {
      const back = hint ? "Now, want to try the question again?" : key ? "Can you put that in your own words?" : "Which part would you like to dig into?";
      return `[warmly] Good question! Here's the simple version: ${firstSentences(keyOf(l))} ${back}`;
    }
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

  // Open conversation: a direct question gets a short, simple answer from the lessons, then a question back.
  if (isQuestion(said)) {
    const l = lessonFor(said);
    if (keyOf(l)) {
      return `[warmly] Good question! Here's the simple version: ${firstSentences(keyOf(l))} You'll explore this in the lesson "${l.title}". Which part would you like to dig into?`;
    }
    return `[thoughtfully] That's a big question! In practice mode I can only answer from Champ's lessons, like tokens, neural networks or transformers. Ask me about one of those, or tell me what made you curious.`;
  }
  const ladder = [
    `[curious] Interesting! Tell me more: why do you think that? Your own reasons are the best place to start.`,
    `[thoughtfully] I like how you're thinking. Let's test your idea: if it's right, what would you expect to happen next?`,
    `Nice. Now try saying the whole idea in your own words, as if you were teaching a friend.`,
    `[warmly] That's a real explanation, and you did the thinking yourself. Shall we try the next lesson, or would you like to ask me something new?`,
  ];
  return ladder[Math.min(turn, ladder.length - 1)];
}
