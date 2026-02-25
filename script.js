// WOW Level — smooth sensor bubble level (premium)
(() => {
  const $ = (id) => document.getElementById(id);

  const ui = {
    bubble: $("bubble"),
    badge: $("badge"),
    kGamma: $("kGamma"),
    kBeta: $("kBeta"),
    kStatus: $("kStatus"),
    btnStart: $("btnStart"),
    btnCal: $("btnCalibrate"),
    btnReset: $("btnReset"),
    btnFS: $("btnFullscreen"),
    btnHelp: $("btnHelp"),
    sens: $("sens"),
    smooth: $("smooth"),
    chipSens: $("chipSens"),
    chipSmooth: $("chipSmooth"),
    haptics: $("haptics"),
    demo: $("demo"),
    modal: $("modal"),
    modalClose: $("modalClose"),
    modalX: $("modalX"),
    modalOk: $("modalOk"),
  };

  // State
  const state = {
    // raw angles
    gamma: 0,
    beta: 0,

    // calibration offsets
    offG: 0,
    offB: 0,

    // smoothed bubble position
    x: 0,
    y: 0,

    // target position
    tx: 0,
    ty: 0,

    // settings
    sensitivity: parseFloat(ui.sens.value),
    smooth: parseFloat(ui.smooth.value),
    maxAngle: 45,

    // status
    started: false,
    usingDemo: false,
    lastHapticAt: 0
  };

  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

  function setStatus(text) {
    ui.kStatus.textContent = text;
    ui.badge.textContent = text;
  }

  function setKPI() {
    ui.kGamma.textContent = (state.gamma - state.offG).toFixed(1);
    ui.kBeta.textContent = (state.beta - state.offB).toFixed(1);
  }

  function updateChips() {
    ui.chipSens.textContent = `${state.sensitivity.toFixed(1)}×`;
    ui.chipSmooth.textContent = `${state.smooth.toFixed(2)}`;
  }

  function cssBubble(x, y, quality) {
    // base translate in px
    ui.bubble.style.transform = `translate(calc(-50% + ${x}px), calc(-50% + ${y}px))`;
    // color feedback
    const a = Math.hypot(x, y);
    if (a < 6) {
      ui.bubble.querySelector(".bubble-core").style.background =
        "radial-gradient(circle at 35% 30%, rgba(255,255,255,0.95), rgba(255,255,255,0.18) 45%, rgba(255,255,255,0.10) 70%), linear-gradient(135deg, rgba(34,197,94,0.45), rgba(6,182,212,0.22))";
      ui.badge.style.borderColor = "rgba(34,197,94,0.35)";
      ui.badge.style.color = "rgba(255,255,255,0.88)";
      ui.badge.textContent = "perfect";
      if (ui.haptics.checked) maybeHaptic();
    } else if (a < 40) {
      ui.bubble.querySelector(".bubble-core").style.background =
        "radial-gradient(circle at 35% 30%, rgba(255,255,255,0.95), rgba(255,255,255,0.18) 45%, rgba(255,255,255,0.10) 70%), linear-gradient(135deg, rgba(245,158,11,0.35), rgba(124,58,237,0.20))";
      ui.badge.style.borderColor = "rgba(245,158,11,0.30)";
      ui.badge.textContent = "near";
    } else {
      ui.bubble.querySelector(".bubble-core").style.background =
        "radial-gradient(circle at 35% 30%, rgba(255,255,255,0.95), rgba(255,255,255,0.18) 45%, rgba(255,255,255,0.10) 70%), linear-gradient(135deg, rgba(239,68,68,0.35), rgba(124,58,237,0.20))";
      ui.badge.style.borderColor = "rgba(239,68,68,0.28)";
      ui.badge.textContent = "tilted";
    }
  }

  function maybeHaptic() {
    const now = performance.now();
    if (now - state.lastHapticAt < 650) return;
    state.lastHapticAt = now;
    try { navigator.vibrate?.(18); } catch {}
  }

  function computeTargetFromAngles(gamma, beta) {
    // normalize + clamp
    const g = clamp(gamma - state.offG, -state.maxAngle, state.maxAngle);
    const b = clamp(beta - state.offB, -state.maxAngle, state.maxAngle);

    // map degrees to px
    const scale = state.sensitivity;
    state.tx = g * scale;  // right/left
    state.ty = b * scale;  // up/down
    setKPI();
  }

  function animate() {
    // critically damped-ish lerp
    const k = state.smooth;
    state.x += (state.tx - state.x) * k;
    state.y += (state.ty - state.y) * k;

    cssBubble(state.x, state.y);

    requestAnimationFrame(animate);
  }

  function onOrientation(e) {
    if (!state.started) return;
    // Some devices provide nulls until permission
    const g = (typeof e.gamma === "number") ? e.gamma : 0;
    const b = (typeof e.beta === "number") ? e.beta : 0;

    state.gamma = g;
    state.beta = b;
    computeTargetFromAngles(g, b);
  }

  // Desktop demo (mouse move)
  function onMouseMove(e) {
    if (!state.usingDemo) return;
    const rect = document.body.getBoundingClientRect();
    const nx = (e.clientX / rect.width) * 2 - 1;
    const ny = (e.clientY / rect.height) * 2 - 1;
    // fake angles
    state.gamma = nx * 30;
    state.beta = ny * 30;
    computeTargetFromAngles(state.gamma, state.beta);
  }

  async function requestIOSPermissionIfNeeded() {
    // iOS 13+ requires explicit permission in a user gesture
    const DOE = window.DeviceOrientationEvent;
    if (!DOE) return { ok: false, reason: "DeviceOrientationEvent not supported" };

    // If requestPermission exists, we must call it
    if (typeof DOE.requestPermission === "function") {
      try {
        const res = await DOE.requestPermission();
        if (res !== "granted") return { ok: false, reason: "Permission not granted" };
        return { ok: true };
      } catch (err) {
        return { ok: false, reason: "Permission error" };
      }
    }
    return { ok: true };
  }

  function startSensor() {
    if (!("DeviceOrientationEvent" in window)) {
      setStatus("no sensor");
      return;
    }
    window.addEventListener("deviceorientation", onOrientation, { passive: true });
    state.started = true;
    setStatus("running");
  }

  function stopSensor() {
    window.removeEventListener("deviceorientation", onOrientation);
    state.started = false;
    setStatus("stopped");
  }

  function resetAll() {
    state.gamma = 0; state.beta = 0;
    state.offG = 0; state.offB = 0;
    state.x = 0; state.y = 0;
    state.tx = 0; state.ty = 0;
    setKPI();
    cssBubble(0,0);
    setStatus("idle");
  }

  function calibrate() {
    state.offG = state.gamma;
    state.offB = state.beta;
    setStatus("calibrated");
    // small haptic
    try { navigator.vibrate?.([12, 40, 12]); } catch {}
  }

  // UI wiring
  ui.sens.addEventListener("input", () => {
    state.sensitivity = parseFloat(ui.sens.value);
    updateChips();
  });
  ui.smooth.addEventListener("input", () => {
    state.smooth = parseFloat(ui.smooth.value);
    updateChips();
  });

  ui.demo.addEventListener("change", () => {
    state.usingDemo = ui.demo.checked;
    if (state.usingDemo) {
      stopSensor();
      setStatus("demo");
    } else {
      setStatus("idle");
    }
  });

  ui.btnStart.addEventListener("click", async () => {
    // If demo on, just set running-ish
    if (state.usingDemo) {
      setStatus("demo");
      return;
    }
    setStatus("requesting…");

    const perm = await requestIOSPermissionIfNeeded();
    if (!perm.ok) {
      setStatus("permission denied");
      // still try starting on Android/others without requestPermission
      // but if sensor doesn't fire, KPIs will remain 0
    }
    startSensor();
  });

  ui.btnCal.addEventListener("click", calibrate);
  ui.btnReset.addEventListener("click", resetAll);

  ui.btnFS.addEventListener("click", async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {}
  });

  function openModal() { ui.modal.setAttribute("aria-hidden", "false"); }
  function closeModal() { ui.modal.setAttribute("aria-hidden", "true"); }

  ui.btnHelp.addEventListener("click", openModal);
  ui.modalClose.addEventListener("click", closeModal);
  ui.modalX.addEventListener("click", closeModal);
  ui.modalOk.addEventListener("click", closeModal);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeModal();
  });

  // demo mouse
  window.addEventListener("mousemove", onMouseMove, { passive: true });

  // Service worker for offline
  window.addEventListener("load", () => {
    updateChips();
    setKPI();
    cssBubble(0,0);
    setStatus("idle");
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    }
  });

  // Start animation loop
  requestAnimationFrame(animate);
})();
