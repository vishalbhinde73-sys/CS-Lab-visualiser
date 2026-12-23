let initialized = false;
  let nextProcessNumber = 1;
  const palette = ["#38BDF8", "#A78BFA", "#34D399", "#FBBF24", "#FB7185", "#60A5FA"];

  function escapeHtml(value) {
    return String(value)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  function naturalPidSort(a, b) {
    const ai = Number(String(a.pid).match(/\d+/)?.[0] ?? 0);
    const bi = Number(String(b.pid).match(/\d+/)?.[0] ?? 0);
    return ai - bi || String(a.pid).localeCompare(String(b.pid));
  }

  function getProcesses() {
    return [...document.querySelectorAll("#process-rows tr[data-row]")].map((row) => {
      const pid = row.querySelector("[data-field='pid']").value.trim();
      const arrival = row.querySelector("[data-field='arrival']").value;
      const burst = row.querySelector("[data-field='burst']").value;
      return { pid, arrival: Number(arrival), burst: Number(burst), originalArrival: Number(arrival), originalBurst: Number(burst) };
    });
  }

  function validateProcesses() {
    const rows = [...document.querySelectorAll("#process-rows tr[data-row]")];
    if (!rows.length) {
      window.CSLab?.toast("Add at least one process before running.", "error");
      return null;
    }

    const processes = getProcesses();
    const ids = new Set();
    for (const process of processes) {
      if (!process.pid) {
        window.CSLab?.toast("Every process needs a Process ID.", "error");
        return null;
      }
      if (ids.has(process.pid.toUpperCase())) {
        window.CSLab?.toast(`Duplicate Process ID: ${process.pid}`, "error");
        return null;
      }
      ids.add(process.pid.toUpperCase());
      if (!Number.isInteger(process.arrival) || process.arrival < 0) {
        window.CSLab?.toast(`Arrival time for ${process.pid} must be 0 or greater.`, "error");
        return null;
      }
      if (!Number.isInteger(process.burst) || process.burst < 1) {
        window.CSLab?.toast(`Burst time for ${process.pid} must be at least 1.`, "error");
        return null;
      }
    }
    return processes;
  }

  function addProcess(pid, arrival = 0, burst = 1) {
    const tbody = document.getElementById("process-rows");
    if (!tbody) return;
    const row = document.createElement("tr");
    row.dataset.row = "";
    row.innerHTML = `
      <td><input data-field="pid" value="${escapeHtml(pid)}" aria-label="Process ID"></td>
      <td><input data-field="arrival" type="number" min="0" step="1" value="${arrival}" aria-label="Arrival time"></td>
      <td><input data-field="burst" type="number" min="1" step="1" value="${burst}" aria-label="Burst time"></td>
      <td><button class="remove-row" type="button" aria-label="Remove ${escapeHtml(pid)}">×</button></td>`;
    tbody.appendChild(row);
  }

  function loadSample() {
    const tbody = document.getElementById("process-rows");
    if (!tbody) return;
    tbody.innerHTML = "";
    nextProcessNumber = 1;
    [
      ["P1", 0, 5],
      ["P2", 1, 3],
      ["P3", 2, 8],
      ["P4", 3, 6]
    ].forEach(([pid, arrival, burst]) => addProcess(pid, arrival, burst));
  }

  function clearProcesses() {
    document.getElementById("process-rows").innerHTML =
      '<tr><td class="empty-row" colspan="4">No processes. Add a process to begin.</td></tr>';
    document.getElementById("cpu-output").innerHTML =
      '<div class="empty-state"><span class="empty-icon">⌁</span><h3>Ready when you are</h3><p>Run the visualizer to generate the Gantt chart and process metrics.</p></div>';
  }

  function mergeTimeline(rawTimeline) {
    const timeline = [];
    rawTimeline.forEach((block) => {
      const previous = timeline[timeline.length - 1];
      if (previous && previous.pid === block.pid && previous.end === block.start) {
        previous.end = block.end;
      } else {
        timeline.push({ ...block });
      }
    });
    return timeline;
  }

  function compareReady(a, b) {
    return a.arrival - b.arrival || naturalPidSort(a, b);
  }

  function fcfs(processes) {
    const pending = processes.map((p) => ({ ...p, remaining: p.burst }));
    const timeline = [];
    const logs = [];
    const completed = [];
    let time = 0;

    while (pending.length) {
      pending.sort(compareReady);
      const next = pending.find((p) => p.arrival <= time);
      if (!next) {
        const nextArrival = Math.min(...pending.map((p) => p.arrival));
        timeline.push({ pid: "IDLE", start: time, end: nextArrival });
        logs.push({ time: `${time} → ${nextArrival}`, text: `CPU remains idle until a process arrives at time ${nextArrival}.` });
        time = nextArrival;
        continue;
      }
      const start = time;
      pending.splice(pending.indexOf(next), 1);
      time += next.burst;
      next.ct = time;
      timeline.push({ pid: next.pid, start, end: time });
      logs.push({ time: `${start} → ${time}`, text: `${next.pid} is selected (arrival ${next.arrival}, burst ${next.burst}) and runs to completion.` });
      next.remaining = 0;
      completed.push(next);
    }
    return { processes: completed, timeline, logs };
  }

  function sjf(processes) {
    const remaining = processes.map((p) => ({ ...p, remaining: p.burst }));
    const timeline = [];
    const logs = [];
    let time = 0;
    const completed = [];

    while (completed.length < remaining.length) {
      const ready = remaining.filter((p) => !p.completed && p.arrival <= time);
      if (!ready.length) {
        const nextArrival = Math.min(...remaining.filter((p) => !p.completed).map((p) => p.arrival));
        timeline.push({ pid: "IDLE", start: time, end: nextArrival });
        logs.push({ time: `${time} → ${nextArrival}`, text: `No process is ready; CPU remains idle until time ${nextArrival}.` });
        time = nextArrival;
        continue;
      }

      ready.sort((a, b) => a.burst - b.burst || compareReady(a, b));
      const next = ready[0];
      const start = time;
      time += next.burst;
      next.ct = time;
      next.completed = true;
      completed.push(next);
      timeline.push({ pid: next.pid, start, end: time });
      logs.push({ time: `${start} → ${time}`, text: `${next.pid} has the shortest burst among ready processes (${next.burst}); it runs non-preemptively.` });
    }
    return { processes: completed, timeline, logs };
  }

  function srtf(processes) {
    const remaining = processes.map((p) => ({ ...p, remaining: p.burst }));
    const timeline = [];
    const logs = [];
    let time = 0;
    let completed = 0;

    while (completed < remaining.length) {
      const ready = remaining.filter((p) => p.arrival <= time && p.remaining > 0);
      if (!ready.length) {
        const nextArrival = Math.min(...remaining.filter((p) => p.remaining > 0).map((p) => p.arrival));
        timeline.push({ pid: "IDLE", start: time, end: nextArrival });
        logs.push({ time: `${time} → ${nextArrival}`, text: `No process is ready; CPU remains idle until time ${nextArrival}.` });
        time = nextArrival;
        continue;
      }

      ready.sort((a, b) => a.remaining - b.remaining || compareReady(a, b));
      const next = ready[0];
      const before = time;
      next.remaining -= 1;
      time += 1;
      timeline.push({ pid: next.pid, start: before, end: time });
      logs.push({ time: `${before} → ${time}`, text: `${next.pid} has the shortest remaining time (${next.remaining + 1} → ${next.remaining}).` });
      if (next.remaining === 0) {
        next.ct = time;
        completed += 1;
      }
    }

    return {
      processes: remaining,
      timeline: mergeTimeline(timeline),
      logs
    };
  }

  function roundRobin(processes, quantum) {
    const remaining = processes.map((p) => ({ ...p, remaining: p.burst }));
    const timeline = [];
    const logs = [];
    const queue = [];
    let time = 0;

    while (remaining.some((p) => p.remaining > 0)) {
      remaining.filter((p) => p.arrival <= time && p.remaining > 0 && !p.queued && !p.running)
        .sort(compareReady)
        .forEach((p) => {
          p.queued = true;
          queue.push(p);
        });

      if (!queue.length) {
        const nextArrival = Math.min(...remaining.filter((p) => p.remaining > 0).map((p) => p.arrival));
        timeline.push({ pid: "IDLE", start: time, end: nextArrival });
        logs.push({ time: `${time} → ${nextArrival}`, text: `No process is ready; CPU remains idle until time ${nextArrival}.` });
        time = nextArrival;
        continue;
      }

      const next = queue.shift();
      next.queued = false;
      next.running = true;
      const start = time;
      const runLength = Math.min(quantum, next.remaining);
      const end = start + runLength;
      timeline.push({ pid: next.pid, start, end });
      logs.push({ time: `${start} → ${end}`, text: `${next.pid} gets a quantum of ${runLength} (remaining ${next.remaining} → ${Math.max(0, next.remaining - runLength)}).` });

      next.remaining -= runLength;
      time = end;
      remaining.filter((p) => p.arrival <= time && p.remaining > 0 && !p.queued && !p.running && p !== next)
        .sort(compareReady)
        .forEach((p) => {
          p.queued = true;
          queue.push(p);
        });
      next.running = false;
      if (next.remaining > 0) {
        next.queued = true;
        queue.push(next);
      } else {
        next.ct = time;
      }
    }

    return { processes: remaining, timeline: mergeTimeline(timeline), logs };
  }

  function calculateMetrics(processes) {
    return processes.map((process) => {
      const tat = process.ct - process.arrival;
      const wt = tat - process.burst;
      return { ...process, ct: process.ct, tat, wt };
    });
  }

  function renderCpuOutput(result) {
    const metrics = calculateMetrics(result.processes);
    const metricsByPid = new Map(metrics.map((item) => [item.pid, item]));
    const avgTat = metrics.reduce((sum, item) => sum + item.tat, 0) / metrics.length;
    const avgWt = metrics.reduce((sum, item) => sum + item.wt, 0) / metrics.length;
    const totalBurst = metrics.reduce((sum, item) => sum + item.burst, 0);
    const firstStart = Math.min(...result.timeline.map((item) => item.start));
    const finalEnd = Math.max(...result.timeline.map((item) => item.end));
    const utilization = ((totalBurst / (finalEnd - firstStart || 1)) * 100).toFixed(1);

    const pidColors = new Map();
    let colorIndex = 0;
    result.processes.forEach((process) => {
      if (!pidColors.has(process.pid)) {
        pidColors.set(process.pid, palette[colorIndex++ % palette.length]);
      }
    });

    const gantt = result.timeline.map((block) => {
      const metric = metricsByPid.get(block.pid);
      const width = Math.max(46, (block.end - block.start) * 38);
      const tooltip = block.pid === "IDLE"
        ? `IDLE | ${block.start}–${block.end}`
        : `${block.pid} | ${block.start}–${block.end} | AT ${metric.arrival} | BT ${metric.burst} | CT ${metric.ct} | TAT ${metric.tat} | WT ${metric.wt}`;
      return `<div class="gantt-item gantt-tooltip${block.pid === "IDLE" ? " idle" : ""}" data-tooltip="${escapeHtml(tooltip)}" style="width:${width}px;background:${block.pid === "IDLE" ? "" : pidColors.get(block.pid)}">${escapeHtml(block.pid)}<small>${block.start}–${block.end}</small></div>`;
    }).join("");

    const ganttLabels = result.timeline.map((block) => {
      const width = Math.max(46, (block.end - block.start) * 38);
      return `<div class="gantt-time" style="width:${width}px">${block.end}</div>`;
    }).join("");

    const metricRows = metrics.map((item) => `
      <tr>
        <td class="pid-cell">${escapeHtml(item.pid)}</td>
        <td>${item.arrival}</td><td>${item.burst}</td><td>${item.ct}</td>
        <td>${item.tat}</td><td>${item.wt}</td>
      </tr>`).join("");

    const logRows = result.logs.map((log) => `
      <li><span class="trace-time">${escapeHtml(log.time)}</span><span>${escapeHtml(log.text)}</span></li>`).join("");

    document.getElementById("cpu-output").innerHTML = `
      <h3 class="output-subheading">Gantt Chart</h3>
      <div class="gantt-wrap">
        <div class="gantt-track">${gantt}</div>
        <div class="gantt-time-row"><div class="gantt-time" style="width:46px">${result.timeline[0]?.start ?? 0}</div>${ganttLabels}</div>
      </div>
      <div class="metric-strip">
        <div class="metric-card"><span>Average TAT</span><strong>${avgTat.toFixed(2)}</strong></div>
        <div class="metric-card"><span>Average WT</span><strong>${avgWt.toFixed(2)}</strong></div>
        <div class="metric-card"><span>CPU Utilization</span><strong class="good">${utilization}%</strong></div>
      </div>
      <h3 class="output-subheading">Process Metrics</h3>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Process</th><th>AT</th><th>BT</th><th>CT</th><th>TAT</th><th>WT</th></tr></thead>
          <tbody>${metricRows}</tbody>
        </table>
      </div>
      <h3 class="output-subheading">Step-by-Step Execution Log</h3>
      <ol class="trace-log">${logRows}</ol>`;
  }

  function runCpuVisualizer(notify = true) {
    const processes = validateProcesses();
    if (!processes) return;

    const algorithm = document.querySelector(".algorithm-tab.active")?.dataset.algorithm;
    let result;
    if (algorithm === "fcfs") {
      result = fcfs(processes);
    } else if (algorithm === "sjf") {
      result = sjf(processes);
    } else if (algorithm === "srtf") {
      result = srtf(processes);
    } else {
      const quantumInput = document.getElementById("time-quantum");
      const quantum = Number(quantumInput.value);
      if (!Number.isInteger(quantum) || quantum < 1) {
        window.CSLab?.toast("Time quantum must be an integer of at least 1.", "error");
        return;
      }
      result = roundRobin(processes, quantum);
    }

    renderCpuOutput(result);
    if (notify) window.CSLab?.toast("CPU schedule generated.");
  }

  export function initializeCpuScheduling() {
    if (initialized) return;
    initialized = true;

    const quantumField = document.getElementById("quantum-field");
    document.querySelectorAll(".algorithm-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        document.querySelectorAll(".algorithm-tab").forEach((item) => {
          const active = item === tab;
          item.classList.toggle("active", active);
          item.setAttribute("aria-pressed", String(active));
        });
        quantumField.hidden = tab.dataset.algorithm !== "rr";
      });
    });

    document.getElementById("add-process")?.addEventListener("click", () => {
      const emptyRow = document.querySelector("#process-rows .empty-row");
      if (emptyRow) emptyRow.closest("tr").remove();
      nextProcessNumber = document.querySelectorAll("#process-rows tr[data-row]").length + 1;
      addProcess(`P${nextProcessNumber}`, 0, 1);
    });

    document.getElementById("process-rows")?.addEventListener("click", (event) => {
      const button = event.target.closest(".remove-row");
      if (!button) return;
      button.closest("tr").remove();
    });

    document.getElementById("cpu-sample")?.addEventListener("click", () => {
      loadSample();
      window.CSLab?.toast("Sample processes loaded.");
    });
    document.getElementById("cpu-clear")?.addEventListener("click", clearProcesses);
    document.getElementById("cpu-run")?.addEventListener("click", runCpuVisualizer);

    loadSample();
    quantumField.hidden = false;
    runCpuVisualizer(false);
  }
