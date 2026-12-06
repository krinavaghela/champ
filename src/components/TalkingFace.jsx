import { useEffect, useRef } from "react";
import { speaker } from "../lib/voice.js";
import { renderUrl } from "./Character.jsx";
import FACES from "../lib/faces.json";

// A teacher picture that talks: drawn on a canvas, the jaw drops with the loudness of the voice
// every frame (so the mouth moves exactly when, and as much as, the teacher speaks), the eyes blink
// every few seconds, and the head sways gently, more while talking.
//
// props: teacher, kind ("talk" | "wave"), fit focus (focusY 0..1, like object-position), live (animate or not)
export default function TalkingFace({ teacher, kind = "talk", focusY = 0.3, className = "", alt = "", live = true, onReady }) {
  const canvas = useRef(null);
  const face = FACES[kind]?.[teacher];

  useEffect(() => {
    const cv = canvas.current;
    if (!cv) return;
    const ctx = cv.getContext("2d");
    const img = new Image();
    let raf = 0;
    let stopped = false;
    let patch = null; // the lower face, feathered, that moves with the jaw
    let skins = []; // eyelid colours sampled from the picture
    let W = 0, H = 0, dpr = 1;
    let lv = 0; // smoothed mouth level
    let nextBlink = performance.now() + 1500 + Math.random() * 2500;
    let blinkAt = -1;
    const reduce = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

    const resize = () => {
      const r = cv.getBoundingClientRect();
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = Math.max(1, r.width);
      H = Math.max(1, r.height);
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(cv);
    resize();

    const prepare = () => {
      if (!face) return;
      const [mx, my, mw, chin] = face.mouth;
      // Lower face from the mouth line to below the chin, with soft sides and bottom.
      const sx = Math.round(mx - mw * 1.05), sy = Math.round(my - mw * 0.02);
      const pw = Math.round(mw * 2.1), ph = Math.round(chin - sy + mw * 0.35);
      const pc = document.createElement("canvas");
      pc.width = pw;
      pc.height = ph;
      const p = pc.getContext("2d");
      p.drawImage(img, sx, sy, pw, ph, 0, 0, pw, ph);
      p.globalCompositeOperation = "destination-in";
      const v = p.createLinearGradient(0, 0, 0, ph);
      v.addColorStop(0, "rgba(0,0,0,0.0)");
      v.addColorStop(0.06, "rgba(0,0,0,1)");
      v.addColorStop(0.62, "rgba(0,0,0,1)");
      v.addColorStop(1, "rgba(0,0,0,0)");
      p.fillStyle = v;
      p.fillRect(0, 0, pw, ph);
      const h = p.createLinearGradient(0, 0, pw, 0);
      h.addColorStop(0, "rgba(0,0,0,0)");
      h.addColorStop(0.24, "rgba(0,0,0,1)");
      h.addColorStop(0.76, "rgba(0,0,0,1)");
      h.addColorStop(1, "rgba(0,0,0,0)");
      p.fillStyle = h;
      p.fillRect(0, 0, pw, ph);
      patch = { pc, sx, sy, pw, ph };
      // Eyelid colour: the skin just above each eye.
      const probe = document.createElement("canvas");
      probe.width = img.naturalWidth;
      probe.height = img.naturalHeight;
      const q = probe.getContext("2d", { willReadFrequently: true });
      q.drawImage(img, 0, 0);
      skins = face.eyes.map(([ex, ey, er]) => {
        const d = q.getImageData(Math.round(ex - 2), Math.round(ey - er * 1.55), 5, 3).data;
        let r = 0, g = 0, b = 0;
        for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
        const n = d.length / 4;
        return [Math.round(r / n), Math.round(g / n), Math.round(b / n)];
      });
    };

    const draw = (now) => {
      if (stopped) return;
      raf = requestAnimationFrame(draw);
      if (!img.complete || !img.naturalWidth) return;
      const iw = img.naturalWidth, ih = img.naturalHeight;
      const s = Math.max(W / iw, H / ih);
      const dw = iw * s, dh = ih * s;
      const ox = (W - dw) / 2, oy = (H - dh) * focusY;
      // Only the teacher whose voice is playing moves their mouth.
      const target = live && speaker.speaking && (speaker.teacher === teacher || !speaker.teacher) ? speaker.level : 0;
      lv += (target - lv) * (target > lv ? 0.5 : 0.25);
      const t = now / 1000;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      // Head: a slow sway at rest, a small nod with the voice.
      const sway = reduce ? 0 : Math.sin(t * 0.9) * 0.006 + lv * Math.sin(t * 7) * 0.004;
      const bob = reduce ? 0 : Math.sin(t * 1.3) * 1.2 + lv * 2.5;
      ctx.save();
      ctx.translate(W / 2, H * 0.7);
      ctx.rotate(sway);
      ctx.scale(1.02, 1.02);
      ctx.translate(-W / 2, -H * 0.7 + bob);
      ctx.drawImage(img, ox, oy, dw, dh);

      if (face) {
        const X = (x) => ox + x * s, Y = (y) => oy + y * s;
        const [mx, my, mw] = face.mouth;
        // Mouth: open the jaw with the voice.
        // Pictures with an open smile ("talk") can open further than closed-mouth ones ("wave").
        const drop = lv * mw * (kind === "talk" ? 0.22 : 0.15);
        if (patch && drop > 0.4) {
          const top = my - mw * 0.01, bottom = my + drop + mw * 0.04;
          const cx = X(mx), cy = Y((top + bottom) / 2), rx = mw * (kind === "talk" ? 0.36 : 0.3) * s, ry = ((bottom - top) / 2) * s;
          ctx.save();
          ctx.beginPath();
          ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
          ctx.clip();
          // the inside of the mouth: dark throat, a hint of tongue, upper teeth
          const g = ctx.createRadialGradient(cx, cy - ry * 0.2, 0, cx, cy, Math.max(rx, ry));
          g.addColorStop(0, "#2a080c");
          g.addColorStop(1, "#5c1a22");
          ctx.fillStyle = g;
          ctx.fillRect(cx - rx, cy - ry, rx * 2, ry * 2);
          ctx.fillStyle = "rgba(196, 92, 102, 0.85)";
          ctx.beginPath();
          ctx.ellipse(cx, cy + ry * 0.85, rx * 0.62, ry * 0.5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "rgba(246, 240, 232, 0.92)";
          ctx.fillRect(cx - rx * 0.78, cy - ry, rx * 1.56, Math.min(ry * 0.42, mw * 0.07 * s));
          ctx.restore();
          ctx.drawImage(patch.pc, X(patch.sx), Y(patch.sy + drop), patch.pw * s, patch.ph * s);
        }
        // Eyes: a quick, natural blink every few seconds.
        if (!reduce) {
          if (blinkAt < 0 && now > nextBlink) blinkAt = now;
          let b = 0;
          if (blinkAt >= 0) {
            const e = now - blinkAt;
            b = e < 70 ? e / 70 : e < 130 ? 1 : e < 230 ? 1 - (e - 130) / 100 : 0;
            if (e >= 230) {
              blinkAt = -1;
              nextBlink = now + 2200 + Math.random() * 3600;
            }
          }
          if (b > 0) {
            face.eyes.forEach(([ex, ey, er], k) => {
              const [r, g, bl] = skins[k] || [220, 170, 140];
              const rx = er * 1.3 * s, ry = er * 0.95 * s;
              ctx.save();
              ctx.beginPath();
              ctx.ellipse(X(ex), Y(ey), rx, ry, 0, 0, Math.PI * 2);
              ctx.clip();
              const lidY = Y(ey) - ry + 2 * ry * b;
              const grad = ctx.createLinearGradient(0, Y(ey) - ry, 0, lidY);
              grad.addColorStop(0, `rgb(${r},${g},${bl})`);
              grad.addColorStop(1, `rgb(${Math.round(r * 0.86)},${Math.round(g * 0.82)},${Math.round(bl * 0.8)})`);
              ctx.fillStyle = grad;
              ctx.fillRect(X(ex) - rx, Y(ey) - ry, rx * 2, lidY - (Y(ey) - ry));
              ctx.restore();
              ctx.strokeStyle = "rgba(40, 24, 22, 0.85)";
              ctx.lineWidth = Math.max(1.2, er * 0.14 * s);
              ctx.beginPath();
              ctx.ellipse(X(ex), Y(ey) - ry + 2 * ry * b - 0.5, rx * 0.92, ry * 0.25 * b, 0, 0, Math.PI);
              ctx.stroke();
            });
          }
        }
      }
      ctx.restore();
    };

    img.onload = () => {
      prepare();
      onReady?.();
    };
    img.src = renderUrl(teacher, kind);
    raf = requestAnimationFrame(draw);
    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [teacher, kind, focusY, live]);

  return <canvas ref={canvas} className={`talkface ${className}`} role="img" aria-label={alt} />;
}
