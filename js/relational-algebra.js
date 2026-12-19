let initialized = false;

const students = [
  { ID: 101, Name: "Aarav", Dept: "CS", Marks: 86 },
  { ID: 102, Name: "Mira", Dept: "CS", Marks: 74 },
  { ID: 103, Name: "Ishaan", Dept: "EC", Marks: 91 },
  { ID: 104, Name: "Sara", Dept: "ME", Marks: 68 },
  { ID: 105, Name: "Kavya", Dept: "EC", Marks: 82 }
];

const courses = [
  { Dept: "CS", CourseName: "Data Structures", Credits: 4 },
  { Dept: "CS", CourseName: "Operating Systems", Credits: 4 },
  { Dept: "EC", CourseName: "Digital Circuits", Credits: 3 },
  { Dept: "ME", CourseName: "Thermodynamics", Credits: 3 }
];

const batchA = [
  { ID: 101, Name: "Aarav", Dept: "CS", Marks: 86 },
  { ID: 102, Name: "Mira", Dept: "CS", Marks: 74 },
  { ID: 103, Name: "Ishaan", Dept: "EC", Marks: 91 }
];

const batchB = [
  { ID: 103, Name: "Ishaan", Dept: "EC", Marks: 91 },
  { ID: 104, Name: "Sara", Dept: "ME", Marks: 68 },
  { ID: 105, Name: "Kavya", Dept: "EC", Marks: 82 }
];

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function renderTable(containerId, rows, columns) {
  const container = document.getElementById(containerId);
  if (!container) return;

  if (!rows.length) {
    container.innerHTML = '<table class="relation-table"><tbody><tr><td>No tuples</td></tr></tbody></table>';
    return;
  }

  const headings = columns.map((column) => `<th>${escapeHtml(column)}</th>`).join("");
  const body = rows.map((row) =>
    `<tr>${columns.map((column) =>
      `<td>${escapeHtml(row[column])}</td>`
    ).join("")}</tr>`
  ).join("");

  container.innerHTML = `<table class="relation-table"><thead><tr>${headings}</tr></thead><tbody>${body}</tbody></table>`;
}

function renderPreloadedRelations() {
  renderTable("students-table", students, ["ID", "Name", "Dept", "Marks"]);
  renderTable("courses-table", courses, ["Dept", "CourseName", "Credits"]);
}

function renderResult(rows, columns) {
  renderTable("ra-result", rows, columns);
  document.getElementById("result-count").textContent = `${rows.length} ${rows.length === 1 ? "tuple" : "tuples"}`;
}

function rowKey(row, columns) {
  return JSON.stringify(columns.map((column) => row[column]));
}

function unionRows(left, right) {
  const unique = new Map();
  [...left, ...right].forEach((row) => {
    const key = rowKey(row, ["ID", "Name", "Dept", "Marks"]);
    if (!unique.has(key)) unique.set(key, { ...row });
  });
  return [...unique.values()];
}

function intersectionRows(left, right) {
  const rightKeys = new Set(right.map((row) => rowKey(row, ["ID", "Name", "Dept", "Marks"])));
  const seen = new Set();
  return left.filter((row) => {
    const key = rowKey(row, ["ID", "Name", "Dept", "Marks"]);
    if (rightKeys.has(key) && !seen.has(key)) {
      seen.add(key);
      return true;
    }
    return false;
  });
}

function naturalJoin(left, right) {
  const joined = [];
  left.forEach((student) => {
    right.filter((course) => course.Dept === student.Dept).forEach((course) => {
      joined.push({
        ID: student.ID,
        Name: student.Name,
        Dept: student.Dept,
        Marks: student.Marks,
        CourseName: course.CourseName,
        Credits: course.Credits
      });
    });
  });
  return joined;
}

function getOperationControls(operation) {
  const controls = document.getElementById("operation-controls");
  if (!controls) return;

  if (operation === "selection") {
    controls.innerHTML = `
      <label>Department
        <select id="selection-dept"><option value="ALL">All departments</option><option value="CS">CS</option><option value="EC">EC</option><option value="ME">ME</option></select>
      </label>
      <label>Minimum marks
        <input id="selection-marks" type="number" min="0" max="100" value="80" style="width:82px">
      </label>`;
  } else if (operation === "projection") {
    controls.innerHTML = `
      <span style="color:var(--muted);font-size:10px">Columns</span>
      <div class="checkbox-group">
        ${["ID", "Name", "Dept", "Marks"].map((column, index) =>
          `<label><input type="checkbox" data-column="${column}" ${index < 3 ? "checked" : ""}>${column}</label>`
        ).join("")}
      </div>`;
  } else if (operation === "union" || operation === "intersection") {
    const label = operation === "union" ? "Batch A ∪ Batch B" : "Batch A ∩ Batch B";
    controls.innerHTML = `<label>Compatible sets <span class="relation-symbol">${label}</span></label>`;
  } else {
    controls.innerHTML = `<label>Join condition <span class="relation-symbol">Students.Dept = Courses.Dept</span></label>`;
  }

  controls.querySelectorAll("input, select").forEach((control) => {
    control.addEventListener("change", () => runOperation(operation));
  });
  runOperation(operation);
}

function runOperation(operation) {
  if (operation === "selection") {
    const dept = document.getElementById("selection-dept")?.value ?? "ALL";
    const marksInput = document.getElementById("selection-marks");
    const marks = Number(marksInput?.value);
    if (!Number.isInteger(marks) || marks < 0 || marks > 100) {
      window.CSLab?.toast("Minimum marks must be a whole number from 0 to 100.", "error");
      return;
    }

    const deptCondition = dept === "ALL";
    const predicate = `${deptCondition ? "" : `Dept = '${dept}'`}${deptCondition ? "" : " AND "}Marks >= ${marks}`;
    const expression = deptCondition
      ? `σ(Marks ≥ ${marks})(Students)`
      : `σ(Dept = '${dept}' ∧ Marks ≥ ${marks})(Students)`;
    const rows = students.filter((row) =>
      (dept === "ALL" || row.Dept === dept) && row.Marks >= marks
    );

    document.getElementById("ra-expression").textContent = expression;
    document.getElementById("ra-explanation").textContent =
      deptCondition
        ? `Filters Students where Marks is at least ${marks}; all matching rows and original columns are retained.`
        : `Filters Students in department ${dept} with Marks at least ${marks}; all matching rows and original columns are retained.`;
    renderResult(rows, ["ID", "Name", "Dept", "Marks"]);
  } else if (operation === "projection") {
    const selected = [...document.querySelectorAll("[data-column]:checked")].map((input) => input.dataset.column);
    if (!selected.length) {
      renderResult([], []);
      document.getElementById("ra-expression").textContent = "π()(Students)";
      document.getElementById("ra-explanation").textContent = "A projection needs at least one column.";
      window.CSLab?.toast("Select at least one column to project.", "error");
      return;
    }

    const expression = `π(${selected.join(", ")})(Students)`;
    const uniqueRows = new Map();
    students.forEach((row) => {
      const projected = Object.fromEntries(selected.map((column) => [column, row[column]]));
      uniqueRows.set(rowKey(projected, selected), projected);
    });
    const rows = [...uniqueRows.values()];
    document.getElementById("ra-expression").textContent = expression;
    document.getElementById("ra-explanation").textContent =
      `Keeps only ${selected.join(", ")} and removes duplicate rows if the selected values are identical.`;
    renderResult(rows, selected);
  } else if (operation === "union") {
    const rows = unionRows(batchA, batchB);
    document.getElementById("ra-expression").textContent = "Batch A ∪ Batch B";
    document.getElementById("ra-explanation").textContent =
      "Combines Batch A and Batch B and retains each identical student tuple only once.";
    renderResult(rows, ["ID", "Name", "Dept", "Marks"]);
  } else if (operation === "intersection") {
    const rows = intersectionRows(batchA, batchB);
    document.getElementById("ra-expression").textContent = "Batch A ∩ Batch B";
    document.getElementById("ra-explanation").textContent =
      "Returns only student tuples that appear in both Batch A and Batch B.";
    renderResult(rows, ["ID", "Name", "Dept", "Marks"]);
  } else {
    const rows = naturalJoin(students, courses);
    document.getElementById("ra-expression").textContent = "Students ⋈ Courses";
    document.getElementById("ra-explanation").textContent =
      "Matches rows using the shared Dept attribute, combining student details with each department's courses.";
    renderResult(rows, ["ID", "Name", "Dept", "Marks", "CourseName", "Credits"]);
  }
}

export function initializeRelationalAlgebra() {
  if (initialized) return;
  initialized = true;

  renderPreloadedRelations();

  document.querySelectorAll(".operation-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".operation-tab").forEach((item) => item.classList.remove("active"));
      tab.classList.add("active");
      getOperationControls(tab.dataset.operation);
    });
  });

  getOperationControls("selection");
}
