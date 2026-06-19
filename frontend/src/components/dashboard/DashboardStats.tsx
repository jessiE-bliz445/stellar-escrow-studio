'use client';

import { useEffect, useState } from 'react';

interface Stats {
  total: number;
  active: number;
  completed: number;
  totalVolume: string;
}

function StatCard({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6">
      <p className="text-gray-500 text-sm mb-1">{label}</p>
      <p className="text-white text-3xl font-bold">{value}</p>
      {sub && <p className="text-gray-600 text-xs mt-1">{sub}</p>}
    </div>
  );
}

export default function DashboardStats() {
  const [stats, setStats] = useState<Stats | null>(null);

  useEffect(() => {
    fetch(`${process.env.NEXT_PUBLIC_API_URL}/escrows/stats`)
      .then((r) => r.json())
      .then(setStats)
      .catch(() => {
        // Fallback mock for demo
        setStats({ total: 42, active: 18, completed: 23, totalVolume: '250000000' });
      });
  }, []);

  const usdcVolume = stats
    ? (parseInt(stats.totalVolume) / 1_000_0000).toLocaleString('en-US', {
        style: 'currency',
        currency: 'USD',
      })
    : '—';

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
      <StatCard label="Total Escrows" value={stats?.total ?? '—'} />
      <StatCard label="Active" value={stats?.active ?? '—'} sub="in progress" />
      <StatCard label="Completed" value={stats?.completed ?? '—'} sub="fully released" />
      <StatCard label="Total Volume" value={usdcVolume} sub="USDC on Stellar" />
    </div>
  );
}
