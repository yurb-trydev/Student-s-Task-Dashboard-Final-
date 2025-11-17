/* ----------------------------
  Core data: courses object and helpers
---------------------------- */

let courses = {};
let activeCourseId = null;
let currentAddColumn = null;
let selectedTaskId = null;

// Removed: touchTimeout, touchStartX, touchStartY, isDraggingMobile, mobileDragEl
const TASK_STATUSES = ["todo", "progress", "done"]; // Added for easy column referencing

function uid(prefix = "id") {
  return (
    prefix +
    "_" +
    Date.now().toString(36) +
    Math.random().toString(36).slice(2, 6)
  );
}

/* ----------------------------
  THEMES and BACKGROUND
---------------------------- */
const themes = {
  default: ["#ffffffaf", "#bdbdbdff", "#e5e7eb"],
  blackout: ["#000000", "#3d3d3dff", "#a5a9acff"],
  dreams: ["#a5b4fc", "#93c5fd", "#fde68a"],
  mint: ["#bbf7d0", "#99f6e4", "#bef264"],
  peach: ["#fed7aa", "#fecaca", "#fcd34d"],
  lavender: ["#e9d5ff", "#c4b5fd", "#fbcfe8"],
  sky: ["#bae6fd", "#a5f3fc", "#fef9c3"],
  rose: ["#fecdd3", "#fda4af", "#f9a8d4"],
  sand: ["#fde68a", "#fcd34d", "#fef3c7"],
  nocturne: ["#4b5563", "#6d28d9", "#fca5a5"],
  onyx: ["#1f2937", "#475569", "#94a3b8"],
  twilight: ["#374151", "#14b8a6", "#fcd34d"],
  velve: ["#581c87", "#be185d", "#f0abf2"],
  obsidian: ["#270b3c", "#0891b2", "#99f6e4"],
  crypt: ["#040303ff", "#52525b", "#a78bfa"],
  ocean: ["#1e3a8a", "#06b6d4", "#a5f3fc"],
  sunset: ["#f97316", "#ef4444", "#fb923c"],
  forest: ["#064e3b", "#34d399", "#d9f99d"],
  goldrush: ["#d97706", "#fde047", "#fef3c7"],
  magenta: ["#db2777", "#a855f7", "#fbcfe8"],
};

function applyTheme(themeName) {
  const root = document.documentElement;
  const themeKey = themes[themeName] ? themeName : "default";
  const [primary, secondary, accent] = themes[themeKey];

  root.style.setProperty("--primary", primary);
  root.style.setProperty("--secondary", secondary);
  root.style.setProperty("--accent", accent);

  const newGradient = `linear-gradient(135deg, ${primary}, ${secondary})`;
  root.style.setProperty("--bg-color", newGradient);

  const isLight = themeName === "default"; // Add other light themes here
  if (isLight) {
    document.body.classList.add("light-theme-contrast");
  } else {
    document.body.classList.remove("light-theme-contrast");
  }
}

// --- FIREBASE: SIGN-IN, LOAD, AND SAVE LOGIC ---

/**
 * Saves the user's currently active theme preference to the database.
 */
function saveTheme(themeName) {
  const user = auth.currentUser;
  if (user) {
    db.ref("users/" + user.uid)
      .update({ theme: themeName })
      .then(() => console.log("Theme saved:", themeName))
      .catch((error) => console.error("Theme save error:", error));
  }
}

function loadTheme(userId) {
  db.ref("users/" + userId + "/theme")
    .once("value")
    .then((snapshot) => {
      const savedTheme = snapshot.val() || "default";
      applyTheme(savedTheme);
    })
    .catch(() => applyTheme("default"));
}

/**
 * Loads user's courses safely.
 */
function loadCoursesFromDatabase(userId) {
  db.ref("users/" + userId + "/courses")
    .once("value")
    .then((snapshot) => {
      const loadedData = snapshot.val();

      if (loadedData) {
        courses = loadedData;
        console.log("Courses loaded.");

        // SANITIZATION FIX
        Object.keys(courses).forEach((id) => {
          const course = courses[id];
          if (!course.tasks || typeof course.tasks !== "object") {
            course.tasks = { todo: [], progress: [], done: [] };
          } else {
            TASK_STATUSES.forEach((status) => {
              if (!Array.isArray(course.tasks[status])) {
                course.tasks[status] = [];
              }
            });
          }
        });

        const ids = Object.keys(courses);
        activeCourseId = ids.length ? ids[0] : null;
      } else {
        initializeSampleCourse();
        activeCourseId = Object.keys(courses)[0];
      }

      renderCourseButtons();
      document.getElementById("main-menu").style.display = "block";
    })
    .catch((error) => {
      console.error("Courses load error:", error);
      initializeSampleCourse();
      renderCourseButtons();
      document.getElementById("main-menu").style.display = "block";
    });
}

function initializeSampleCourse() {
  if (Object.keys(courses).length === 0) {
    const sampleId = uid("course");
    courses[sampleId] = {
      name: "Course Sample",
      tasks: { todo: [], progress: [], done: [] },
    };
    console.log("Sample course generated.");
  }
}

function saveCoursesToDatabase() {
  const user = auth.currentUser;
  if (user) {
    db.ref("users/" + user.uid + "/courses")
      .set(courses)
      .then(() => console.log("Courses saved."))
      .catch((err) => console.error("Save error:", err));
  }
}

function signInWithGoogle() {
  const provider = new firebase.auth.GoogleAuthProvider();
  auth
    .signInWithPopup(provider)
    .then((result) => console.log("Signed in:", result.user.displayName))
    .catch((err) => console.error("Sign-in error:", err));
}

function initializeThemeSelector() {
  const toggle = document.getElementById("theme-dropdown-toggle");
  const drop = document.getElementById("theme-swatch-dropdown");

  toggle.addEventListener("click", () => drop.classList.toggle("hidden"));

  document.querySelectorAll(".theme-swatch").forEach((s) => {
    s.addEventListener("click", (e) => {
      const t = e.target.getAttribute("data-theme");
      applyTheme(t);
      saveTheme(t);
      drop.classList.add("hidden");
    });
  });
}

function setupAuthStateListener() {
  auth.onAuthStateChanged(handleUserStatus);
}

document.addEventListener("DOMContentLoaded", () => {
  initializeThemeSelector();
  setupAuthStateListener();
});

function handleAuthClick() {
  if (auth.currentUser) auth.signOut();
  else signInWithGoogle();
}

function updateAuthButtonUI(isLoggedIn) {
  const btn = document.getElementById("google-auth-button");
  const label = document.getElementById("auth-status-text");

  if (isLoggedIn) {
    const photo = auth.currentUser.photoURL;
    btn.innerHTML = photo
      ? `<img src="${photo}" style="width:100%;height:100%;border-radius:50%;object-fit:cover;">`
      : '<i class="fas fa-user-circle"></i>';
    label.textContent = "click to log-out ->";
  } else {
    btn.innerHTML = '<i class="fas fa-sign-in-alt"></i>';
    label.textContent = "click to log-in ->";
  }
}

function handleUserStatus(user) {
  if (user) {
    updateAuthButtonUI(true);
    loadTheme(user.uid);
    loadCoursesFromDatabase(user.uid);

    // Load saved background
    db.ref("users/" + user.uid + "/background")
      .once("value")
      .then((snapshot) => {
        const bg = snapshot.val();
        if (bg) {
          document.body.style.backgroundImage = `url(${bg})`;
          document.body.style.backgroundSize = "cover";
          document.body.style.backgroundPosition = "center";
        }
      })
      .catch((err) => console.error("Failed to load background:", err));
  } else {
    updateAuthButtonUI(false);
    courses = {};
    initializeSampleCourse();
    applyTheme("default");
    renderCourseButtons();
    document.getElementById("main-menu").style.display = "block";
    document.body.style.backgroundImage = "";
  }
}

function handleBgUpload(e) {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function (ev) {
    const bgUrl = ev.target.result; // ✅ define this
    document.body.style.backgroundImage = `url(${bgUrl})`;
    document.body.style.backgroundSize = "cover";
    document.body.style.backgroundPosition = "center";

    const user = auth.currentUser;
    if (user) {
      db.ref("users/" + user.uid)
        .update({ background: bgUrl }) // ✅ use bgUrl
        .then(() => console.log("Background saved"))
        .catch((err) => console.error("Failed to save background:", err));
    }
  };
  reader.readAsDataURL(file);
}

function removeBg() {
  document.body.style.backgroundImage = "";
  const user = auth.currentUser;
  if (user) {
    db.ref("users/" + user.uid + "/background")
      .remove()
      .then(() => console.log("Background removed"))
      .catch((err) => console.error("Failed to remove background:", err));
  }
}

/* ----------------------------
  Course management UI
---------------------------- */
function renderCourseButtons() {
  const container = document.getElementById("course-buttons");
  container.innerHTML = "";

  Object.keys(courses).forEach((id) => {
    const card = document.createElement("div");
    card.className = "course-card";
    const btn = document.createElement("button");
    btn.textContent = courses[id].name;
    btn.onclick = () => openBoard(id);
    card.appendChild(btn);

    const rename = document.createElement("button");
    rename.textContent = "✏️";
    rename.title = "Rename";
    rename.onclick = (ev) => {
      ev.stopPropagation();
      promptRenameSpecific(id);
    };
    card.appendChild(rename);

    const del = document.createElement("button");
    del.textContent = "🗑️";
    del.title = "Delete";
    del.onclick = (ev) => {
      ev.stopPropagation();
      promptDeleteSpecific(id);
    };
    card.appendChild(del);

    container.appendChild(card);
  });
}

function addCourse() {
  const name = prompt("Enter course name:");
  if (!name) return;
  const id = uid("course");
  courses[id] = { name, tasks: { todo: [], progress: [], done: [] } };
  renderCourseButtons();
  saveCoursesToDatabase();
}

function promptRenameSpecific(id) {
  const newName = prompt("Enter new name:", courses[id].name);
  if (newName) {
    courses[id].name = newName;
    renderCourseButtons();
    const board = document.getElementById(id);
    if (board) board.querySelector("h2").textContent = `${newName} Task Board`;
    saveCoursesToDatabase();
  }
}

function promptDeleteSpecific(id) {
  if (confirm(`Delete course "${courses[id].name}" and its board?`)) {
    const board = document.getElementById(id);
    if (board) board.remove();
    delete courses[id];
    renderCourseButtons();
    if (activeCourseId === id) goBackToMain();
    saveCoursesToDatabase();
  }
}

/* ----------------------------
  Open board (full-page view)
---------------------------- */
function openBoard(courseId) {
  activeCourseId = courseId;
  document.getElementById("main-menu").style.display = "none";

  let board = document.getElementById(courseId);
  if (!board) {
    board = document.createElement("div");
    board.id = courseId;
    board.className = "kanban-board";
    board.innerHTML = `
      <div class="board-top">
        <div style="display:flex;align-items:center;gap:10px;">
          <button class="back-btn" onclick="goBackToMain()">← Back</button>
          <h2 style="margin:0; padding-right: 10px; color:#FFFFFF">${escapeHtml(
      courses[courseId].name
    )} Task Board</h2>
        </div>
        <div class="board-actions">
          <button class="control-btn" onclick="openAddPopup('${courseId}_todo')">+ Add Task</button>
         
        </div>
      </div>
      <div class="kanban">
        <div class="column" id="${courseId}_todo"     data-course="${courseId}" 
 ondragover="allowDrop(event)" ondrop="drop(event,'${courseId}_todo')">
          <h3>To-do</h3>
        </div>
        <div class="column" id="${courseId}_progress"      data-course="${courseId}" 
 ondragover="allowDrop(event)" ondrop="drop(event,'${courseId}_progress')">
          <h3>In Progress</h3>
        </div>
        <div class="column" id="${courseId}_done"      data-course="${courseId}" 
 ondragover="allowDrop(event)" ondrop="drop(event,'${courseId}_done')">
          <h3>Done</h3>
        </div>
      </div>
    `;
    document.body.appendChild(board);
  }
  console.log("Tasks to render for course:", courseId, courses[courseId].tasks);

  renderTasks(courseId);

  document
    .querySelectorAll(".kanban-board")
    .forEach((b) => (b.style.display = "none"));
  board.style.display = "block";
}

// Function to render tasks from the data structure
function renderTasks(courseId) {
  const courseData = courses[courseId];
  if (!courseData || !courseData.tasks) return;

  TASK_STATUSES.forEach((status) => {
    const columnEl = document.getElementById(`${courseId}_${status}`);
    if (!columnEl) return;

    while (columnEl.children.length > 1) {
      columnEl.removeChild(columnEl.lastChild);
    }

    const tasksArray = Array.isArray(courseData.tasks[status])
      ? courseData.tasks[status]
      : [];

    tasksArray.forEach((taskData) => {
      const taskEl = createTaskElement(taskData);
      columnEl.appendChild(taskEl);
    });
  });
}

/* ----------------------------
  Create a task element (desktop drag & edit)
---------------------------- */
function createTaskElement(taskData) {
  const taskEl = document.createElement("div");
  taskEl.className = "task";
  taskEl.id = taskData.id; // unique id is required
  taskEl.dataset.name = taskData.name;
  taskEl.dataset.priority = taskData.priority;
  taskEl.dataset.type = taskData.type;
  taskEl.dataset.given = taskData.given;
  taskEl.dataset.deadline = taskData.deadline;
  taskEl.dataset.notes = taskData.notes;

  // --- Drag handle ---
  const dragHandle = document.createElement("div");
  dragHandle.className = "task-handle";
  dragHandle.innerHTML = "⋮ ⋮ ⋮";
  dragHandle.draggable = true;

  dragHandle.addEventListener("dragstart", dragStart);
  dragHandle.addEventListener("dragend", dragEnd);

  taskEl.appendChild(dragHandle);

  // --- Task content ---
  const content = document.createElement("div");
  content.className = "task-content";
  content.innerHTML = `
    <b>${escapeHtml(taskData.name)}</b><br>
    <small>
      <span class="priority ${taskData.priority.toLowerCase()}">
        ${escapeHtml(taskData.priority)}
      </span>
      &nbsp;• ${escapeHtml(taskData.type)}
      <br>• Given ${escapeHtml(taskData.given || "N/A")}
      • Due ${escapeHtml(formatDateTime(taskData.deadline))}
    </small>
  `;
  taskEl.appendChild(content);

  // --- Edit button ---
  const editButton = document.createElement("button");
  editButton.className = "task-edit-btn";
  editButton.innerHTML = "✏️";
  editButton.title = "Edit Task";

  editButton.addEventListener("click", (e) => {
    e.stopPropagation(); // prevent taskEl click
    openViewPopup(taskEl.id);
  });

  taskEl.appendChild(editButton);

  // --- Click task to view (except handle/edit button) ---
  taskEl.addEventListener("click", (e) => {
    if (
      e.target.closest(".task-edit-btn") ||
      e.target.classList.contains("task-handle") ||
      e.currentTarget.classList.contains("dragging")
    )
      return;

    openViewPopup(taskEl.id);
  });

  return taskEl;
}

/* Back to main */
function goBackToMain() {
  document
    .querySelectorAll(".kanban-board")
    .forEach((b) => (b.style.display = "none"));
  document.getElementById("main-menu").style.display = "block";
  activeCourseId = null;
}

/* ----------------------------
  Add Task flow
---------------------------- */
function openAddPopup(columnFullId) {
  currentAddColumn = columnFullId;
  document.getElementById("input-task-name").value = "";
  document.getElementById("input-task-type").value = "Individual";
  document.getElementById("input-priority").value = "Medium";
  document.getElementById("input-date-given").value = "";
  document.getElementById("input-deadline").value = "";
  document.getElementById("input-notes").value = "";
  document.getElementById("addTaskOverlay").classList.remove("hidden");
}

function closeAddPopup() {
  document.getElementById("addTaskOverlay").classList.add("hidden");
}

function confirmAddTask() {
  const name = document.getElementById("input-task-name").value.trim();
  if (!name) {
    alert("Task name required");
    closeAddPopup();
    return;
  }

  const courseId = currentAddColumn.split("_").slice(0, -1).join("_");
  const column = currentAddColumn.split("_").pop();

  const taskData = {
    id: uid("task"),
    name: name,
    type: document.getElementById("input-task-type").value,
    priority: document.getElementById("input-priority").value,
    given: document.getElementById("input-date-given").value,
    deadline: document.getElementById("input-deadline").value,
    notes: document.getElementById("input-notes").value,
  };

  if (courses[courseId] && courses[courseId].tasks[column]) {
    courses[courseId].tasks[column].push(taskData);
  } else {
    alert("Error: Course or column not found in data structure.");
    closeAddPopup();
    return;
  }

  const taskEl = createTaskElement(taskData);
  const col = document.getElementById(currentAddColumn);
  col.appendChild(taskEl);

  saveCoursesToDatabase();
  closeAddPopup();
}

/* ----------------------------
  View/Edit task popup
---------------------------- */
function openViewPopup(taskId) {
  const taskEl = document.getElementById(taskId);
  if (!taskEl) {
    console.warn("Task element not found for ID:", taskId);
    return;
  }

  selectedTaskId = taskId;

  // Make sure the overlay exists
  const overlay = document.getElementById("viewTaskOverlay");
  if (!overlay) {
    console.error("viewTaskOverlay element not found in DOM!");
    return;
  }

  // Populate input fields
  document.getElementById("edit-task-name").value = taskEl.dataset.name || "";
  document.getElementById("edit-priority").value =
    taskEl.dataset.priority || "Medium";
  document.getElementById("edit-task-type").value =
    taskEl.dataset.type || "Individual";
  document.getElementById("edit-date-given").value = taskEl.dataset.given || "";
  document.getElementById("edit-deadline").value =
    taskEl.dataset.deadline || "";
  document.getElementById("edit-notes").value = taskEl.dataset.notes || "";

  // Show overlay
  overlay.classList.remove("hidden");
}

// ⚠️ Close function
function closeViewPopup() {
  document.getElementById("viewTaskOverlay").classList.add("hidden");
  selectedTaskId = null;
}

function saveTaskEdits() {
  if (!selectedTaskId) return;
  const el = document.getElementById(selectedTaskId);
  if (!el) return;

  try {
    const name = document.getElementById("edit-task-name").value.trim();
    if (!name) {
      alert("Task name required");
      return;
    }

    el.dataset.name = name;
    el.dataset.priority = document.getElementById("edit-priority").value;
    el.dataset.type = document.getElementById("edit-task-type").value;
    el.dataset.given = document.getElementById("edit-date-given").value;
    el.dataset.deadline = document.getElementById("edit-deadline").value;
    el.dataset.notes = document.getElementById("edit-notes").value;

    const contentEl = el.querySelector(".task-content");
    if (contentEl) {
      contentEl.innerHTML = `
        <b>${escapeHtml(el.dataset.name)}</b><br>
        <small>
          <span class="priority ${el.dataset.priority.toLowerCase()}">
            ${escapeHtml(el.dataset.priority)}
          </span>
          &nbsp;• ${escapeHtml(el.dataset.type)}
          <br>• Given ${escapeHtml(el.dataset.given || "N/A")}
          • Due ${escapeHtml(formatDateTime(el.dataset.deadline))}
        </small>`;
    }

    // Update course data
    if (activeCourseId && courses[activeCourseId]) {
      for (const status of TASK_STATUSES) {
        const taskIndex = courses[activeCourseId].tasks[status].findIndex(
          (t) => t.id === selectedTaskId
        );
        if (taskIndex > -1) {
          const taskData = courses[activeCourseId].tasks[status][taskIndex];
          taskData.name = el.dataset.name;
          taskData.priority = el.dataset.priority;
          taskData.type = el.dataset.type;
          taskData.given = el.dataset.given;
          taskData.deadline = el.dataset.deadline;
          taskData.notes = el.dataset.notes;

          // save after updating
          saveCoursesToDatabase();
          break;
        }
      }
    }
  } finally {
    closeViewPopup();
  }
}

function deleteCurrentTask() {
  if (!selectedTaskId) return;
  const el = document.getElementById(selectedTaskId);
  if (!el) return;

  if (confirm("Delete this task?")) {
    const parentColumnId = el.parentNode.id;
    const columnStatus = parentColumnId.split("_").pop();

    if (activeCourseId && courses[activeCourseId]) {
      if (courses[activeCourseId].tasks[columnStatus]) {
        courses[activeCourseId].tasks[columnStatus] = courses[
          activeCourseId
        ].tasks[columnStatus].filter((t) => t.id !== selectedTaskId);
        saveCoursesToDatabase();
      }
    }

    el.remove();
    closeViewPopup();
  }
}

function moveTaskTo(newStatus) {
  if (!selectedTaskId || !activeCourseId) return;

  // Find which column the task is currently in
  const courseTasks = courses[activeCourseId].tasks;
  let oldStatus = null;
  let taskData = null;

  for (const status of TASK_STATUSES) {
    const index = courseTasks[status].findIndex((t) => t.id === selectedTaskId);
    if (index !== -1) {
      oldStatus = status;
      taskData = courseTasks[status].splice(index, 1)[0];
      break;
    }
  }

  if (!taskData || !oldStatus) return;

  // Add task to new column
  courseTasks[newStatus].push(taskData);

  // Update the DOM
  renderTasks(activeCourseId);

  // Save to Firebase
  saveCoursesToDatabase();

  // Optionally, keep the popup open so user can move multiple times
  // Or close popup automatically: closeViewPopup();
}

/* ----------------------------
  Drag & Drop (move element by id) - DESKTOP EVENTS
---------------------------- */

// Start dragging
function dragStart(ev) {
  const taskEl = ev.currentTarget.closest(".task");
  if (!taskEl) return;

  ev.dataTransfer.setData("text/plain", taskEl.id);
  ev.dataTransfer.setData("column/id", taskEl.closest(".column").id);

  taskEl.classList.add("dragging");
}

// End dragging
function dragEnd(ev) {
  ev.currentTarget.closest(".task").classList.remove("dragging");
}

// Allow drop
function allowDrop(ev) {
  ev.preventDefault();
}

// Drop handler
function drop(ev, newColumnFullId) {
  ev.preventDefault();

  const taskId = ev.dataTransfer.getData("text/plain");
  const oldColumnFullId = ev.dataTransfer.getData("column/id");
  if (!taskId || !oldColumnFullId) return;

  const taskEl = document.getElementById(taskId);
  const newColEl = document.getElementById(newColumnFullId);
  if (!taskEl || !newColEl) return;

  // Determine the task after which the dragged task should be inserted
  const afterElement = getDragAfterElement(newColEl, ev.clientY);
  if (!afterElement) {
    newColEl.appendChild(taskEl);
  } else {
    newColEl.insertBefore(taskEl, afterElement);
  }

  const afterTaskId = afterElement ? afterElement.id : null;

  // Update data structure
  updateTaskStatusAfterDrop(
    taskId,
    oldColumnFullId,
    newColumnFullId,
    afterTaskId
  );
}

// Helper: Find the task after which the dragged element should be inserted
function getDragAfterElement(container, y) {
  const draggableElements = [
    ...container.querySelectorAll(".task:not(.dragging)"),
  ];

  return draggableElements.reduce(
    (closest, child) => {
      const box = child.getBoundingClientRect();
      const offset = y - box.top - box.height / 2;
      if (offset < 0 && offset > closest.offset) {
        return { offset: offset, element: child };
      } else {
        return closest;
      }
    },
    { offset: Number.NEGATIVE_INFINITY }
  ).element;
}

/* ----------------------------
  Update task status and order in data
---------------------------- */
function updateTaskStatusAfterDrop(
  taskId,
  oldColumnFullId,
  newColumnFullId,
  afterTaskId = null
) {
  const courseId = newColumnFullId.split("_").slice(0, -1).join("_");
  const oldStatus = oldColumnFullId.split("_").pop();
  const newStatus = newColumnFullId.split("_").pop();

  if (!courses[courseId]) return;

  const oldTasks = courses[courseId].tasks[oldStatus];
  const newTasks = courses[courseId].tasks[newStatus];

  // Remove the task from old column
  const taskIndex = oldTasks.findIndex((t) => t.id === taskId);
  if (taskIndex === -1) return;
  const [taskData] = oldTasks.splice(taskIndex, 1);

  // Determine the correct insert index in the new column
  let insertIndex = afterTaskId
    ? newTasks.findIndex((t) => t.id === afterTaskId)
    : newTasks.length;
  if (insertIndex === -1 || insertIndex > newTasks.length)
    insertIndex = newTasks.length;

  newTasks.splice(insertIndex, 0, taskData);

  saveCoursesToDatabase();
}

/* Helpers */
function escapeHtml(s) {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/"/g, "&quot;");
}
function formatDateTime(dt) {
  return dt ? dt.replace("T", " • Time ") : "N/A";
}

/* Init sample & render */
function init() {
  // RENDER STEP 1: Apply default theme
  applyTheme("default");
}

init();
