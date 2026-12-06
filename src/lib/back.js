import { useEffect, useRef } from "react";

// The browser's Back button closes the top layer of Champ (a sheet, a lesson, a tab, an onboarding step)
// instead of leaving the app. One "guard" history entry sits on top while any layer is open; each Back
// press runs the newest layer's handler and puts the guard back. With nothing open, Back leaves as usual.
const stack = [];
let armed = false;

function arm() {
  if (armed || typeof window === "undefined") return;
  try {
    history.pushState({ champ: true }, "");
    armed = true;
  } catch {}
}

if (typeof window !== "undefined") {
  window.addEventListener("popstate", () => {
    armed = false;
    const top = stack[stack.length - 1];
    if (top) {
      top.current();
      arm();
    }
  });
}

export function useBack(active, onBack) {
  const ref = useRef(onBack);
  ref.current = onBack;
  useEffect(() => {
    if (!active) return;
    stack.push(ref);
    arm();
    return () => {
      const i = stack.lastIndexOf(ref);
      if (i >= 0) stack.splice(i, 1);
    };
  }, [active]);
}
