(function () {
  const STORAGE_KEY = "pills_v2";
  let pills = [];
  let currentRinging = null;
  let audioCtx = null;
  let ringIntervalId = null;
  let lastCheckedMinute = null;

  const medListContainer = document.getElementById("medListContainer");
  const calendarContainer = document.getElementById("calendarContainer");
  const medCountLabel = document.getElementById("medCountLabel");
  const doseCountLabel = document.getElementById("doseCountLabel");
  const permissionBar = document.getElementById("permissionBar");
  const permissionBtn = document.getElementById("permissionBtn");
  const ringBanner = document.getElementById("ringBanner");
  const ringName = document.getElementById("ringName");
  const ringDetail = document.getElementById("ringDetail");
  const ringTakenBtn = document.getElementById("ringTakenBtn");
  const previewHint = document.getElementById("previewHint");

  function uid() {
    return (
      "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
    );
  }
  function pad(n) {
    return n < 10 ? "0" + n : "" + n;
  }

  function todayDateStr() {
    const d = new Date();
    return (
      d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate())
    );
  }

  document.getElementById("startDate").value = todayDateStr();
  function loadPills() {
    try {
      pills = JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
    } catch (e) {
      pills = [];
    }
    render();
  }

  function savePills() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(pills));
    } catch (e) {
      console.error("No se pudo guardar", e);
    }
  }

  function bottleSVG() {
    return (
      '<svg class="bottle-icon" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">' +
      '<rect x="14" y="4" width="20" height="8" rx="2" fill="#1D4ED8"/>' +
      '<path d="M12 12 h24 a2 2 0 0 1 2 2 v26 a4 4 0 0 1 -4 4 H14 a4 4 0 0 1 -4 -4 V14 a2 2 0 0 1 2 -2 Z" fill="#2563EB"/>' +
      '<rect x="10" y="24" width="28" height="12" fill="#F1ECDE" opacity="0.92"/>' +
      '<line x1="10" y1="24" x2="38" y2="24" stroke="#1D4ED8" stroke-width="1"/>' +
      '<line x1="10" y1="36" x2="38" y2="36" stroke="#1D4ED8" stroke-width="1"/></svg>'
    );
  }

  function escapeHtml(str) {
    const d = document.createElement("div");
    d.textContent = str;
    return d.innerHTML;
  }

  function formatDateLabel(dateStr) {
    const [y, m, d] = dateStr.split("-").map(Number);
    const dt = new Date(y, m - 1, d);
    const isToday = dateStr === todayDateStr();
    const label = dt.toLocaleDateString("es-ES", {
      weekday: "long",
      day: "numeric",
      month: "long",
    });
    return isToday
      ? "Hoy · " + label
      : label.charAt(0).toUpperCase() + label.slice(1);
  }

  function buildDoses(startISO, intervalHours, doseCount) {
    const doses = [];
    const start = new Date(startISO);
    for (let i = 0; i < doseCount; i++) {
      const t = new Date(start.getTime() + i * intervalHours * 60 * 60 * 1000);
      doses.push({
        time:
          t.getFullYear() +
          "-" +
          pad(t.getMonth() + 1) +
          "-" +
          pad(t.getDate()) +
          "T" +
          pad(t.getHours()) +
          ":" +
          pad(t.getMinutes()),
        taken: false,
        fired: false,
      });
    }
    return doses;
  }

  function nextPendingDose(pill) {
    const now = new Date();
    for (const dose of pill.doses) {
      if (!dose.taken && new Date(dose.time) >= now) {
        return dose;
      }
    }
    return null;
  }

  function render() {
    renderMedList();
    renderCalendar();
  }

  function renderMedList() {
    medCountLabel.textContent =
      pills.length + (pills.length === 1 ? " medicamento" : " medicamentos");

    if (pills.length === 0) {
      medListContainer.innerHTML =
        '<div class="empty-state">Todavía no agregaste ningún medicamento.</div>';
      return;
    }

    medListContainer.innerHTML = pills
      .map((pill) => {
        const next = nextPendingDose(pill);
        let nextLabel;
        if (next) {
          const d = new Date(next.time);
          const isToday = d.toDateString() === new Date().toDateString();
          nextLabel =
            '<div class="pill-next"><small>Próxima toma</small>' +
            pad(d.getHours()) +
            ":" +
            pad(d.getMinutes()) +
            (isToday
              ? ""
              : " · " + pad(d.getDate()) + "/" + pad(d.getMonth() + 1)) +
            "</div>";
        } else {
          nextLabel =
            '<div class="pill-next"><small>Tratamiento</small>completado</div>';
        }
        const meta =
          "Cada " +
          pill.intervalHours +
          " h · " +
          pill.doseCount +
          " tomas" +
          (pill.note ? " · " + escapeHtml(pill.note) : "");
        return (
          '<div class="pill-card" data-id="' +
          pill.id +
          '">' +
          bottleSVG() +
          '<div class="pill-info"><div class="pill-name">' +
          escapeHtml(pill.name) +
          '</div><div class="pill-meta">' +
          meta +
          "</div></div>" +
          nextLabel +
          '<button class="remove-btn" data-action="remove-med" data-id="' +
          pill.id +
          '" title="Eliminar medicamento">✕</button>' +
          "</div>"
        );
      })
      .join("");
  }

  function renderCalendar() {
    const now = new Date();
    const grouped = {};
    let totalDoses = 0;

    pills.forEach((pill) => {
      pill.doses.forEach((dose, idx) => {
        const dateStr = dose.time.slice(0, 10);
        if (!grouped[dateStr]) grouped[dateStr] = [];
        grouped[dateStr].push({
          pillId: pill.id,
          pillName: pill.name,
          doseIndex: idx,
          time: dose.time,
          taken: dose.taken,
        });
        totalDoses++;
      });
    });

    doseCountLabel.textContent =
      totalDoses + (totalDoses === 1 ? " toma" : " tomas");

    const dateKeys = Object.keys(grouped).sort();

    if (dateKeys.length === 0) {
      calendarContainer.innerHTML =
        '<div class="empty-state">Cuando agregues un medicamento, aquí vas a ver</div>';
      return;
    }

    calendarContainer.innerHTML = dateKeys
      .map((dateStr) => {
        const items = grouped[dateStr].sort((a, b) =>
          a.time.localeCompare(b.time),
        );
        const isToday = dateStr === todayDateStr();
        const rows = items
          .map((item) => {
            const dt = new Date(item.time);
            const timeLabel = pad(dt.getHours()) + ":" + pad(dt.getMinutes());
            let statusClass, statusText, rowClass;
            if (item.taken) {
              statusClass = "status-taken";
              statusText = "Tomada";
              rowClass = "taken";
            } else if (dt < now) {
              statusClass = "status-missed";
              statusText = "Perdida";
              rowClass = "missed";
            } else {
              statusClass = "status-pending";
              statusText = "Pendiente";
              rowClass = "";
            }
            return (
              '<div class="dose-row ' +
              rowClass +
              '">' +
              '<div class="dose-time">' +
              timeLabel +
              "</div>" +
              '<div class="dose-name">' +
              escapeHtml(item.pillName) +
              "</div>" +
              '<div class="dose-status ' +
              statusClass +
              '">' +
              statusText +
              "</div>" +
              "</div>"
            );
          })
          .join("");
        return (
          '<div class="day-group"><div class="day-label ' +
          (isToday ? "today" : "") +
          '">' +
          formatDateLabel(dateStr) +
          "</div>" +
          rows +
          "</div>"
        );
      })
      .join("");
  }

  medListContainer.addEventListener("click", (e) => {
    const btn = e.target.closest('button[data-action="remove-med"]');
    if (!btn) return;
    const id = btn.getAttribute("data-id");
    pills = pills.filter((p) => p.id !== id);
    if (currentRinging && currentRinging.pillId === id) {
      stopCurrentAlarm();
    }
    savePills();
    render();
  });

  function updatePreview() {
    const intervalHours = parseInt(
      document.getElementById("intervalHours").value,
      10,
    );
    const doseCount = parseInt(document.getElementById("doseCount").value, 10);
    const startDate = document.getElementById("startDate").value;
    const startTime = document.getElementById("startTime").value;

    if (!intervalHours || !doseCount || !startDate || !startTime) {
      previewHint.textContent = "";
      return;
    }
    const totalHours = intervalHours * (doseCount - 1);
    const days = Math.floor(totalHours / 24);
    const lastDose = new Date(startDate + "T" + startTime);
    lastDose.setHours(lastDose.getHours() + totalHours);
    const lastLabel =
      lastDose.toLocaleDateString("es-ES", { day: "numeric", month: "short" }) +
      " a las " +
      pad(lastDose.getHours()) +
      ":" +
      pad(lastDose.getMinutes());
    previewHint.textContent =
      "Se crearán " +
      doseCount +
      " tomas cada " +
      intervalHours +
      " h. La última sería el " +
      lastLabel +
      (days > 0 ? " (tratamiento de ~" + (days + 1) + " días)." : ".");
  }
  ["intervalHours", "doseCount", "startDate", "startTime"].forEach((id) => {
    document.getElementById(id).addEventListener("input", updatePreview);
  });

  document.getElementById("addBtn").addEventListener("click", async () => {
    const nameInput = document.getElementById("pillName");
    const startDateInput = document.getElementById("startDate");
    const startTimeInput = document.getElementById("startTime");
    const intervalInput = document.getElementById("intervalHours");
    const doseCountInput = document.getElementById("doseCount");
    const noteInput = document.getElementById("pillNote");

    const name = nameInput.value.trim();
    const startDate = startDateInput.value;
    const startTime = startTimeInput.value;
    const intervalHours = parseInt(intervalInput.value, 10);
    const doseCount = parseInt(doseCountInput.value, 10);
    const note = noteInput.value.trim();

    const fields = [
      [nameInput, !!name],
      [startDateInput, !!startDate],
      [startTimeInput, !!startTime],
      [intervalInput, intervalHours > 0],
      [doseCountInput, doseCount > 0],
    ];
    let firstInvalid = null;
    fields.forEach(function (pair) {
      const el = pair[0],
        valid = pair[1];
      if (!valid) {
        el.style.outline = "2px solid #C0503C";
        setTimeout(function () {
          el.style.outline = "";
        }, 1200);
        if (!firstInvalid) firstInvalid = el;
      }
    });
    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }

    const startISO = startDate + "T" + startTime;
    const doses = buildDoses(startISO, intervalHours, doseCount);

    pills.push({
      id: uid(),
      name: name,
      note: note,
      intervalHours: intervalHours,
      doseCount: doseCount,
      doses: doses,
    });

    nameInput.value = "";
    noteInput.value = "";
    intervalInput.value = "";
    doseCountInput.value = "";
    startDateInput.value = todayDateStr();
    startTimeInput.value = "";
    previewHint.textContent = "";

    await savePills();
    render();
  });
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js");
  }

  async function mostrarAviso(titulo, cuerpo) {
    try {
      const reg = await navigator.serviceWorker.ready;
      await reg.showNotification(titulo, {
        body: cuerpo,
        vibrate: [300, 100, 300],
      });
    } catch (e) {
      console.error(e);
    }
  }

  function updatePermissionBar() {
    const texto = permissionBar.querySelector("span");
    permissionBar.style.display = "flex";
    const estado =
      "Notification" in window ? Notification.permission : "denied";
    if (estado === "granted") {
      texto.textContent = "✅ Notificaciones activadas";
      permissionBtn.textContent = "Probar";
    } else if (estado === "denied") {
      texto.textContent = "🚫 No disponibles: revisa los permisos";
      permissionBtn.textContent = "Bloqueadas";
      permissionBtn.disabled = true;
    } else {
      texto.textContent = "Activa las notificaciones";
      permissionBtn.textContent = "Activar";
    }
  }

  permissionBtn.addEventListener("click", async () => {
    ensureAudioCtx();
    if (Notification.permission === "default") {
      await Notification.requestPermission();
    }
    updatePermissionBar();
    if (Notification.permission === "granted") {
      beep();
      mostrarAviso("Prueba", "Las notificaciones funcionan");
    }
  });

  function ensureAudioCtx() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      audioCtx = new Ctx();
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume();
    }
    return audioCtx;
  }

  function beep() {
    try {
      const ctx = ensureAudioCtx();
      const now = ctx.currentTime;
      [0, 0.28].forEach(function (offset) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(880, now + offset);
        gain.gain.setValueAtTime(0.0001, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.25, now + offset + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.24);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + 0.26);
      });
    } catch (e) {}
  }

  function startAlarmLoop() {
    if (ringIntervalId) return;
    beep();
    ringIntervalId = setInterval(beep, 1200);
  }
  function stopAlarmLoop() {
    if (ringIntervalId) {
      clearInterval(ringIntervalId);
      ringIntervalId = null;
    }
  }

  if ("Notification" in window && Notification.permission === "granted") {
    mostrarAviso("💊 Hora de tu pastilla", pill.name);
  }

  function stopCurrentAlarm() {
    stopAlarmLoop();
    ringBanner.style.display = "none";
    currentRinging = null;
  }

  ringTakenBtn.addEventListener("click", async () => {
    if (!currentRinging) return;
    const pill = pills.find(function (p) {
      return p.id === currentRinging.pillId;
    });
    if (pill && pill.doses[currentRinging.doseIndex]) {
      pill.doses[currentRinging.doseIndex].taken = true;
    }
    stopCurrentAlarm();
    await savePills();
    render();
  });

  function checkTimes() {
    const ahora = new Date();
    const limite = 10 * 60 * 1000; // 10 minutos
    let changed = false;

    pills.forEach(function (pill) {
      pill.doses.forEach(function (dose, idx) {
        const atraso = ahora - new Date(dose.time);
        if (!dose.fired && !dose.taken && atraso >= 0 && atraso <= limite) {
          dose.fired = true;
          changed = true;
          triggerAlarm(pill, idx);
        }
      });
    });

    if (changed) {
      savePills();
      render();
    }
  }

  setInterval(checkTimes, 5000);
  setInterval(function () {
    renderCalendar();
  }, 60000);

  document.addEventListener(
    "click",
    function () {
      ensureAudioCtx();
    },
    { once: true },
  );

  updatePermissionBar();
  loadPills();
})();
