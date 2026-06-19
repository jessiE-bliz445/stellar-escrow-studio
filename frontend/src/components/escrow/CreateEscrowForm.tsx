'use client';

import { useState } from 'react';
import { useEscrow, MilestoneInput } from '../../hooks/useEscrow';
import { useFreighter } from '../../hooks/useFreighter';

export default function CreateEscrowForm() {
  const { connected, connect, publicKey } = useFreighter();
  const { createEscrow, loading, error } = useEscrow();

  const [beneficiary, setBeneficiary] = useState('');
  const [totalAmount, setTotalAmount] = useState('');
  const [arbitrators, setArbitrators] = useState(['', '', '']);
  const [milestones, setMilestones] = useState<MilestoneInput[]>([
    { description: '', pct: 50 },
    { description: '', pct: 50 },
  ]);
  const [result, setResult] = useState<{ contractId: string; txHash: string } | null>(null);

  const pctSum = milestones.reduce((s, m) => s + m.pct, 0);

  const addMilestone = () =>
    setMilestones((ms) => [...ms, { description: '', pct: 0 }]);

  const updateMilestone = (i: number, field: keyof MilestoneInput, value: string | number) =>
    setMilestones((ms) =>
      ms.map((m, idx) => (idx === i ? { ...m, [field]: value } : m)),
    );

  const removeMilestone = (i: number) =>
    setMilestones((ms) => ms.filter((_, idx) => idx !== i));

  const handleSubmit = async () => {
    if (pctSum !== 100) return alert('Milestone percentages must sum to 100');
    const res = await createEscrow({
      beneficiary,
      totalAmount,
      milestones,
      arbitrators: arbitrators.filter(Boolean),
    });
    if (res) setResult(res);
  };

  if (!connected) {
    return (
      <div className="flex flex-col items-center justify-center p-12 gap-4">
        <p className="text-gray-400">Connect your Freighter wallet to create an escrow</p>
        <button
          onClick={connect}
          className="px-6 py-3 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-semibold transition"
        >
          Connect Freighter
        </button>
      </div>
    );
  }

  if (result) {
    return (
      <div className="p-8 bg-green-900/30 border border-green-700 rounded-2xl text-center space-y-3">
        <div className="text-green-400 text-2xl font-bold">✓ Escrow Created</div>
        <p className="text-sm text-gray-300">Contract: <code className="text-green-300">{result.contractId}</code></p>
        <p className="text-sm text-gray-300">Tx Hash: <code className="text-green-300 break-all">{result.txHash}</code></p>
        <button
          onClick={() => setResult(null)}
          className="mt-4 px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg text-sm"
        >
          Create Another
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <label className="block text-sm text-gray-400 mb-1">Depositor (you)</label>
        <div className="px-4 py-3 bg-gray-800 rounded-xl text-gray-300 font-mono text-sm truncate">
          {publicKey}
        </div>
      </div>

      <div>
        <label className="block text-sm text-gray-400 mb-1">Beneficiary Address</label>
        <input
          value={beneficiary}
          onChange={(e) => setBeneficiary(e.target.value)}
          placeholder="G..."
          className="w-full px-4 py-3 bg-gray-800 rounded-xl text-white font-mono placeholder-gray-600 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
      </div>

      <div>
        <label className="block text-sm text-gray-400 mb-1">Total Amount (USDC stroops)</label>
        <input
          type="number"
          value={totalAmount}
          onChange={(e) => setTotalAmount(e.target.value)}
          placeholder="e.g. 10000000 = 1 USDC"
          className="w-full px-4 py-3 bg-gray-800 rounded-xl text-white placeholder-gray-600 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
      </div>

      {/* Milestones */}
      <div>
        <div className="flex justify-between items-center mb-3">
          <label className="text-sm text-gray-400">
            Milestones <span className={pctSum !== 100 ? 'text-red-400' : 'text-green-400'}>({pctSum}%)</span>
          </label>
          <button onClick={addMilestone} className="text-xs text-indigo-400 hover:text-indigo-300">
            + Add Milestone
          </button>
        </div>
        <div className="space-y-3">
          {milestones.map((m, i) => (
            <div key={i} className="flex gap-3 items-center">
              <input
                value={m.description}
                onChange={(e) => updateMilestone(i, 'description', e.target.value)}
                placeholder={`Milestone ${i + 1} description`}
                className="flex-1 px-3 py-2 bg-gray-800 rounded-lg text-white placeholder-gray-600 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
              <input
                type="number"
                value={m.pct}
                onChange={(e) => updateMilestone(i, 'pct', parseInt(e.target.value) || 0)}
                className="w-20 px-3 py-2 bg-gray-800 rounded-lg text-white text-sm text-center focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
              <span className="text-gray-500 text-sm">%</span>
              {milestones.length > 1 && (
                <button onClick={() => removeMilestone(i)} className="text-red-500 hover:text-red-400 text-sm">✕</button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Arbitrators */}
      <div>
        <label className="block text-sm text-gray-400 mb-2">Arbitrators (3–5 addresses)</label>
        <div className="space-y-2">
          {arbitrators.map((a, i) => (
            <input
              key={i}
              value={a}
              onChange={(e) =>
                setArbitrators((arbs) => arbs.map((x, idx) => (idx === i ? e.target.value : x)))
              }
              placeholder={`Arbitrator ${i + 1} G...`}
              className="w-full px-3 py-2 bg-gray-800 rounded-lg text-white font-mono text-sm placeholder-gray-600 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          ))}
          {arbitrators.length < 5 && (
            <button
              onClick={() => setArbitrators((a) => [...a, ''])}
              className="text-xs text-indigo-400 hover:text-indigo-300"
            >
              + Add Arbitrator
            </button>
          )}
        </div>
      </div>

      {error && <p className="text-red-400 text-sm">{error}</p>}

      <button
        onClick={handleSubmit}
        disabled={loading || pctSum !== 100}
        className="w-full py-3 bg-indigo-600 hover:bg-indigo-500 disabled:bg-gray-700 disabled:text-gray-500 text-white rounded-xl font-semibold transition"
      >
        {loading ? 'Creating Escrow...' : 'Create Escrow →'}
      </button>
    </div>
  );
}
