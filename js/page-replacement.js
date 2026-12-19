let initialized = false;

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function parseReferenceString(input) {
  const text = input.trim();
  if (!text) throw new Error("Enter a reference string before running.");

  const parts = text.split(/[\s,]+/).filter(Boolean);
  if (!parts.length || parts.some((part) => !/^\d+$/.test(part))) {
    throw new Error("Reference string must contain only integers separated by commas or spaces.");
  }

  const pages = parts.map(Number);
  if (pages.some((page) => page < 0)) {
    throw new Error("Page numbers cannot be negative.");
  }
  return pages;
}

function validateFrames(input) {
  const frames = Number(input);
  if (!Number.isInteger(frames) || frames < 1 || frames > 7) {
    throw new Error("Frame count must be a whole number from 1 to 7.");
  }
  return frames;
}

function runPageReplacement(pages, frameCount, algorithm) {
  const memory = [];
  const fifoQueue = [];
  const lastUsed = new Map();
  const trace = [];
  const logs = [];
  let faults = 0;
  let hits = 0;

  pages.forEach((page, step) => {
    const found = memory.includes(page);

    if (found) {
      hits += 1;
      if (algorithm === "lru") lastUsed.set(page, step);
      trace.push({
        page,
        frames: [...memory],
        status: "HIT",
        evicted: null
      });
      logs.push({
        step: step + 1,
        text: `Reference ${page}: HIT. ${page} is already in memory; no replacement is needed.`
      });
      return;
    }

    faults += 1;
    let evicted = null;

    if (memory.length < frameCount) {
      memory.push(page);
      if (algorithm === "fifo") fifoQueue.push(page);
      if (algorithm === "lru") lastUsed.set(page, step);
      trace.push({ page, frames: [...memory], status: "FAULT", evicted: null });
      logs.push({
        step: step + 1,
        text: `Reference ${page}: FAULT. Memory has free space, so ${page} is inserted in frame ${memory.length}.`
      });
      return;
    }

    if (algorithm === "fifo") {
      evicted = fifoQueue.shift();
      const index = memory.indexOf(evicted);
      memory[index] = page;
      fifoQueue.push(page);
    } else if (algorithm === "lru") {
      evicted = memory.reduce((leastUsed, candidate) =>
        (lastUsed.get(candidate) ?? -1) < (lastUsed.get(leastUsed) ?? -1)
          ? candidate
          : leastUsed
      );
      const index = memory.indexOf(evicted);
      memory[index] = page;
      lastUsed.set(page, step);
    } else {
      const futureIndex = new Map();
      memory.forEach((candidate) => {
        const nextPosition = pages.indexOf(candidate, step + 1);
        futureIndex.set(candidate, nextPosition === -1 ? Infinity : nextPosition);
      });
      evicted = memory.reduce((farthest, candidate) =>
        futureIndex.get(candidate) > futureIndex.get(farthest) ? candidate : farthest
      );
      const index = memory.indexOf(evicted);
      memory[index] = page;
    }

    trace.push({ page, frames: [...memory], status: "FAULT", evicted });
    let reason = "it arrived earliest";
    if (algorithm === "lru") reason = "it was used least recently";
    if (algorithm === "optimal") reason = "it is not used again soonest";
    logs.push({
      step: step + 1,
      text: `Reference ${page}: FAULT. ${evicted} is evicted because ${reason} under ${algorithm === "fifo" ? "FIFO" : algorithm === "lru" ? "LRU" : "Optimal"} policy.`
    });
  });

  return {
    trace,
    logs,
    faults,
    hits,
    total: pages.length
  };
}

function renderPageOutput(result, frameCount) {
  const faultRatio = result.total ? (result.faults / result.total) * 100 : 0;
  const hitRatio = result.total ? (result.hits / result.total) * 100 : 0;

  const columns = result.trace.map((entry, index) => {
    const cells = Array.from({ length: frameCount }, (_, frameIndex) => {
      const page = entry.frames[frameIndex];
      return `<div class="frame-cell${page === undefined ? " empty" : ""}">${page === undefined ? "—" : escapeHtml(page)}</div>`;
    }).join("");

    return `
      <div class="frame-column" style="--frame-count:${frameCount}">
        <div class="frame-page">${escapeHtml(entry.page)}</div>
        ${cells}
        <div class="frame-status ${entry.status.toLowerCase()}">${entry.status}</div>
      </div>`;
  }).join("");

  const logRows = result.logs.map((entry) => `
    <li><span class="trace-time">STEP ${String(entry.step).padStart(2, "0")}</span><span>${escapeHtml(entry.text)}</span></li>
  `).join("");

  document.getElementById("page-output").innerHTML = `
    <div class="metric-strip">
      <div class="metric-card"><span>Total Page Faults</span><strong style="color:var(--danger)">${result.faults}</strong></div>
      <div class="metric-card"><span>Total Page Hits</span><strong style="color:var(--success)">${result.hits}</strong></div>
      <div class="metric-card"><span>Hit / Fault Ratio</span><strong>${hitRatio.toFixed(1)}% / ${faultRatio.toFixed(1)}%</strong></div>
    </div>
    <h3 class="output-subheading">Frame Trace</h3>
    <div class="page-trace">
      <div class="frame-grid" style="--frame-count:${frameCount};grid-auto-columns:minmax(48px,54px)">
        ${columns}
      </div>
    </div>
    <div class="page-legend">
      <span><i class="legend-dot"></i> HIT = ${result.hits}</span>
      <span><i class="legend-dot fault"></i> FAULT = ${result.faults}</span>
      <span>Hit Ratio ${hitRatio.toFixed(1)}%</span>
      <span>Fault Ratio ${faultRatio.toFixed(1)}%</span>
    </div>
    <h3 class="output-subheading">Replacement Log</h3>
    <ol class="trace-log">${logRows}</ol>`;
}

function loadSample() {
  document.getElementById("reference-string").value = "7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 0, 3, 2";
  document.getElementById("frame-count").value = "3";
  document.getElementById("page-algorithm").value = "fifo";
}

function clearPageInput() {
  document.getElementById("reference-string").value = "";
  document.getElementById("frame-count").value = "3";
  document.getElementById("page-output").innerHTML =
    '<div class="empty-state"><span class="empty-icon">▦</span><h3>Memory is waiting</h3><p>Run the visualizer to see page hits, faults, and replacement decisions.</p></div>';
}

function runVisualizer() {
  try {
    const pages = parseReferenceString(document.getElementById("reference-string").value);
    const frameCount = validateFrames(document.getElementById("frame-count").value);
    const algorithm = document.getElementById("page-algorithm").value;
    const result = runPageReplacement(pages, frameCount, algorithm);
    renderPageOutput(result, frameCount);
    window.CSLab?.toast("Page replacement trace generated.");
  } catch (error) {
    window.CSLab?.toast(error.message, "error");
  }
}

export function initializePageReplacement() {
  if (initialized) return;
  initialized = true;

  document.getElementById("page-sample")?.addEventListener("click", () => {
    loadSample();
    window.CSLab?.toast("Sample reference string loaded.");
  });
  document.getElementById("page-clear")?.addEventListener("click", clearPageInput);
  document.getElementById("page-run")?.addEventListener("click", runVisualizer);
}
