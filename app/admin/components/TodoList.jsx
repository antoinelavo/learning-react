'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { Button, Input, Notice, Tabs, cardClasses } from '@/components/ui';

const MAX_LENGTH = 200;

const EMPTY_TEXT = {
  all: '할 일이 없습니다. 위에서 추가해 보세요.',
  active: '진행 중인 할 일이 없습니다.',
  done: '완료된 할 일이 없습니다.',
};

// Active tasks first (newest on top), then done tasks (most recently done first).
function sortTodos(list) {
  return [...list].sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1;
    if (a.done) return new Date(b.done_at || 0) - new Date(a.done_at || 0);
    return new Date(b.created_at) - new Date(a.created_at);
  });
}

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

  const load = useCallback(async () => {
    const { data, error: err } = await supabase
      .from('admin_todos')
      .select('id, title, done, created_at, done_at');
    if (err) {
      setError('할 일을 불러오지 못했습니다.');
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
      setError('추가하지 못했습니다. 다시 시도해 주세요.');
      return;
    }
    setError('');
    setNewTitle('');
    setTodos((prev) => [data, ...prev]);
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
      setError('변경하지 못했습니다. 다시 시도해 주세요.');
      return;
    }
    setError('');
    setTodos((prev) => prev.map((t) => (t.id === todo.id ? { ...t, ...patch } : t)));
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
      setError('수정하지 못했습니다. 다시 시도해 주세요.');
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
      setError('삭제하지 못했습니다. 다시 시도해 주세요.');
      return;
    }
    setError('');
    setTodos((prev) => prev.filter((t) => t.id !== todo.id));
  }

  async function clearDone() {
    if (busy) return;
    // Delete only the rows this admin sees as done; the list is shared, so
    // another admin may have just ticked something else.
    const ids = todos.filter((t) => t.done).map((t) => t.id);
    if (!ids.length || !window.confirm('완료된 항목을 모두 삭제할까요?')) return;
    setBusy(true);
    const { data, error: err } = await supabase
      .from('admin_todos')
      .delete()
      .in('id', ids)
      .select('id');
    setBusy(false);
    if (err || !data?.length) {
      setError('삭제하지 못했습니다. 다시 시도해 주세요.');
      return;
    }
    setError('');
    const removed = new Set(data.map((r) => r.id));
    setTodos((prev) => prev.filter((t) => !removed.has(t.id)));
  }

  const activeCount = todos.filter((t) => !t.done).length;
  const doneCount = todos.length - activeCount;

  const visible = useMemo(() => {
    const sorted = sortTodos(todos);
    if (filter === 'active') return sorted.filter((t) => !t.done);
    if (filter === 'done') return sorted.filter((t) => t.done);
    return sorted;
  }, [todos, filter]);

  const tabs = [
    { value: 'all', label: `전체 ${todos.length}` },
    { value: 'active', label: `진행 중 ${activeCount}` },
    { value: 'done', label: `완료 ${doneCount}` },
  ];

  return (
    <section className={cardClasses({ padding: 'sm', className: 'mb-6' })}>
      <h3 className="text-lg font-semibold mb-3">할 일</h3>

      <form onSubmit={addTodo} className="flex gap-2 items-start mb-3">
        <Input
          type="text"
          value={newTitle}
          onChange={(e) => {
            setNewTitle(e.target.value);
            if (inputError) setInputError('');
          }}
          placeholder="할 일을 입력하세요"
          maxLength={MAX_LENGTH + 20}
          className={`flex-1 min-w-0 ${inputError ? 'border-red-400' : ''}`}
          aria-label="새 할 일"
        />
        <Button type="submit" disabled={busy || loadFailed}>
          추가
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
        <p className="text-sm text-gray-500 py-4 text-center">불러오는 중...</p>
      ) : loadFailed ? (
        <div className="py-4 text-center">
          <Button type="button" variant="secondary" onClick={load}>
            다시 불러오기
          </Button>
        </div>
      ) : visible.length === 0 ? (
        <p className="text-sm text-gray-500 py-4 text-center">{EMPTY_TEXT[filter]}</p>
      ) : (
        <ul className="divide-y divide-gray-100">
          {visible.map((todo) => (
            <li key={todo.id} className="flex items-center gap-2 py-1 min-h-[44px]">
              <label className="flex items-center justify-center w-10 h-10 shrink-0 -ml-2 cursor-pointer">
              <input
                type="checkbox"
                checked={todo.done}
                onChange={() => toggleDone(todo)}
                aria-label={todo.done ? '완료 취소' : '완료로 표시'}
                disabled={busy}
                className="h-5 w-5 rounded border-gray-300 accent-blue-600"
              />
              </label>
              {editingId === todo.id ? (
                <form
                  className="flex flex-1 min-w-0 gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    saveEdit(todo);
                  }}
                >
                  <Input
                    type="text"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    autoFocus
                    aria-label="할 일 수정"
                    className="p-2"
                  />
                  <Button type="submit" size="sm" className="!min-h-[40px]">
                    저장
                  </Button>
                  <Button type="button" size="sm" className="!min-h-[40px]" variant="ghost" onClick={() => setEditingId(null)}>
                    취소
                  </Button>
                </form>
              ) : (
                <>
                  <span
                    className={`flex-1 min-w-0 break-words text-sm sm:text-base ${
                      todo.done ? 'line-through text-gray-400' : 'text-gray-900'
                    }`}
                  >
                    {todo.title}
                  </span>
                  <Button
                    type="button"
                    size="sm" className="!min-h-[40px]"
                    variant="ghost"
                    onClick={() => {
                      setEditingId(todo.id);
                      setEditTitle(todo.title);
                      setError('');
                    }}
                  >
                    수정
                  </Button>
                  <Button type="button" size="sm" className="!min-h-[40px]" variant="danger" onClick={() => removeTodo(todo)}>
                    삭제
                  </Button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}

      {doneCount > 0 && (
        <div className="mt-3 flex justify-end">
          <Button type="button" size="sm" className="!min-h-[40px]" variant="secondary" onClick={clearDone}>
            완료 항목 모두 삭제
          </Button>
        </div>
      )}
    </section>
  );
}
