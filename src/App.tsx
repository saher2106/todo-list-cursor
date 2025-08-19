import React, { useEffect, useMemo, useRef, useState } from 'react';
import { IconCalendar, IconCaret, IconCheck, IconEdit, IconMoon, IconPlus, IconSearch, IconSun, IconTrash } from './icons';
import { Task, Filter, SortMode, UIState } from './types';
import { exportJson, importJson, loadTasks, loadUI, saveTasks, saveUI } from './storage';

function useClock() {
	const [now, setNow] = useState(new Date());
	useEffect(() => {
		const id = setInterval(() => setNow(new Date()), 1000);
		return () => clearInterval(id);
	}, []);
	return now;
}

function formatDate(d?: string) {
	if (!d) return '';
	const date = new Date(d);
	return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

function isOverdue(d?: string) {
	if (!d) return false;
	return new Date(d).getTime() < new Date().setHours(0,0,0,0);
}

function uid() { return Math.random().toString(36).slice(2) + Date.now().toString(36); }

export default function App() {
	const initialUI = loadUI<UIState>({ theme: matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light', query: '', filter: 'all', sort: 'manual', selection: new Set<string>() });
	const [ui, setUI] = useState<UIState>(initialUI);
	const [{ tasks, order }, setState] = useState(loadTasks());
	const [composer, setComposer] = useState('');
	const [composerError, setComposerError] = useState<string>('');
	const [showFilter, setShowFilter] = useState(false);
	const [toast, setToast] = useState<UIState['toast']>();
	const [editingId, setEditingId] = useState<string | undefined>();
	const searchRef = useRef<HTMLInputElement>(null);
	const addRef = useRef<HTMLInputElement>(null);
	const undoRef = useRef<{ run: () => void } | null>(null);

	useEffect(() => {
		document.documentElement.setAttribute('data-theme', ui.theme);
		saveUI({ ...ui, selection: undefined });
	}, [ui]);

	useEffect(() => { saveTasks(tasks, order); }, [tasks, order]);

	useEffect(() => {
		const onKey = (e: KeyboardEvent) => {
			if (e.key === '/') { e.preventDefault(); searchRef.current?.focus(); }
			if (e.key.toLowerCase() === 'n' || e.key.toLowerCase() === 'a') { addRef.current?.focus(); }
			if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f') { e.preventDefault(); searchRef.current?.focus(); }
			if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.shiftKey ? redo() : undo(); }
		};
		window.addEventListener('keydown', onKey);
		return () => window.removeEventListener('keydown', onKey);
	}, []);

	function setAndToast(message: string, doAction: () => void, undoAction?: () => void) {
		doAction();
		setToast({ type: 'success', message, undoAction });
		window.clearTimeout((undoRef.current as any)?.id);
		const id = window.setTimeout(() => setToast(undefined), 5000);
		undoRef.current = { run: () => { undoAction?.(); setToast(undefined); } } as any;
		(undoRef.current as any).id = id;
	}

	const now = useClock();

	const visibleTasks = useMemo(() => {
		const q = ui.query.trim().toLowerCase();
		let ids = order.slice();
		if (ui.sort === 'alpha') ids.sort((a, b) => tasks[a].title.localeCompare(tasks[b].title));
		if (ui.sort === 'created') ids.sort((a, b) => new Date(tasks[b].createdAt).getTime() - new Date(tasks[a].createdAt).getTime());
		if (ui.sort === 'due') ids.sort((a, b) => (tasks[a].dueAt || '9999').localeCompare(tasks[b].dueAt || '9999'));
		if (ui.sort === 'priority') {
			const rank: Record<string, number> = { high: 0, medium: 1, low: 2 } as any;
			ids.sort((a, b) => (rank[tasks[a].priority || 'low']) - (rank[tasks[b].priority || 'low']));
		}
		const filtered = ids.filter(id => {
			const t = tasks[id];
			if (ui.filter === 'active' && t.completed) return false;
			if (ui.filter === 'completed' && !t.completed) return false;
			if (!q) return true;
			const hay = (t.title + ' ' + (t.notes || '')).toLowerCase();
			return hay.includes(q);
		});
		return filtered.map(id => tasks[id]);
	}, [tasks, order, ui]);

	function addTaskFromComposer() {
		const title = composer.trim();
		if (!title) { setComposerError('Please enter a task.'); return; }
		const id = uid();
		const nowIso = new Date().toISOString();
		const task: Task = { id, title, completed: false, createdAt: nowIso, updatedAt: nowIso };
		setComposer('');
		setComposerError('');
		setAndToast('Todo item Created Successfully.', () => setState(s => ({ tasks: { ...s.tasks, [id]: task }, order: [id, ...s.order] })));
	}

	function toggleComplete(id: string) {
		setState(s => ({ tasks: { ...s.tasks, [id]: { ...s.tasks[id], completed: !s.tasks[id].completed, updatedAt: new Date().toISOString() } }, order: s.order }));
	}

	function removeTask(id: string) {
		const prev = tasks[id];
		const prevOrder = order.slice();
		setAndToast('Task deleted.', () => {
			setState(s => { const n = { ...s.tasks }; delete n[id]; return { tasks: n, order: s.order.filter(i => i !== id) }; });
		}, () => {
			setState({ tasks: { ...tasks, [id]: prev }, order: prevOrder });
		});
	}

	function beginEdit(id: string) { setEditingId(id); }
	function commitEdit(id: string, title: string) {
		const t = title.trim();
		if (!t) return;
		setEditingId(undefined);
		setState(s => ({ tasks: { ...s.tasks, [id]: { ...s.tasks[id], title: t, updatedAt: new Date().toISOString() } }, order: s.order }));
	}

	function undo() { (undoRef.current)?.run?.(); }
	function redo() { /* no-op local */ }

	function setFilter(f: Filter) { setUI(u => ({ ...u, filter: f })); setShowFilter(false); }
	function setSort(s: SortMode) { setUI(u => ({ ...u, sort: s })); setShowFilter(false); }

	function handleDropImport(e: React.ChangeEvent<HTMLInputElement>) {
		const file = e.target.files?.[0];
		if (!file) return;
		importJson(file).then(({ tasks, order }) => {
			setState({ tasks, order });
			setToast({ type: 'success', message: 'Imported tasks.' });
		}).catch(() => setToast({ type: 'error', message: 'Import failed.' }));
		e.target.value = '';
	}

	return (
		<div className="container">
			<header className="header" aria-label="Header">
				<div className="controls" role="group" aria-label="Search and filter">
					<label className="input" aria-label="Search todos">
						<IconSearch />
						<input ref={searchRef} placeholder="Search todos…" value={ui.query} onChange={e => setUI({ ...ui, query: e.target.value })} />
					</label>
					<div className="filter">
						<button className="button filter-button" aria-haspopup="menu" aria-expanded={showFilter} onClick={() => setShowFilter(s => !s)}>
							<span style={{ opacity: 0.8 }}>Filter</span>
							<strong style={{ marginLeft: 6 }}>{ui.filter.toUpperCase()}</strong>
							<IconCaret />
						</button>
						{showFilter && (
							<div className="dropdown" role="menu">
								<div style={{ padding: 6, color: 'var(--muted)' }}>Show</div>
								<button onClick={() => setFilter('all')}>All</button>
								<button onClick={() => setFilter('active')}>Active</button>
								<button onClick={() => setFilter('completed')}>Completed</button>
								<div style={{ padding: 6, color: 'var(--muted)' }}>Sort</div>
								<button onClick={() => setSort('manual')}>Manual</button>
								<button onClick={() => setSort('created')}>Created</button>
								<button onClick={() => setSort('due')}>Due date</button>
								<button onClick={() => setSort('priority')}>Priority</button>
								<button onClick={() => setSort('alpha')}>A → Z</button>
							</div>
						)}
					</div>
					<button className="theme-toggle" aria-label="Toggle theme" onClick={() => setUI(u => ({ ...u, theme: u.theme === 'dark' ? 'light' : 'dark' }))}>
						{ui.theme === 'dark' ? <IconMoon /> : <IconSun />}
						<div className="theme-dot" style={{ background: '#111' }} />
						<div className="theme-dot" style={{ background: '#888' }} />
						<div className="theme-dot" style={{ background: '#eee' }} />
					</button>
				</div>
				<div className="title" aria-live="polite">TODO LIST</div>
			</header>

			<div className="clock" aria-live="polite">{now.toLocaleString()}</div>

			<section className="add" aria-label="Add a task">
				<label className="input" aria-invalid={!!composerError}>
					<input
						ref={addRef}
						placeholder="Add a task…"
						value={composer}
						onChange={e => { setComposer(e.target.value); if (composerError) setComposerError(''); }}
						onKeyDown={e => {
							if (e.key === 'Enter' && !(e.metaKey || e.ctrlKey || e.shiftKey)) { e.preventDefault(); addTaskFromComposer(); }
							if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); addTaskFromComposer(); }
						}}
					/>
				</label>
				<button className="plus" aria-label="Add" onClick={addTaskFromComposer}><IconPlus /></button>
				{composerError && <div className="error" role="alert">{composerError}</div>}
			</section>

			<main className="list" role="list" aria-label="Tasks">
				{visibleTasks.length === 0 && (
					<div style={{ padding: 18, color: 'var(--muted)', textAlign: 'center' }}>No tasks yet. Press Enter to add.</div>
				)}
				{visibleTasks.map(task => (
					<div key={task.id} className="row" role="listitem">
						<button className={`check ${task.completed ? 'done' : ''}`} aria-checked={task.completed} role="checkbox" onClick={() => toggleComplete(task.id)}>
							{task.completed && <IconCheck />}
						</button>
						<div className="titleline">
							{editingId === task.id ? (
								<input className="inline-input" defaultValue={task.title} autoFocus onBlur={e => commitEdit(task.id, e.currentTarget.value)} onKeyDown={e => { if (e.key === 'Enter') commitEdit(task.id, (e.target as HTMLInputElement).value); if (e.key === 'Escape') setEditingId(undefined); }} />
							) : (
								<div className={`task-title ${task.completed ? 'completed' : ''}`}>{task.title}</div>
							)}
							<div className="meta">
								{task.priority && <span className={`badge ${task.priority}`}>{task.priority}</span>}
								{task.dueAt && <span className={`badge ${isOverdue(task.dueAt) ? 'overdue' : ''}`}><IconCalendar />&nbsp;{formatDate(task.dueAt)}</span>}
								{task.notes && <span className="task-notes">{task.notes}</span>}
							</div>
						</div>
						<div className="actions">
							<button className="icon-btn" aria-label="Edit task" onClick={() => beginEdit(task.id)}><IconEdit /></button>
							<button className="icon-btn" aria-label="Delete task" onClick={() => removeTask(task.id)}><IconTrash /></button>
						</div>
					</div>
				))}
			</main>

			<div className="footer-tools" aria-label="Utilities">
				<button className="button" onClick={() => exportJson(tasks, order)}>Export JSON</button>
				<label className="button" style={{ cursor: 'pointer' }}>
					Import JSON<input type="file" accept="application/json" style={{ display: 'none' }} onChange={handleDropImport} />
				</label>
			</div>

			{toast && (
				<div className={`toast ${toast.type === 'error' ? 'error' : ''}`} role="status" aria-live="polite">
					{toast.message}
					{toast.undoAction && <button className="undo" onClick={() => undoRef.current?.run?.()}>Undo</button>}
				</div>
			)}
		</div>
	);
}
