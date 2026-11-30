'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { CheckIcon, PencilIcon, TrashIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { supabase } from '@/lib/supabase';
import { Button, Input, Notice, Tabs, cardClasses } from '@/components/ui';

const MAX_LENGTH = 200;

// Animation timings (ms). Exit is ~75% of enter; completing waits a beat so the
// strike-through is seen before the item moves down.
const ENTER_MS = 220;
const EXIT_MS = 170;
const SETTLE_MS = 400;

const EMPTY_TEXT = {
  all: 'No tasks yet. Add one above.',
  active: 'No active tasks.',
  done: 'No completed tasks.',
};

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// Duration to wait for an animation; zero when the user asked for less motion.
const wait = (ms) => (prefersReducedMotion() ? 0 : ms);

// Active tasks first (newest on top), then done tasks (most recently done first).
// `isDone` lets a task keep its old position while its completion animation plays.
function sortTodos(list, isDone) {
  return [...list].sort((a, b) => {
    const aDone = isDone(a);
    const bDone = isDone(b);
    if (aDone !== bDone) return aDone ? 1 : -1;
    if (aDone) return new Date(b.done_at || 0) - new Date(a.done_at || 0);
    return new Date(b.created_at) - new Date(a.created_at);
  });
}

function addTo(set, id) {
  return new Set(set).add(id);
}

function removeFrom(set, id) {
  const next = new Set(set);
  next.delete(id);
  return next;
}

const STYLES = `
@keyframes todo-enter {
  from { grid-template-rows: 0fr; opacity: 0; transform: translateY(-6px); }
  to   { grid-template-rows: 1fr; opacity: 1; transform: translateY(0); }
}
.todo-item {
  display: grid;
  grid-template-rows: 1fr;
  transition: grid-template-rows ${EXIT_MS}ms ease-in, opacity ${EXIT_MS}ms ease-in, transform ${EXIT_MS}ms ease-in;
}
.todo-item[data-entering='true'] { animation: todo-enter ${ENTER_MS}ms cubic-bezier(0.2, 0.8, 0.2, 1); }
.todo-item[data-exiting='true'] { grid-template-rows: 0fr; opacity: 0; transform: translateX(12px); }
.todo-item > div { min-height: 0; overflow: hidden; }
.todo-text {
  background-image: linear-gradient(currentColor, currentColor);
  background-repeat: no-repeat;
  background-position: 0 58%;
  background-size: 0% 1px;
  -webkit-box-decoration-break: clone;
  box-decoration-break: clone;
  transition: background-size 220ms cubic-bezier(0.2, 0.8, 0.2, 1), color 220ms ease-out;
}
.todo-text[data-done='true'] { background-size: 100% 1px; }
.todo-check { transition: transform 180ms cubic-bezier(0.34, 1.56, 0.64, 1), opacity 120ms ease-out; }
@media (prefers-reduced-motion: reduce) {
  .todo-item, .todo-text, .todo-check { transition: none !important; animation: none !important; }
}
`;

const iconButton =
  'inline-flex items-center justify-center h-10 w-8 shrink-0 rounded-lg text-gray-400 transition-colors ' +
  'focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 disabled:opacity-50';

export default function TodoList() {
  const [todos, setTodos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');
  const [newTitle, setNewTitle] = useState('');
  const [inputError, setInputError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editTitle, setEditTitle] = useState('');

  // Animation state: ids that are playing an enter, exit or "just completed" animation.
  const [entering, setEntering] = useState(() => new Set());
  const [exiting, setExiting] = useState(() => new Set());
  const [settling, setSettling] = useState(() => new Set());

  const filterRef = useRef(filter);
  filterRef.current = filter;
  const itemRefs = useRef(new Map());
  const flipFrom = useRef(null); // id -> top before a reorder, set just before it happens

  const load = useCallback(async () => {
    const { data, error: err } = await supabase
      .from('admin_todos')
      .select('id, title, done, created_at, done_at');
    if (err) {
      setError('Could not load tasks.');
      setLoadFailed(true);
    } else {
      setTodos(data || []);
      setError('');
      setLoadFailed(false);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Validates a title; returns the trimmed value or null (and sets a message).
  function validate(raw, setMessage) {
    const title = raw.trim();
    if (!title) {
      setMessage('Please enter a task.');
      return null;
    }
    if (title.length > MAX_LENGTH) {
      setMessage(`Keep it under ${MAX_LENGTH} characters.`);
      return null;
    }
    setMessage('');
    return title;
  }

  // Plays the exit animation for the given ids, then drops them from the list.
  function animateOut(ids) {
    setExiting((prev) => new Set([...prev, ...ids]));
    setTimeout(() => {
      const gone = new Set(ids);
      setTodos((prev) => prev.filter((t) => !gone.has(t.id)));
      setExiting((prev) => new Set([...prev].filter((id) => !gone.has(id))));
    }, wait(EXIT_MS));
  }

  async function addTodo(e) {
    e.preventDefault();
    const title = validate(newTitle, setInputError);
    if (!title || busy) return;
    setBusy(true);
    const { data, error: err } = await supabase
      .from('admin_todos')
      .insert({ title })
      .select('id, title, done, created_at, done_at')
      .single();
    setBusy(false);
    if (err) {
      setError('Could not add the task. Please try again.');
      return;
    }
    setError('');
    setNewTitle('');
    setTodos((prev) => [data, ...prev]);
    setEntering((prev) => addTo(prev, data.id));
    setTimeout(() => setEntering((prev) => removeFrom(prev, data.id)), ENTER_MS + 50);
  }

  async function toggleDone(todo) {
    if (busy) return;
    const patch = { done: !todo.done, done_at: todo.done ? null : new Date().toISOString() };
    setBusy(true);
    const { data, error: err } = await supabase
      .from('admin_todos')
      .update(patch)
      .eq('id', todo.id)
      .select('id');
    setBusy(false);
    // RLS can filter every row without an error, so an empty result is a failure too.
    if (err || !data?.length) {
      setError('Could not update the task. Please try again.');
      return;
    }
    setError('');
    // Apply the change now (the strike-through animates), but keep the task at its
    // old position and in its old filter until the animation has been seen.
    setSettling((prev) => addTo(prev, todo.id));
    setTodos((prev) => prev.map((t) => (t.id === todo.id ? { ...t, ...patch } : t)));
    setTimeout(() => {
      const f = filterRef.current;
      const leavesFilter = (f === 'active' && patch.done) || (f === 'done' && !patch.done);
      if (leavesFilter) {
        setExiting((prev) => addTo(prev, todo.id));
        setTimeout(() => {
          setExiting((prev) => removeFrom(prev, todo.id));
          setSettling((prev) => removeFrom(prev, todo.id));
        }, wait(EXIT_MS));
      } else {
        snapshotPositions();
        setSettling((prev) => removeFrom(prev, todo.id));
      }
    }, wait(SETTLE_MS));
  }

  async function saveEdit(todo) {
    const title = validate(editTitle, setError);
    if (!title) return;
    if (title === todo.title) {
      setEditingId(null);
      return;
    }
    if (busy) return;
    setBusy(true);
    const { data, error: err } = await supabase
      .from('admin_todos')
      .update({ title })
      .eq('id', todo.id)
      .select('id');
    setBusy(false);
    if (err || !data?.length) {
      setError('Could not save the change. Please try again.');
      return;
    }
    setError('');
    setEditingId(null);
    setTodos((prev) => prev.map((t) => (t.id === todo.id ? { ...t, title } : t)));
  }

  async function removeTodo(todo) {
    if (busy) return;
    setBusy(true);
    const { data, error: err } = await supabase
      .from('admin_todos')
      .delete()
      .eq('id', todo.id)
      .select('id');
    setBusy(false);
    if (err || !data?.length) {
      setError('Could not delete the task. Please try again.');
      return;
    }
    setError('');
    animateOut([todo.id]);
  }

  async function clearDone() {
    if (busy) return;
    // Delete only the rows this admin sees as done; the list is shared, so
    // another admin may have just ticked something else.
    const ids = todos.filter((t) => t.done).map((t) => t.id);
    if (!ids.length || !window.confirm('Delete all completed tasks?')) return;
    setBusy(true);
    const { data, error: err } = await supabase
      .from('admin_todos')
      .delete()
      .in('id', ids)
      .select('id');
    setBusy(false);
    if (err || !data?.length) {
      setError('Could not delete completed tasks. Please try again.');
      return;
    }
    setError('');
    animateOut(data.map((r) => r.id));
  }

  // Remembers where each row is right now, so the next reorder can glide from there.
  function snapshotPositions() {
    const tops = new Map();
    itemRefs.current.forEach((el, id) => tops.set(id, el.getBoundingClientRect().top));
    flipFrom.current = tops;
    // Drop it if no reorder follows, so a stale snapshot can't animate a later render.
    setTimeout(() => {
      if (flipFrom.current === tops) flipFrom.current = null;
    }, 100);
  }

  // The task's displayed state: during its completion animation it still counts as before.
  const isDone = useCallback((t) => (settling.has(t.id) ? !t.done : t.done), [settling]);

  const visible = useMemo(() => {
    const sorted = sortTodos(todos, isDone);
    if (filter === 'active') return sorted.filter((t) => !isDone(t));
    if (filter === 'done') return sorted.filter((t) => isDone(t));
    return sorted;
  }, [todos, filter, isDone]);

  // FLIP: after a reorder, start each moved row at its old position and slide it to the new one.
  useLayoutEffect(() => {
    const from = flipFrom.current;
    if (!from) return;
    flipFrom.current = null;
    if (prefersReducedMotion()) return;
    itemRefs.current.forEach((el, id) => {
      const before = from.get(id);
      if (before === undefined) return;
      const delta = before - el.getBoundingClientRect().top;
      if (!delta) return;
      el.style.transition = 'none';
      el.style.transform = `translateY(${delta}px)`;
      el.getBoundingClientRect(); // force reflow so the transition starts from here
      el.style.transition = 'transform 240ms cubic-bezier(0.2, 0.8, 0.2, 1)';
      el.style.transform = '';
    });
  }, [visible]);

  const activeCount = todos.filter((t) => !t.done).length;
  const doneCount = todos.length - activeCount;

  const tabs = [
    { value: 'all', label: `All ${todos.length}` },
    { value: 'active', label: `Active ${activeCount}` },
    { value: 'done', label: `Done ${doneCount}` },
  ];

  return (
    <section className={cardClasses({ padding: 'sm', className: 'mb-6' })}>
      <style>{STYLES}</style>
      <h3 className="text-lg font-semibold mb-3">To-do list</h3>

      <form onSubmit={addTodo} className="flex gap-2 items-start mb-3">
        <Input
          type="text"
          value={newTitle}
          onChange={(e) => {
            setNewTitle(e.target.value);
            if (inputError) setInputError('');
          }}
          placeholder="Add a task"
          maxLength={MAX_LENGTH + 20}
          className={`flex-1 min-w-0 ${inputError ? 'border-red-400' : ''}`}
          aria-label="New task"
        />
        <Button type="submit" disabled={busy || loadFailed}>
          Add
        </Button>
      </form>
      {inputError && <p className="text-xs text-red-600 -mt-2 mb-3">{inputError}</p>}

      {error && (
        <Notice color="red" compact className="mb-3">
          {error}
        </Notice>
      )}

      <Tabs tabs={tabs} value={filter} onChange={setFilter} className="mb-3" />

      {loading ? (
        <p className="text-sm text-gray-500 py-4 text-center">Loading...</p>
      ) : loadFailed ? (
        <div className="py-4 text-center">
          <Button type="button" variant="secondary" onClick={load}>
            Retry
          </Button>
        </div>
      ) : visible.length === 0 ? (
        <p className="text-sm text-gray-500 py-4 text-center">{EMPTY_TEXT[filter]}</p>
      ) : (
        <ul className="divide-y divide-gray-100">
          {visible.map((todo) => (
            <li
              key={todo.id}
              ref={(el) => {
                if (el) itemRefs.current.set(todo.id, el);
                else itemRefs.current.delete(todo.id);
              }}
              className="todo-item"
              data-entering={entering.has(todo.id)}
              data-exiting={exiting.has(todo.id)}
            >
              <div className="flex items-center gap-1 min-h-[44px]">
                <label className="relative flex items-center justify-center w-10 h-10 shrink-0 -ml-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={todo.done}
                    onChange={() => toggleDone(todo)}
                    aria-label={todo.done ? 'Mark as not done' : 'Mark as done'}
                    disabled={busy}
                    className="peer sr-only"
                  />
                  <span
                    className={`flex h-5 w-5 items-center justify-center rounded-md border transition-colors duration-150 peer-focus-visible:ring-2 peer-focus-visible:ring-blue-300 ${
                      todo.done ? 'bg-blue-600 border-blue-600' : 'bg-white border-gray-300'
                    }`}
                  >
                    <CheckIcon
                      strokeWidth={3}
                      className={`todo-check h-3 w-3 text-white ${
                        todo.done ? 'scale-100 opacity-100' : 'scale-0 opacity-0'
                      }`}
                    />
                  </span>
                </label>

                {editingId === todo.id ? (
                  <form
                    className="flex flex-1 min-w-0 items-center gap-1"
                    onSubmit={(e) => {
                      e.preventDefault();
                      saveEdit(todo);
                    }}
                  >
                    <Input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      onKeyDown={(e) => e.key === 'Escape' && setEditingId(null)}
                      autoFocus
                      aria-label="Edit task"
                      className="p-2"
                    />
                    <button
                      type="submit"
                      aria-label="Save"
                      title="Save"
                      className={`${iconButton} hover:text-blue-600 hover:bg-blue-50`}
                    >
                      <CheckIcon strokeWidth={2} className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="Cancel"
                      title="Cancel"
                      onClick={() => setEditingId(null)}
                      className={`${iconButton} hover:text-gray-700 hover:bg-gray-100`}
                    >
                      <XMarkIcon strokeWidth={2} className="h-4 w-4" />
                    </button>
                  </form>
                ) : (
                  <>
                    <span className="flex-1 min-w-0 break-words text-sm sm:text-base">
                      <span
                        className={`todo-text ${todo.done ? 'text-gray-400' : 'text-gray-900'}`}
                        data-done={todo.done}
                      >
                        {todo.title}
                      </span>
                    </span>
                    <button
                      type="button"
                      aria-label="Edit task"
                      title="Edit"
                      onClick={() => {
                        setEditingId(todo.id);
                        setEditTitle(todo.title);
                        setError('');
                      }}
                      className={`${iconButton} hover:text-gray-700 hover:bg-gray-100`}
                    >
                      <PencilIcon strokeWidth={1.75} className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="Delete task"
                      title="Delete"
                      disabled={busy}
                      onClick={() => removeTodo(todo)}
                      className={`${iconButton} hover:text-red-600 hover:bg-red-50`}
                    >
                      <TrashIcon strokeWidth={1.75} className="h-4 w-4" />
                    </button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {doneCount > 0 && (
        <div className="mt-3 flex justify-end">
          <Button type="button" size="sm" className="!min-h-[40px]" variant="secondary" onClick={clearDone}>
            Clear completed
          </Button>
        </div>
      )}
    </section>
  );
}
