import { useEffect, useRef } from "react";

export default function Aurora() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    let animId;
    let hiddenTimeoutId;
    let startTimeoutId;
    let t = 0;
    let started = false;
    let viewportWidth = window.innerWidth;
    let viewportHeight = window.innerHeight;

    const resize = () => {
      viewportWidth = window.innerWidth;
      viewportHeight = window.innerHeight;
      const renderScale = Math.min(window.devicePixelRatio || 1, 1.1);

      canvas.width = Math.round(viewportWidth * renderScale);
      canvas.height = Math.round(viewportHeight * renderScale);
      canvas.style.width = `${viewportWidth}px`;
      canvas.style.height = `${viewportHeight}px`;
      ctx.setTransform(renderScale, 0, 0, renderScale, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    // ── Primary large orbs — deeper, richer palette
    const orbs = [
      { x: 0.15, y: 0.35, r: 0.60, color: [22, 163, 74],   speed: 0.0022, phase: 0   },
      { x: 0.72, y: 0.55, r: 0.55, color: [6,  182, 212],  speed: 0.0019, phase: 2   },
      { x: 0.50, y: 0.18, r: 0.50, color: [5,  150, 105],  speed: 0.0024, phase: 4   },
      { x: 0.28, y: 0.72, r: 0.45, color: [16, 185, 129],  speed: 0.0020, phase: 1   },
      { x: 0.82, y: 0.22, r: 0.42, color: [132,204, 22],   speed: 0.0023, phase: 3   },
      { x: 0.42, y: 0.48, r: 0.65, color: [34, 197, 94],   speed: 0.0018, phase: 5   },
      { x: 0.62, y: 0.38, r: 0.52, color: [74, 222, 128],  speed: 0.0021, phase: 6   },
      { x: 0.88, y: 0.70, r: 0.38, color: [20, 184, 166],  speed: 0.0025, phase: 7   },
      { x: 0.10, y: 0.65, r: 0.40, color: [101,163, 13],   speed: 0.0017, phase: 8   },
    ];

    // ── Ribbon / curtain bands — thin horizontal aurora streaks
    const ribbons = [
      { y: 0.28, color: [52, 211, 153],  speed: 0.0030, phase: 0,   thickness: 0.06 },
      { y: 0.42, color: [6,  182, 212],  speed: 0.0026, phase: 2.1, thickness: 0.04 },
      { y: 0.60, color: [74, 222, 128],  speed: 0.0028, phase: 4.3, thickness: 0.05 },
      { y: 0.18, color: [132,204, 22],   speed: 0.0032, phase: 1.7, thickness: 0.03 },
      { y: 0.75, color: [20, 184, 166],  speed: 0.0024, phase: 3.5, thickness: 0.04 },
    ];

    // ── Tiny star particles
    const stars = Array.from({ length: 120 }, () => ({
      x: Math.random(),
      y: Math.random() * 0.75,
      r: Math.random() * 1.2 + 0.3,
      twinkle: Math.random() * Math.PI * 2,
      speed: 0.015 + Math.random() * 0.025,
    }));

    // ── Mouse trail setup
    const trail = { x: null, y: null, ready: false, justSeeded: false };
    const trailLength = 25;
    const points = Array.from({ length: trailLength }, () => ({ x: null, y: null }));

    const handleMouseMove = (e) => {
      trail.x = e.clientX;
      trail.y = e.clientY;
      if (!trail.ready) {
        for (let i = 0; i < points.length; i++) {
          points[i].x = e.clientX;
          points[i].y = e.clientY;
        }
        trail.ready = true;
        trail.justSeeded = true;
      }
    };
    window.addEventListener("mousemove", handleMouseMove, { passive: true });

    const drawMouseTrail = () => {
      if (!trail.ready || trail.x === null || trail.y === null) return;
      if (trail.justSeeded) {
        trail.justSeeded = false;
        return;
      }
      if (points.some((point) => point.x === null || point.y === null)) return;

      points.pop();
      points.unshift({ x: trail.x, y: trail.y });

      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.strokeStyle = "rgba(180,255,220,0.35)";
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      ctx.filter = "blur(8px)";

      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);
      for (let i = 1; i < points.length; i++) {
        ctx.lineTo(points[i].x, points[i].y);
      }
      ctx.stroke();
      ctx.restore();
    };

    // ── Draw function
    const draw = () => {
      if (document.hidden) {
        hiddenTimeoutId = window.setTimeout(() => {
          animId = requestAnimationFrame(draw);
        }, 220);
        return;
      }

      t++;
      const W = viewportWidth;
      const H = viewportHeight;

      // Deep-night base
      ctx.fillStyle = "#010305";
      ctx.fillRect(0, 0, W, H);

      // Stars
      stars.forEach((s) => {
        const alpha = 0.10 + Math.sin(t * s.speed + s.twinkle) * 0.08;
        ctx.beginPath();
        ctx.arc(s.x * W, s.y * H, s.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(180,255,220,${alpha.toFixed(3)})`;
        ctx.fill();
      });

      // Ribbons
      ctx.save();
      ctx.filter = "blur(18px)";
      ribbons.forEach((rb) => {
        const waveY = rb.y + Math.sin(t * rb.speed * 0.8 + rb.phase) * 0.06;
        const py = waveY * H;
        const rh = rb.thickness * H;
        const opacity = 0.025 + Math.sin(t * rb.speed * 3 + rb.phase) * 0.012;
        const [r, g, b] = rb.color;

        ctx.beginPath();
        const segments = 40;
        for (let i = 0; i <= segments; i++) {
          const px = (i / segments) * W;
          const dy = Math.sin((i / segments) * Math.PI * 3 + t * rb.speed * 5 + rb.phase) * rh * 0.8;
          if (i === 0) ctx.moveTo(px, py + dy);
          else ctx.lineTo(px, py + dy);
        }
        for (let i = segments; i >= 0; i--) {
          const px = (i / segments) * W;
          const dy = Math.sin((i / segments) * Math.PI * 3 + t * rb.speed * 5 + rb.phase) * rh * 0.8 + rh;
          ctx.lineTo(px, py + dy);
        }
        ctx.closePath();

        const grad = ctx.createLinearGradient(0, py - rh, 0, py + rh * 2);
        grad.addColorStop(0, `rgba(${r},${g},${b},0)`);
        grad.addColorStop(0.4, `rgba(${r},${g},${b},${opacity.toFixed(3)})`);
        grad.addColorStop(0.6, `rgba(${r},${g},${b},${opacity.toFixed(3)})`);
        grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
        ctx.fillStyle = grad;
        ctx.fill();
      });
      ctx.restore();

      // Orbs
      ctx.save();
      ctx.filter = "blur(40px)";
      ctx.globalCompositeOperation = "screen";
      orbs.forEach((orb) => {
        const ox = orb.x + Math.sin(t * orb.speed * 2.2 + orb.phase) * 0.18
                         + Math.sin(t * orb.speed * 0.7 + orb.phase * 1.3) * 0.06;
        const oy = orb.y + Math.cos(t * orb.speed * 2.5 + orb.phase) * 0.14
                         + Math.cos(t * orb.speed * 0.9 + orb.phase * 0.8) * 0.05;
        const px = ox * W;
        const py = oy * H;
        const radius = orb.r * Math.min(W, H);

        const opacity = 0.045 + Math.sin(t * orb.speed * 4.5 + orb.phase) * 0.02;
        const [r, g, b] = orb.color;

        const grad = ctx.createRadialGradient(px, py, 0, px, py, radius * 2.0);
        grad.addColorStop(0,   `rgba(${r},${g},${b},${(opacity * 1.4).toFixed(3)})`);
        grad.addColorStop(0.4, `rgba(${r},${g},${b},${opacity.toFixed(3)})`);
        grad.addColorStop(0.75,`rgba(${r},${g},${b},${(opacity * 0.2).toFixed(3)})`);
        grad.addColorStop(1,   `rgba(${r},${g},${b},0)`);

        ctx.fillStyle = grad;
        ctx.beginPath();
        const tilt = Math.sin(t * orb.speed * 1.8 + orb.phase) * 0.6;
        ctx.ellipse(px, py, radius * 1.8, radius * 0.6, tilt, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.restore();

      // Horizon
      const horizonGrad = ctx.createLinearGradient(0, H * 0.7, 0, H);
      horizonGrad.addColorStop(0, "rgba(5,46,22,0)");
      horizonGrad.addColorStop(1, "rgba(5,46,22,0.55)");
      ctx.fillStyle = horizonGrad;
      ctx.fillRect(0, H * 0.7, W, H * 0.3);

      // Top vignette
      const topVig = ctx.createLinearGradient(0, 0, 0, H * 0.12);
      topVig.addColorStop(0, "rgba(1,3,5,0.6)");
      topVig.addColorStop(1, "rgba(1,3,5,0)");
      ctx.fillStyle = topVig;
      ctx.fillRect(0, 0, W, H * 0.12);

      // ── Draw mouse trail
      drawMouseTrail();

      animId = requestAnimationFrame(draw);
    };

    const start = () => {
      if (started) return;
      started = true;
      draw();
    };

    if (typeof window.requestIdleCallback === "function") {
      window.requestIdleCallback(start, { timeout: 180 });
    } else {
      startTimeoutId = window.setTimeout(start, 120);
    }

    return () => {
      cancelAnimationFrame(animId);
      window.clearTimeout(hiddenTimeoutId);
      window.clearTimeout(startTimeoutId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("mousemove", handleMouseMove);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 0,
        pointerEvents: "none",
      }}
    />
  );
}
