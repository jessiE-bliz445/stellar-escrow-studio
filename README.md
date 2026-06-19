# StellarEscrow Studio

A universal, full-stack escrow-as-a-service platform for the Stellar ecosystem. Any dApp or marketplace can embed programmable, milestone-based escrows powered by Soroban smart contracts — without rebuilding escrow logic from scratch.

Built for the [Stellar Wave Program](https://www.drips.network/wave/stellar) on Drips.

## Architecture

```
stellar-escrow-studio/
├── contracts/               # Soroban smart contracts (Rust)
│   ├── escrow-factory/      # Factory: deploys isolated escrow instances
│   └── escrow-instance/     # Per-escrow: milestones, disputes, releases
├── backend/                 # NestJS API (TypeScript)
│   └── src/
│       ├── modules/
│       │   ├── escrow/      # CRUD, on-chain sync
│       │   ├── webhook/     # Stellar Horizon event ingestion
│       │   └── arbitration/ # Dispute + multisig management
│       └── config/
├── frontend/                # Next.js dashboard (TypeScript)
│   └── src/
│       ├── components/
│       │   ├── escrow/      # CreateEscrow, MilestoneTracker, DisputePanel
│       │   └── dashboard/   # Stats, fund flows, activity feed
│       ├── hooks/           # useEscrow, useFreighter, useMilestones
│       └── lib/             # Stellar SDK helpers, contract clients
├── sdk/                     # npm package: @stellar-escrow/sdk
│   └── src/
└── docs/                    # Integration guides
```

## Tech Stack

| Layer | Technology |
|---|---|
| Smart Contracts | Rust + Soroban (Stellar) |
| Backend | NestJS + PostgreSQL + Prisma |
| Frontend | Next.js 14 + TypeScript + Tailwind |
| Wallet | Freighter API |
| Payments | USDC on Stellar |
| Events | Stellar Horizon + SSE |

## Quick Start

### Prerequisites
- Rust + `soroban-cli`
- Node.js 20+
- PostgreSQL
- [Freighter Wallet](https://freighter.app)

### 1. Contracts

```bash
cd contracts/escrow-factory
cargo build --target wasm32-unknown-unknown --release
soroban contract deploy --wasm target/wasm32-unknown-unknown/release/escrow_factory.wasm --network testnet
```

### 2. Backend

```bash
cd backend
cp .env.example .env          # fill in DB_URL, STELLAR_NETWORK, FACTORY_CONTRACT_ID
npm install
npx prisma migrate dev
npm run start:dev
```

### 3. Frontend

```bash
cd frontend
cp .env.example .env.local    # fill in NEXT_PUBLIC_API_URL, NEXT_PUBLIC_FACTORY_ID
npm install
npm run dev
```

### 4. SDK (optional)

```bash
cd sdk
npm install
npm run build
```

## Key Features

- **Escrow Factory Contract** — deploy isolated escrow instances per transaction
- **Milestone-based Releases** — funds unlock when on-chain conditions are met
- **Dispute Resolution** — 3-of-5 multisig arbitration panel
- **Embeddable SDK** — `npm i @stellar-escrow/sdk` for other Wave projects
- **Admin Dashboard** — real-time escrow state, fund flows, dispute stats

## Wave Program

This project targets the following approved Stellar Wave repos:
- [Trustless-Work/trustlesswork-smart-contract-stellar](https://github.com/Trustless-Work/trustlesswork-smart-contract-stellar) — 4x Points
- [safetrustcr/frontend-SafeTrust](https://github.com/safetrustcr/frontend-SafeTrust) — 4x Points
- [OFFER-HUB/offer-hub-monorepo](https://github.com/OFFER-HUB/offer-hub-monorepo) — 4x Points

## License

MIT
