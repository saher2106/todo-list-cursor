import { Task } from './types';

const TASKS_KEY = 'todo.tasks.v1';
const ORDER_KEY = 'todo.order.v1';
const UI_KEY = 'todo.ui.v1';

export function loadTasks(): { tasks: Record<string, Task>; order: string[] } {
	try {
		const raw = localStorage.getItem(TASKS_KEY);
		const orderRaw = localStorage.getItem(ORDER_KEY);
		if (!raw) return { tasks: {}, order: [] };
		const tasksArr: Task[] = JSON.parse(raw);
		const tasks: Record<string, Task> = {};
		for (const t of tasksArr) tasks[t.id] = t;
		const order: string[] = orderRaw ? JSON.parse(orderRaw) : tasksArr.map(t => t.id);
		return { tasks, order };
	} catch {
		return { tasks: {}, order: [] };
	}
}

export function saveTasks(tasks: Record<string, Task>, order: string[]) {
	const arr = Object.values(tasks);
	localStorage.setItem(TASKS_KEY, JSON.stringify(arr));
	localStorage.setItem(ORDER_KEY, JSON.stringify(order));
}

export function saveUI(ui: any) {
	localStorage.setItem(UI_KEY, JSON.stringify(ui));
}

export function loadUI<T>(fallback: T): T {
	try {
		const raw = localStorage.getItem(UI_KEY);
		return raw ? (JSON.parse(raw) as T) : fallback;
	} catch {
		return fallback;
	}
}

export function exportJson(tasks: Record<string, Task>, order: string[]) {
	const blob = new Blob([JSON.stringify({ tasks: Object.values(tasks), order }, null, 2)], { type: 'application/json' });
	const url = URL.createObjectURL(blob);
	const a = document.createElement('a');
	a.href = url;
	a.download = 'todos.json';
	a.click();
	URL.revokeObjectURL(url);
}

export function importJson(file: File): Promise<{ tasks: Record<string, Task>; order: string[] }> {
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onerror = () => reject(reader.error);
		reader.onload = () => {
			try {
				const data = JSON.parse(String(reader.result || '{}'));
				const tasksArr: Task[] = data.tasks || [];
				const order: string[] = data.order || tasksArr.map((t: Task) => t.id);
				const tasks: Record<string, Task> = {};
				for (const t of tasksArr) tasks[t.id] = t;
				resolve({ tasks, order });
			} catch (e) {
				reject(e);
			}
		};
		reader.readAsText(file);
	});
}
