'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { CheckIcon, PencilIcon, TrashIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { supabase } from '@/lib/supabase';
import { Badge, Button, Input, Notice, Tabs, cardClasses } from '@/components/ui';

// One list shared by the admin and the daily routine (content/todo/routine-prompt.md).
// status: todo (admin's own) | planned (queued for Claude) | suggested (Claude's idea)
//         | done | skipped. Done and skipped rows share the 완료 tab.

const MAX_LENGTH = 200;
const MAX_WHERE_LENGTH = 300;
const COLUMNS = 'id, title, status, where_hint, added_by, pr_url, note, priority_at, created_at, done_at';

// Animation timings (ms). Exit is ~75% of enter; completing waits a beat so the
// strike-through is seen before the item moves away.
const ENTER_MS = 220;
const EXIT_MS = 170;
const SETTLE_MS = 400;

const EMPTY_TEXT = {
  todo: '할 일이 없습니다. 위에서 추가해 보세요.',
  planned: 'Claude 대기 항목이 없습니다.',
  suggested: 'Claude의 제안이 없습니다.',
  done: '완료된 항목이 없습니다.',
};

function tabOf(status) {
  return status === 'skipped' ? 'done' : status;
}

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// Duration to wait for an animation; zero when the user asked for less motion.
const wait = (ms) => (prefersReducedMotion() ? 0 : ms);

const time = (value) => (value ? new Date(value).getTime() : 0);

// Order inside each tab. Claude 대기 is the routine's pick order: the latest
// "맨 위로" first, then the oldest item.
function sortForTab(list, tab) {
  const sorted = [...list];
  if (tab === 'planned') {
    return sorted.sort((a, b) => {
      const byPriority = time(b.priority_at) - time(a.priority_at);
      return byPriority || time(a.created_at) - time(b.created_at);
    });
  }
  if (tab === 'done') {
    return sorted.sort((a, b) => time(b.done_at || b.created_at) - time(a.done_at || a.created_at));
  }
  return sorted.sort((a, b) => time(b.created_at) - time(a.created_at));
}

function addTo(set, id) {
  return new Set(set).add(id);
}

function removeFrom(set, id) {
  const next = new Set(set);
  next.delete(id);
  return next;
}

// Only link to real GitHub pages; the value comes from the database.
function safePrUrl(url) {
  return typeof url === 'string' && url.startsWith('https://github.com/') ? url : null;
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
  const [tab, setTab] = useState('todo');
  const [newTitle, setNewTitle] = useState('');
  const [newWhere, setNewWhere] = useState('');
  const [inputError, setInputError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editTitle, setEditTitle] = useState('');
  const [editWhere, setEditWhere] = useState('');

  // Animation state: ids that are playing an enter or exit animation, and rows
  // that already changed status but stay in their old tab until it has played
  // (id -> the status they had before).
  const [entering, setEntering] = useState(() => new Set());
  const [exiting, setExiting] = useState(() => new Set());
  const [settling, setSettling] = useState(() => new Map());

  const itemRefs = useRef(new Map());
  const flipFrom = useRef(null); // id -> top before a reorder, set just before it happens

  const load = useCallback(async () => {
    const { data, error: err } = await supabase.from('admin_todos').select(COLUMNS);
    if (err) {
      setError('목록을 불러오지 못했습니다.');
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
  function validateTitle(raw, setMessage) {
    const title = raw.trim();
    if (!title) {
      setMessage('내용을 입력해 주세요.');
      return null;
    }
    if (title.length > MAX_LENGTH) {
      setMessage(`${MAX_LENGTH}자 이내로 입력해 주세요.`);
      return null;
    }
    setMessage('');
    return title;
  }

  function validateWhere(raw, setMessage) {
    const value = raw.trim();
    if (value.length > MAX_WHERE_LENGTH) {
      setMessage(`위치는 ${MAX_WHERE_LENGTH}자 이내로 입력해 주세요.`);
      return undefined;
    }
    return value || null;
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

  // Saves a change to one row. RLS can filter every row without an error, so
  // an empty result counts as a failure too. Returns true when it was saved.
  async function save(todo, patch, failMessage) {
    if (busy) return false;
    setBusy(true);
    const { data, error: err } = await supabase
      .from('admin_todos')
      .update(patch)
      .eq('id', todo.id)
      .select('id');
    setBusy(false);
    if (err || !data?.length) {
      setError(failMessage);
      return false;
    }
    setError('');
    return true;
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

  // Changes a row's status. The change shows at once (the strike-through
  // animates for a completed item), but the row stays in its old tab until the
  // animation has been seen, then slides out.
  async function changeStatus(todo, patch, failMessage, settleMs = 0) {
    if (!(await save(todo, patch, failMessage))) return;
    setSettling((prev) => new Map(prev).set(todo.id, todo.status));
    setTodos((prev) => prev.map((t) => (t.id === todo.id ? { ...t, ...patch } : t)));
    setTimeout(() => {
      setExiting((prev) => addTo(prev, todo.id));
      setTimeout(() => {
        setExiting((prev) => removeFrom(prev, todo.id));
        setSettling((prev) => {
          const next = new Map(prev);
          next.delete(todo.id);
          return next;
        });
      }, wait(EXIT_MS));
    }, wait(settleMs));
  }

  async function addTodo(e) {
    e.preventDefault();
    const title = validateTitle(newTitle, setInputError);
    if (!title) return;
    const where_hint = validateWhere(newWhere, setInputError);
    if (where_hint === undefined || busy) return;
    setBusy(true);
    const { data, error: err } = await supabase
      .from('admin_todos')
      .insert({ title, where_hint })
      .select(COLUMNS)
      .single();
    setBusy(false);
    if (err) {
      setError('추가하지 못했습니다. 다시 시도해 주세요.');
      return;
    }
    setError('');
    setNewTitle('');
    setNewWhere('');
    setTab('todo');
    setTodos((prev) => [data, ...prev]);
    setEntering((prev) => addTo(prev, data.id));
    setTimeout(() => setEntering((prev) => removeFrom(prev, data.id)), ENTER_MS + 50);
  }

  const markDone = (todo) =>
    changeStatus(
      todo,
      { status: 'done', done_at: new Date().toISOString() },
      '변경하지 못했습니다. 다시 시도해 주세요.',
      SETTLE_MS
    );

  const handToClaude = (todo) =>
    changeStatus(todo, { status: 'planned' }, '변경하지 못했습니다. 다시 시도해 주세요.');

  const approve = handToClaude;

  const backToTodo = (todo) =>
    changeStatus(
      todo,
      { status: 'todo', priority_at: null },
      '변경하지 못했습니다. 다시 시도해 주세요.'
    );

  // A finished row goes back to the queue when Claude did (or skipped) it,
  // otherwise back to the admin's own list.
  function revertDone(todo) {
    const toQueue = todo.status === 'skipped' || Boolean(todo.pr_url);
    return changeStatus(
      todo,
      toQueue
        ? { status: 'planned', done_at: null, pr_url: null, note: null }
        : { status: 'todo', done_at: null },
      '변경하지 못했습니다. 다시 시도해 주세요.'
    );
  }

  async function moveToTop(todo) {
    const priority_at = new Date().toISOString();
    if (!(await save(todo, { priority_at }, '변경하지 못했습니다. 다시 시도해 주세요.'))) return;
    snapshotPositions();
    setTodos((prev) => prev.map((t) => (t.id === todo.id ? { ...t, priority_at } : t)));
  }

  async function saveEdit(todo) {
    const title = validateTitle(editTitle, setError);
    if (!title) return;
    const where_hint = validateWhere(editWhere, setError);
    if (where_hint === undefined) return;
    if (title === todo.title && where_hint === (todo.where_hint ?? null)) {
      setEditingId(null);
      return;
    }
    if (!(await save(todo, { title, where_hint }, '저장하지 못했습니다. 다시 시도해 주세요.'))) return;
    setEditingId(null);
    setTodos((prev) => prev.map((t) => (t.id === todo.id ? { ...t, title, where_hint } : t)));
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
      setError('삭제하지 못했습니다. 다시 시도해 주세요.');
      return;
    }
    setError('');
    animateOut([todo.id]);
  }

  // The tab a row is shown in: during its status-change animation it still
  // counts as before.
  const shownStatus = useCallback(
    (t) => (settling.has(t.id) ? settling.get(t.id) : t.status),
    [settling]
  );

  const visible = useMemo(
    () => sortForTab(todos.filter((t) => tabOf(shownStatus(t)) === tab), tab),
    [todos, tab, shownStatus]
  );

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

  const counts = { todo: 0, planned: 0, suggested: 0, done: 0 };
  todos.forEach((t) => {
    counts[tabOf(t.status)] += 1;
  });

  const tabs = [
    { value: 'todo', label: `내 할 일 ${counts.todo}` },
    { value: 'planned', label: `Claude 대기 ${counts.planned}` },
    { value: 'suggested', label: `제안 ${counts.suggested}` },
    { value: 'done', label: `완료 ${counts.done}` },
  ];

  function renderActions(todo) {
    const small = { size: 'sm', type: 'button', disabled: busy };
    if (tab === 'todo') {
      return (
        <Button {...small} variant="tinted" onClick={() => handToClaude(todo)}>
          Claude에게 맡기기
        </Button>
      );
    }
    if (tab === 'planned') {
      return (
        <>
          <Button {...small} variant="tinted" onClick={() => moveToTop(todo)}>
            맨 위로
          </Button>
          <Button {...small} variant="secondary" onClick={() => backToTodo(todo)}>
            되돌리기
          </Button>
        </>
      );
    }
    if (tab === 'suggested') {
      return (
        <>
          <Button {...small} variant="primary" onClick={() => approve(todo)}>
            승인
          </Button>
          <Button {...small} variant="danger" onClick={() => removeTodo(todo)}>
            삭제
          </Button>
        </>
      );
    }
    const prUrl = safePrUrl(todo.pr_url);
    return (
      <>
        {prUrl && (
          <Button {...small} variant="tinted" href={prUrl} external target="_blank" rel="noopener noreferrer">
            PR 보기
          </Button>
        )}
        <Button {...small} variant="secondary" onClick={() => revertDone(todo)}>
          되돌리기
        </Button>
      </>
    );
  }

  return (
    <section className={cardClasses({ padding: 'sm' })}>
      <style>{STYLES}</style>

      <form onSubmit={addTodo} className="space-y-2 mb-3">
        <div className="flex gap-2 items-start">
          <Input
            type="text"
            value={newTitle}
            onChange={(e) => {
              setNewTitle(e.target.value);
              if (inputError) setInputError('');
            }}
            placeholder="할 일 추가"
            maxLength={MAX_LENGTH + 20}
            className={`flex-1 min-w-0 ${inputError ? 'border-red-400' : ''}`}
            aria-label="새 할 일"
          />
          <Button type="submit" disabled={busy || loadFailed}>
            추가
          </Button>
        </div>
        <Input
          type="text"
          value={newWhere}
          onChange={(e) => {
            setNewWhere(e.target.value);
            if (inputError) setInputError('');
          }}
          placeholder="위치 (선택): 페이지 또는 파일, 예) app/find/page.jsx"
          maxLength={MAX_WHERE_LENGTH + 20}
          className="p-2 text-sm"
          aria-label="위치 (선택)"
        />
      </form>
      {inputError && <p className="text-xs text-red-600 -mt-2 mb-3">{inputError}</p>}

      {error && (
        <Notice color="red" compact className="mb-3">
          {error}
        </Notice>
      )}

      <Tabs tabs={tabs} value={tab} onChange={setTab} className="mb-3" />

      {loading ? (
        <p className="text-sm text-gray-500 py-4 text-center">불러오는 중...</p>
      ) : loadFailed ? (
        <div className="py-4 text-center">
          <Button type="button" variant="secondary" onClick={load}>
            다시 시도
          </Button>
        </div>
      ) : visible.length === 0 ? (
        <p className="text-sm text-gray-500 py-4 text-center">{EMPTY_TEXT[tab]}</p>
      ) : (
        <ul className="divide-y divide-gray-100">
          {visible.map((todo) => {
            const isDone = todo.status === 'done';
            const editable = tab === 'todo' || tab === 'planned';
            return (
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
                <div className="py-1.5">
                  <div className="flex items-center gap-1 min-h-[44px]">
                    {tab === 'todo' && (
                      <label className="relative flex items-center justify-center w-10 h-10 shrink-0 -ml-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isDone}
                          onChange={() => markDone(todo)}
                          aria-label="완료로 표시"
                          disabled={busy || isDone}
                          className="peer sr-only"
                        />
                        <span
                          className={`flex h-5 w-5 items-center justify-center rounded-md border transition-colors duration-150 peer-focus-visible:ring-2 peer-focus-visible:ring-blue-300 ${
                            isDone ? 'bg-blue-600 border-blue-600' : 'bg-white border-gray-300'
                          }`}
                        >
                          <CheckIcon
                            strokeWidth={3}
                            className={`todo-check h-3 w-3 text-white ${
                              isDone ? 'scale-100 opacity-100' : 'scale-0 opacity-0'
                            }`}
                          />
                        </span>
                      </label>
                    )}

                    {editingId === todo.id ? (
                      <form
                        className="flex flex-1 min-w-0 items-start gap-1"
                        onSubmit={(e) => {
                          e.preventDefault();
                          saveEdit(todo);
                        }}
                      >
                        <div className="flex-1 min-w-0 space-y-1">
                          <Input
                            type="text"
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            onKeyDown={(e) => e.key === 'Escape' && setEditingId(null)}
                            autoFocus
                            aria-label="할 일 수정"
                            className="p-2"
                          />
                          <Input
                            type="text"
                            value={editWhere}
                            onChange={(e) => setEditWhere(e.target.value)}
                            onKeyDown={(e) => e.key === 'Escape' && setEditingId(null)}
                            placeholder="위치 (선택)"
                            aria-label="위치 수정"
                            className="p-2 text-sm"
                          />
                        </div>
                        <button
                          type="submit"
                          aria-label="저장"
                          title="저장"
                          className={`${iconButton} hover:text-blue-600 hover:bg-blue-50`}
                        >
                          <CheckIcon strokeWidth={2} className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          aria-label="취소"
                          title="취소"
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
                            className={`todo-text ${isDone ? 'text-gray-400' : 'text-gray-900'}`}
                            data-done={isDone}
                          >
                            {todo.title}
                          </span>
                          {todo.where_hint && (
                            <span className="block mt-0.5 text-xs text-gray-400 break-all">{todo.where_hint}</span>
                          )}
                        </span>
                        {editable && (
                          <button
                            type="button"
                            aria-label="수정"
                            title="수정"
                            onClick={() => {
                              setEditingId(todo.id);
                              setEditTitle(todo.title);
                              setEditWhere(todo.where_hint ?? '');
                              setError('');
                            }}
                            className={`${iconButton} hover:text-gray-700 hover:bg-gray-100`}
                          >
                            <PencilIcon strokeWidth={1.75} className="h-4 w-4" />
                          </button>
                        )}
                        {tab !== 'suggested' && (
                          <button
                            type="button"
                            aria-label="삭제"
                            title="삭제"
                            disabled={busy}
                            onClick={() => removeTodo(todo)}
                            className={`${iconButton} hover:text-red-600 hover:bg-red-50`}
                          >
                            <TrashIcon strokeWidth={1.75} className="h-4 w-4" />
                          </button>
                        )}
                      </>
                    )}
                  </div>

                  {editingId !== todo.id && (
                    <div className={`flex flex-wrap items-center gap-2 ${tab === 'todo' ? 'pl-8' : ''}`}>
                      {tab === 'done' && (
                        <Badge color={isDone ? 'green' : 'gray'}>{isDone ? '완료' : '건너뜀'}</Badge>
                      )}
                      {todo.added_by === 'claude' && tab !== 'suggested' && <Badge color="purple">Claude 제안</Badge>}
                      {tab === 'done' && todo.status === 'skipped' && todo.note && (
                        <span className="text-xs text-gray-500 break-words min-w-0">{todo.note}</span>
                      )}
                      {renderActions(todo)}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
