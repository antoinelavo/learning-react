'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import StatCards from './components/StatCards';
import NeedsActionPanel from './components/NeedsActionPanel';
import RequestStatsTable from './components/RequestStatsTable';
import TodoList from './components/TodoList';
import TeacherList from './components/TeacherList';
import useDashboardStats from './components/useDashboardStats';
import usePendingDepositCount from './components/usePendingDepositCount';

function Section({ id, title, children }) {
  return (
    <section id={id} className="scroll-mt-24">
      <h2 className="mb-3 text-base font-semibold text-gray-900">{title}</h2>
      {children}
    </section>
  );
}

export default function AdminPage() {
  const { role, loading } = useAuth();
  const router = useRouter();
  const authorized = role === 'admin';

  useEffect(() => {
    if (!loading && role !== 'admin') {
      alert('Access denied: Admins only.');
      router.push('/');
    }
  }, [loading, role]);

  const stats = useDashboardStats(authorized);
  const pendingDeposits = usePendingDepositCount(authorized);

  if (loading) return <div className="text-center mt-20">Loading...</div>;
  if (!authorized) return null;

  return (
    <div className="max-w-screen-lg mx-auto pt-6 px-4 mb-[20dvh] space-y-8">
      <h1 className="text-xl font-bold text-gray-900">개요</h1>
      <StatCards stats={stats} />
      <NeedsActionPanel pendingTeachers={stats?.pendingTeachers ?? null} pendingDeposits={pendingDeposits} />
      <Section id="teacher-approvals" title="선생님 승인">
        <TeacherList />
      </Section>
      <Section title="할 일">
        <TodoList />
      </Section>
      <Section title="요청 현황 상세">
        <RequestStatsTable stats={stats} />
      </Section>
    </div>
  );
}
