// =====================================================
// STATE & STORAGE
// =====================================================
const STORAGE_KEY = 'kanban_tasks_v2';

let tasks = loadTasks();
let editingId = null;
let draggedId = null;
let searchQuery = '';
let soundEnabled = true; // كائن تتبع الصوت

function loadTasks() {
    try {
        return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
    } catch { return []; }
}

function saveTasks() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
}

// =====================================================
// AUDIO SYNTHESIZER (Web Audio API)
// =====================================================
function playTone(type) {
    if (!soundEnabled) return;

    try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        const ctx = new AudioContext();
        
        if (type === 'add' || type === 'update') {
            // نغمة نجاح صاعدة خفيفة
            playNote(ctx, 523.25, 0.08, 0);       // C5
            playNote(ctx, 659.25, 0.12, 0.06);    // E5
        } else if (type === 'move') {
            // نغمة حركة/انتقال ناعمة سريعة
            playNote(ctx, 587.33, 0.06, 0);       // D5
            playNote(ctx, 698.46, 0.08, 0.04);    // F5
        } else if (type === 'delete' || type === 'clear') {
            // نغمة حذف هابطة
            playNote(ctx, 440.00, 0.08, 0);       // A4
            playNote(ctx, 349.23, 0.15, 0.06);    // F4
        } else if (type === 'toggle') {
            // نغمة طي/فرد القوائم
            playNote(ctx, 392.00, 0.05, 0);       // G4
        }
    } catch (e) {
        console.log('Audio Context error:', e);
    }
}

function playNote(ctx, frequency, duration, delay) {
    setTimeout(() => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        
        osc.type = 'sine'; // نغمة جيبية ناعمة لعدم إزعاج المستخدم
        osc.frequency.setValueAtTime(frequency, ctx.currentTime);
        
        gain.gain.setValueAtTime(0.15, ctx.currentTime); // تخفيض الصوت ليكون هادئاً
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
        
        osc.connect(gain);
        gain.connect(ctx.destination);
        
        osc.start();
        osc.stop(ctx.currentTime + duration);
    }, delay * 1000);
}

// =====================================================
// DOM REFS
// =====================================================
const taskModal     = document.getElementById('task-modal');
const confirmModal  = document.getElementById('confirm-modal');
const addTodoBtn    = document.getElementById('add-todo-btn');
const closeModalBtn = document.getElementById('close-modal');
const saveTaskBtn   = document.getElementById('save-task');
const taskInput     = document.getElementById('task-input');
const taskDesc      = document.getElementById('task-desc');
const taskPriority  = document.getElementById('task-priority');
const taskDue       = document.getElementById('task-due');
const clearAllBtn   = document.getElementById('clear-all');
const modalTitle    = document.getElementById('modal-title');
const toast         = document.getElementById('toast');
const searchInput   = document.getElementById('search-input');
const toggleSoundBtn = document.getElementById('toggle-sound-btn');

const todoList      = document.getElementById('todo-list');
const progressList  = document.getElementById('progress-list');
const doneList      = document.getElementById('done-list');
const todoCount     = document.getElementById('todo-count');
const progressCount = document.getElementById('progress-count');
const doneCount     = document.getElementById('done-count');

const overallProgress = document.getElementById('overall-progress');
const progressPct     = document.getElementById('progress-pct');
const taskSummary     = document.getElementById('task-summary');

// =====================================================
// SOUND TOGGLE EVENT
// =====================================================
toggleSoundBtn.addEventListener('click', () => {
    soundEnabled = !soundEnabled;
    toggleSoundBtn.innerHTML = soundEnabled 
        ? `🔊 <span class="hidden sm:inline ms-1 text-xs">Sound ON</span>` 
        : `🔇 <span class="hidden sm:inline ms-1 text-xs">Sound OFF</span>`;
    playTone('toggle');
});

// =====================================================
// SEARCH EVENT
// =====================================================
searchInput.addEventListener('input', (e) => {
    searchQuery = e.target.value.toLowerCase().trim();
    updateDOM(); // إعادة رسم العناصر بناءً على الفلترة
});

// =====================================================
// MODAL OPEN / CLOSE
// =====================================================
addTodoBtn.addEventListener('click', () => openModal());
closeModalBtn.addEventListener('click', closeModal);
taskModal.addEventListener('click', e => { if (e.target === taskModal) closeModal(); });

function openModal(id = null) {
    editingId = id;
    if (id) {
        const t = tasks.find(t => t.id === id);
        modalTitle.textContent = 'Edit Task';
        taskInput.value    = t.text;
        taskDesc.value     = t.desc || '';
        taskPriority.value = t.priority || 'medium';
        taskDue.value      = t.due || '';
    } else {
        modalTitle.textContent = 'Add New Task';
        taskInput.value    = '';
        taskDesc.value     = '';
        taskPriority.value = 'medium';
        taskDue.value      = '';
    }
    taskModal.classList.remove('hidden');
    setTimeout(() => taskInput.focus(), 50);
}

function closeModal() {
    taskModal.classList.add('hidden');
    editingId = null;
}

// =====================================================
// SAVE TASK (ADD OR EDIT)
// =====================================================
saveTaskBtn.addEventListener('click', saveTask);
taskInput.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) saveTask(); });

function saveTask() {
    const text = taskInput.value.trim();
    if (!text) { shakeFocus(taskInput); return; }

    if (editingId) {
        tasks = tasks.map(t => t.id === editingId
            ? { ...t, text, desc: taskDesc.value.trim(), priority: taskPriority.value, due: taskDue.value }
            : t
        );
        showToast('✏️ Task updated');
        playTone('update');
    } else {
        const newTask = {
            id:       Date.now().toString(),
            text,
            desc:     taskDesc.value.trim(),
            priority: taskPriority.value,
            due:      taskDue.value,
            status:   'todo',
            createdAt: new Date().toISOString()
        };
        tasks.unshift(newTask);
        showToast('✅ Task added');
        playTone('add');
    }

    saveTasks();
    updateDOM();
    closeModal();
}

// =====================================================
// CHANGE STATUS
// =====================================================
function changeStatus(id, newStatus) {
    tasks = tasks.map(t => t.id === id ? { ...t, status: newStatus } : t);
    saveTasks();
    updateDOM();
    playTone('move');
    const labels = { todo: '📌 To Do', progress: '⏳ In Progress', done: '✅ Done' };
    showToast(`Moved to: ${labels[newStatus]}`);
}

// =====================================================
// DELETE
// =====================================================
function deleteTask(id) {
    showConfirm('Are you sure you want to delete this task permanently?', () => {
        tasks = tasks.filter(t => t.id !== id);
        saveTasks();
        updateDOM();
        playTone('delete');
        showToast('🗑️ Task deleted');
    });
}

clearAllBtn.addEventListener('click', () => {
    if (!tasks.length) return;
    showConfirm('Delete all tasks? This cannot be undone.', () => {
        tasks = [];
        saveTasks();
        updateDOM();
        playTone('clear');
        showToast('🗑️ All tasks cleared');
    });
});

// =====================================================
// RENDER (WITH LIVE FILTERING)
// =====================================================
function updateDOM() {
    todoList.innerHTML = '';
    progressList.innerHTML = '';
    doneList.innerHTML = '';

    let todoNum = 0, progressNum = 0, doneNum = 0;

    tasks.forEach(task => {
        // فلترة المهمة بناءً على الاسم أو الوصف المكتوب في شريط البحث
        const matchesSearch = task.text.toLowerCase().includes(searchQuery) || 
                              (task.desc && task.desc.toLowerCase().includes(searchQuery));
        
        if (!matchesSearch) return; // تخطي الكارت في حال لم يطابق البحث

        const card = createTaskCard(task);
        if (task.status === 'todo')     { todoList.appendChild(card);     todoNum++; }
        else if (task.status === 'progress') { progressList.appendChild(card); progressNum++; }
        else if (task.status === 'done')     { doneList.appendChild(card);     doneNum++; }
    });

    todoCount.textContent     = todoNum;
    progressCount.textContent = progressNum;
    doneCount.textContent     = doneNum;

    // حساب شريط التقدم الكلي للمهام الحقيقية (غير المفلترة ليعكس الواقع دائماً)
    const totalTasks = tasks.length;
    const completedTasks = tasks.filter(t => t.status === 'done').length;
    const pct = totalTasks ? Math.round((completedTasks / totalTasks) * 100) : 0;
    
    overallProgress.style.width = pct + '%';
    progressPct.textContent     = pct + '%';

    if (!totalTasks) {
        taskSummary.textContent = 'No tasks yet — add a new one!';
    } else {
        taskSummary.textContent = `${totalTasks} tasks total — ${completedTasks} completed`;
    }
}

// =====================================================
// CARD BUILDER
// =====================================================
function createTaskCard(task) {
    const card = document.createElement('div');
    const isDone = task.status === 'done';

    card.className = `task-card rounded-xl p-3.5 flex flex-col gap-2.5 select-none${isDone ? ' done-card' : ''}`;
    card.draggable = true;
    card.dataset.id = task.id;

    // Top row: priority badge + due date
    const meta = document.createElement('div');
    meta.className = 'flex items-center justify-between gap-2';

    const priorityBadge = document.createElement('span');
    priorityBadge.className = `priority-${task.priority || 'medium'} text-xs px-2.5 py-0.5 rounded-full font-semibold`;
    const labels = { high: '🔴 High', medium: '⚡ Medium', low: '🟢 Low' };
    priorityBadge.textContent = labels[task.priority || 'medium'];
    meta.appendChild(priorityBadge);

    if (task.due) {
        const dueEl   = document.createElement('span');
        const dueDate = new Date(task.due);
        const today   = new Date(); today.setHours(0,0,0,0);
        const overdue = dueDate < today && !isDone;
        dueEl.className = `text-xs ${overdue ? 'text-red-400' : 'text-slate-400'}`;
        dueEl.textContent = `📅 ${dueDate.toLocaleDateString('en-US', {day:'numeric', month:'short'})}`;
        if (overdue) dueEl.textContent = '⚠️ ' + dueEl.textContent.slice(3);
        meta.appendChild(dueEl);
    }

    meta.appendChild(priorityBadge);
    card.appendChild(meta);

    // Title
    const textEl = document.createElement('p');
    textEl.className = 'task-text text-slate-200 font-semibold text-sm leading-snug';
    textEl.textContent = task.text;
    card.appendChild(textEl);

    // Description
    if (task.desc) {
        const descEl = document.createElement('p');
        descEl.className = 'text-slate-400 text-xs leading-relaxed';
        descEl.textContent = task.desc;
        card.appendChild(descEl);
    }

    // Actions
    const actions = document.createElement('div');
    actions.className = 'flex items-center justify-between gap-1.5 pt-2 border-t border-white/8';

    // Left: delete + edit
    const leftBtns = document.createElement('div');
    leftBtns.className = 'flex gap-1';

    const delBtn = document.createElement('button');
    delBtn.className = 'text-xs text-red-400/60 hover:text-red-400 p-1 rounded transition';
    delBtn.title = 'Delete';
    delBtn.innerHTML = '🗑️';
    delBtn.onclick = (e) => { e.stopPropagation(); deleteTask(task.id); };

    const editBtn = document.createElement('button');
    editBtn.className = 'text-xs text-slate-400/60 hover:text-slate-300 p-1 rounded transition';
    editBtn.title = 'Edit';
    editBtn.innerHTML = '✏️';
    editBtn.onclick = (e) => { e.stopPropagation(); openModal(task.id); };

    leftBtns.appendChild(delBtn);
    leftBtns.appendChild(editBtn);
    actions.appendChild(leftBtns);

    // Right: navigation buttons
    const navBtns = document.createElement('div');
    navBtns.className = 'flex gap-1.5';

    if (task.status === 'todo') {
        const btn = makeNavBtn('Start →', 'bg-indigo-500/15 text-indigo-300 hover:bg-indigo-500/25');
        btn.onclick = (e) => { e.stopPropagation(); changeStatus(task.id, 'progress'); };
        navBtns.appendChild(btn);
    } else if (task.status === 'progress') {
        const back = makeNavBtn('← Back', 'bg-white/6 text-slate-400 hover:bg-white/10');
        back.onclick = (e) => { e.stopPropagation(); changeStatus(task.id, 'todo'); };
        const done = makeNavBtn('Done ✓', 'bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25');
        done.onclick = (e) => { e.stopPropagation(); changeStatus(task.id, 'done'); };
        navBtns.appendChild(back);
        navBtns.appendChild(done);
    } else {
        const reopen = makeNavBtn('← Reopen', 'bg-white/6 text-slate-400 hover:bg-white/10');
        reopen.onclick = (e) => { e.stopPropagation(); changeStatus(task.id, 'progress'); };
        navBtns.appendChild(reopen);
    }

    actions.appendChild(navBtns);
    card.appendChild(actions);

    // Drag events
    card.addEventListener('dragstart', onDragStart);
    card.addEventListener('dragend',   onDragEnd);

    return card;
}

function makeNavBtn(text, classes) {
    const btn = document.createElement('button');
    btn.className = `text-xs px-2.5 py-1 rounded-lg transition font-medium ${classes}`;
    btn.textContent = text;
    return btn;
}

// =====================================================
// DRAG & DROP
// =====================================================
let placeholder = null;

function onDragStart(e) {
    draggedId = e.currentTarget.dataset.id;
    e.currentTarget.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
}

function onDragEnd(e) {
    e.currentTarget.classList.remove('dragging');
    draggedId = null;
    removePlaceholder();
    document.querySelectorAll('.column').forEach(c => c.classList.remove('drag-over'));
}

document.querySelectorAll('.column').forEach(col => {
    col.addEventListener('dragover', e => {
        e.preventDefault();
        if(col.classList.contains('collapsed')) return;

        e.dataTransfer.dropEffect = 'move';
        col.classList.add('drag-over');

        const list = col.querySelector('[id$="-list"]');
        if (!list) return;
        removePlaceholder();
        placeholder = document.createElement('div');
        placeholder.className = 'drop-placeholder';
        
        const afterEl = getDragAfterElement(list, e.clientY);
        if (afterEl) list.insertBefore(placeholder, afterEl);
        else list.appendChild(placeholder);
    });

    col.addEventListener('dragleave', e => {
        if (!col.contains(e.relatedTarget)) {
            col.classList.remove('drag-over');
            removePlaceholder();
        }
    });

    col.addEventListener('drop', e => {
        e.preventDefault();
        col.classList.remove('drag-over');
        removePlaceholder();
        if (!draggedId || col.classList.contains('collapsed')) return;
        const newStatus = col.dataset.status;
        changeStatus(draggedId, newStatus);
    });
});

function getDragAfterElement(container, y) {
    const draggables = [...container.querySelectorAll('.task-card:not(.dragging)')];
    return draggables.reduce((closest, child) => {
        const box = child.getBoundingClientRect();
        const offset = y - box.top - box.height / 2;
        if (offset < 0 && offset > closest.offset) return { offset, element: child };
        return closest;
    }, { offset: Number.NEGATIVE_INFINITY }).element;
}

function removePlaceholder() {
    if (placeholder && placeholder.parentNode) placeholder.parentNode.removeChild(placeholder);
    placeholder = null;
}

// =====================================================
// BUCKET TOGGLE FUNCTIONALITY (ACCORDION BUCKETS)
// =====================================================
document.querySelectorAll('.bucket-header').forEach(header => {
    header.addEventListener('click', () => {
        const column = header.closest('.column');
        column.classList.toggle('collapsed');
        playTone('toggle'); // صوت عند غلق أو فتح الـ Bucket
    });
});

// =====================================================
// TOAST
// =====================================================
let toastTimer;
function showToast(msg) {
    clearTimeout(toastTimer);
    toast.textContent = msg;
    toast.classList.add('show');
    toastTimer = setTimeout(() => toast.classList.remove('show'), 2500);
}

// =====================================================
// CONFIRM DIALOG
// =====================================================
let confirmCallback = null;

function showConfirm(message, onOk) {
    document.getElementById('confirm-message').textContent = message;
    confirmCallback = onOk;
    confirmModal.classList.remove('hidden');
}

document.getElementById('confirm-ok').addEventListener('click', () => {
    confirmModal.classList.add('hidden');
    if (confirmCallback) confirmCallback();
    confirmCallback = null;
});

document.getElementById('confirm-cancel').addEventListener('click', () => {
    confirmModal.classList.add('hidden');
    confirmCallback = null;
});

// =====================================================
// HELPER: Shake animation for empty input
// =====================================================
function shakeFocus(el) {
    el.style.animation = 'none';
    el.offsetHeight; // reflow
    el.style.animation = 'shake 0.3s ease';
    el.focus();
}

const style = document.createElement('style');
style.textContent = `@keyframes shake {
  0%,100%{transform:translateX(0)} 25%{transform:translateX(-6px)} 75%{transform:translateX(6px)}
}`;
document.head.appendChild(style);

// =====================================================
// KEYBOARD SHORTCUT: Esc to close modals
// =====================================================
document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
        closeModal();
        confirmModal.classList.add('hidden');
    }
});

// =====================================================
// INIT
// =====================================================
updateDOM();
if (tasks.length === 0) showToast('👋 Welcome! Add your first task');