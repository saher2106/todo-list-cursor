export type Priority = 'low' | 'medium' | 'high';

export interface Task {
id: string;
title: string;
notes?: string;
completed: boolean;
priority?: Priority;
dueAt?: string; // ISO date
createdAt: string; // ISO date
updatedAt: string; // ISO date
labels?: string[];
parentId?: string; // for subtasks
}

export type Filter = 'all' | 'active' | 'completed';
export type SortMode = 'manual' | 'due' | 'priority' | 'created' | 'alpha';

export interface UIToast {
type: 'success' | 'error' | 'info';
message: string;
undoAction?: () => void;
}

export interface UIState {
theme: 'light' | 'dark';
query: string;
filter: Filter;
sort: SortMode;
toast?: UIToast;
editingTaskId?: string;
selection: Set<string>;
}
