import { useEffect } from "react";

const INTERACTIVE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input[type='button']:not([disabled])",
  "input[type='submit']:not([disabled])",
  "[role='button']",
  ".apl-hover-card",
  ".apl-hover-button",
].join(", ");

const HOVER_COOLDOWN_MS = 70;

export default function HoverSoundEffect() {
  useEffect(() => {
    if (typeof window === "undefined" || typeof document === "undefined") {
      return undefined;
    }

    const canHover = window.matchMedia?.("(hover: hover) and (pointer: fine)").matches ?? true;
    if (!canHover) {
      return undefined;
    }

    const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextCtor) {
      return undefined;
    }

    const audioContext = new AudioContextCtor();
    let unlocked = audioContext.state === "running";

    let lastPlayedAt = 0;

    const unlockAudio = () => {
      if (unlocked) {
        return;
      }

      audioContext.resume().then(() => {
        unlocked = audioContext.state === "running";
      }).catch(() => {});
    };

    const playHover = () => {
      if (!unlocked || audioContext.state !== "running") {
        return;
      }

      const now = Date.now();
      if (now - lastPlayedAt < HOVER_COOLDOWN_MS) {
        return;
      }

      lastPlayedAt = now;
      const startAt = audioContext.currentTime + 0.002;
      const master = audioContext.createGain();
      const filter = audioContext.createBiquadFilter();
      const oscillatorA = audioContext.createOscillator();
      const oscillatorB = audioContext.createOscillator();

      filter.type = "lowpass";
      filter.frequency.setValueAtTime(1050, startAt);
      filter.Q.setValueAtTime(0.18, startAt);

      oscillatorA.type = "sine";
      oscillatorA.frequency.setValueAtTime(560, startAt);
      oscillatorA.frequency.exponentialRampToValueAtTime(430, startAt + 0.16);

      oscillatorB.type = "sine";
      oscillatorB.frequency.setValueAtTime(280, startAt);
      oscillatorB.frequency.exponentialRampToValueAtTime(215, startAt + 0.16);

      master.gain.setValueAtTime(0.0001, startAt);
      master.gain.exponentialRampToValueAtTime(0.0032, startAt + 0.02);
      master.gain.exponentialRampToValueAtTime(0.0018, startAt + 0.07);
      master.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.19);

      oscillatorA.connect(master);
      oscillatorB.connect(master);
      master.connect(filter);
      filter.connect(audioContext.destination);

      oscillatorA.start(startAt);
      oscillatorB.start(startAt);
      oscillatorA.stop(startAt + 0.2);
      oscillatorB.stop(startAt + 0.2);

      oscillatorA.onended = () => {
        oscillatorA.disconnect();
        oscillatorB.disconnect();
        master.disconnect();
        filter.disconnect();
      };
    };

    const handlePointerOver = (event) => {
      const target = event.target instanceof Element
        ? event.target.closest(INTERACTIVE_SELECTOR)
        : null;

      if (!target || target.getAttribute("data-hover-sound") === "off") {
        return;
      }

      const relatedTarget = event.relatedTarget instanceof Element
        ? event.relatedTarget.closest(INTERACTIVE_SELECTOR)
        : null;

      if (relatedTarget === target) {
        return;
      }

      playHover();
    };

    document.addEventListener("pointerover", handlePointerOver, true);
    document.addEventListener("pointerdown", unlockAudio, true);
    document.addEventListener("keydown", unlockAudio, true);

    return () => {
      document.removeEventListener("pointerover", handlePointerOver, true);
      document.removeEventListener("pointerdown", unlockAudio, true);
      document.removeEventListener("keydown", unlockAudio, true);
      audioContext.close().catch(() => {});
    };
  }, []);

  return null;
}
