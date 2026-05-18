import { useLayoutEffect, useRef } from "react";

function readFontSize(fontSize, fallback) {
  const parsed = Number.parseFloat(fontSize);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export default function AutoFitText({
  as: Tag = "span",
  text = "",
  maxFontSize = 16,
  minFontSize = 10,
  step = 0.5,
  style = {},
  title,
  ...rest
}) {
  const ref = useRef(null);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) {
      return undefined;
    }

    let frame = 0;

    const fit = () => {
      if (!ref.current) {
        return;
      }

      const node = ref.current;
      const max = readFontSize(style.fontSize, maxFontSize);
      const min = readFontSize(style.minFontSize, minFontSize);
      let next = max;
      let guard = 240;

      node.style.fontSize = `${max}px`;

      while (guard > 0 && next > min && (node.scrollWidth > node.clientWidth + 1 || node.scrollHeight > node.clientHeight + 1)) {
        next = Math.max(min, next - step);
        node.style.fontSize = `${next}px`;
        guard -= 1;
      }
    };

    const scheduleFit = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(fit);
    };

    scheduleFit();

    const observer = typeof ResizeObserver !== "undefined"
      ? new ResizeObserver(() => scheduleFit())
      : null;

    observer?.observe(element);
    window.addEventListener("resize", scheduleFit);

    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener("resize", scheduleFit);
    };
  }, [maxFontSize, minFontSize, step, style.fontSize, style.minFontSize, text]);

  return (
    <Tag
      ref={ref}
      title={title ?? text}
      style={{
        ...style,
        display: "block",
        width: "100%",
        maxWidth: "100%",
        overflow: "hidden",
        textOverflow: "clip",
        whiteSpace: "nowrap",
      }}
      {...rest}
    >
      {text}
    </Tag>
  );
}
