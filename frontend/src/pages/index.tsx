import DashboardStats from '../components/dashboard/DashboardStats';
import CreateEscrowForm from '../components/escrow/CreateEscrowForm';

export default function HomePage() {
  return (
    <main className="min-h-screen bg-gray-950 text-white">
      {/* Header */}
      <header className="border-b border-gray-800 px-8 py-5 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">StellarEscrow Studio</h1>
          <p className="text-xs text-gray-500">Powered by Soroban · Stellar Wave</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs text-green-400 bg-green-900/30 border border-green-800 px-3 py-1 rounded-full">
            Testnet
          </span>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-8 py-10 space-y-10">
        {/* Stats */}
        <section>
          <h2 className="text-sm text-gray-500 uppercase tracking-wider mb-4">Platform Overview</h2>
          <DashboardStats />
        </section>

        {/* Create Escrow */}
        <section className="grid md:grid-cols-2 gap-10">
          <div>
            <h2 className="text-lg font-semibold mb-1">Create Escrow</h2>
            <p className="text-gray-500 text-sm mb-6">
              Deploy a new Soroban escrow instance with milestone-based fund releases
              and on-chain arbitration.
            </p>
            <CreateEscrowForm />
          </div>

          <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6 space-y-4 self-start">
            <h3 className="text-sm font-semibold text-gray-300">How it works</h3>
            <ol className="space-y-3 text-sm text-gray-500">
              {[
                'Depositor sets beneficiary, milestones, and arbitrators',
                'USDC is locked in an isolated Soroban smart contract',
                'Beneficiary submits work → Depositor approves each milestone',
                'Funds release automatically on approval (no custodian)',
                'Disputes go to 3-of-5 arbitrator multisig vote',
              ].map((step, i) => (
                <li key={i} className="flex gap-3">
                  <span className="text-indigo-500 font-bold shrink-0">{i + 1}.</span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
            <div className="border-t border-gray-800 pt-4">
              <p className="text-xs text-gray-600">
                SDK available:{' '}
                <code className="text-indigo-400">npm i @stellar-escrow/sdk</code>
              </p>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
