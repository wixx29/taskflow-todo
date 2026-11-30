
// Get HTML elements
const todoForm = document.getElementById("todo-form");
const todoInput = document.getElementById("todo-input");
const todoList = document.getElementById("todo-list");
const taskCount = document.getElementById("task-count");
const completedCount = document.getElementById("completed-count");
const emptyState = document.getElementById("empty-state");
const filters = document.querySelectorAll(".filter");
const clearCompleted = document.getElementById("clear-completed");

// Load saved tasks from LocalStorage
let todos = JSON.parse(localStorage.getItem("todos")) || [];

let currentFilter = "all";

// Display current date
document.getElementById("current-date").textContent =
    new Date().toLocaleDateString("en-US", {
        day: "numeric",
        month: "short",
        year: "numeric"
    });

// Save tasks
function saveTodos() {
    localStorage.setItem("todos", JSON.stringify(todos));
}

// Render tasks on the screen
function renderTodos() {
    todoList.innerHTML = "";

    const filteredTodos = todos.filter(todo => {
        if (currentFilter === "pending") {
            return !todo.completed;
        }

        if (currentFilter === "completed") {
            return todo.completed;
        }

        return true;
    });

    filteredTodos.forEach(todo => {
        const li = document.createElement("li");
        li.className = "todo-item";

        if (todo.completed) {
            li.classList.add("completed");
        }

        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.checked = todo.completed;
        checkbox.setAttribute("aria-label", "Mark task as completed");

        checkbox.addEventListener("change", () => {
            toggleTodo(todo.id);
        });

        const span = document.createElement("span");
        span.className = "todo-text";
        span.textContent = todo.text;

        const deleteButton = document.createElement("button");
        deleteButton.className = "delete-btn";
        deleteButton.textContent = "Delete";

        deleteButton.addEventListener("click", () => {
            deleteTodo(todo.id);
        });

        li.append(checkbox, span, deleteButton);
        todoList.appendChild(li);
    });

    // Update task statistics
    const pending = todos.filter(todo => !todo.completed).length;
    const completed = todos.filter(todo => todo.completed).length;

    taskCount.textContent = `${pending} tasks remaining`;
    completedCount.textContent = `${completed} completed`;

    // Show empty state when no filtered tasks exist
    emptyState.style.display =
        filteredTodos.length === 0 ? "block" : "none";
}

// Add new task
todoForm.addEventListener("submit", function(event) {
    event.preventDefault();

    const taskText = todoInput.value.trim();

    if (taskText === "") return;

    const newTodo = {
        id: Date.now(),
        text: taskText,
        completed: false
    };

    todos.push(newTodo);

    saveTodos();
    renderTodos();

    todoInput.value = "";
    todoInput.focus();
});

// Mark task as completed or pending
function toggleTodo(id) {
    todos = todos.map(todo => {
        if (todo.id === id) {
            return {
                ...todo,
                completed: !todo.completed
            };
        }

        return todo;
    });

    saveTodos();
    renderTodos();
}

// Delete task
function deleteTodo(id) {
    todos = todos.filter(todo => todo.id !== id);

    saveTodos();
    renderTodos();
}

// Filter tasks
filters.forEach(button => {
    button.addEventListener("click", () => {
        currentFilter = button.dataset.filter;

        filters.forEach(filter => {
            filter.classList.remove("active");
        });

        button.classList.add("active");

        renderTodos();
    });
});

// Clear all completed tasks
clearCompleted.addEventListener("click", () => {
    todos = todos.filter(todo => !todo.completed);

    saveTodos();
    renderTodos();
});

// Initial rendering
renderTodos();
