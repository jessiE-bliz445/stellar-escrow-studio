#!/usr/bin/env bash
set -e

echo "🔨 Building Soroban contracts..."
cd contracts/escrow-instance
cargo build --target wasm32-unknown-unknown --release
INSTANCE_WASM=target/wasm32-unknown-unknown/release/escrow_instance.wasm

cd ../escrow-factory
cargo build --target wasm32-unknown-unknown --release
FACTORY_WASM=target/wasm32-unknown-unknown/release/escrow_factory.wasm

echo "📤 Uploading escrow-instance WASM to testnet..."
INSTANCE_HASH=$(soroban contract upload \
  --wasm $INSTANCE_WASM \
  --network testnet \
  --source $STELLAR_DEPLOYER_KEY)
echo "  Instance WASM hash: $INSTANCE_HASH"

echo "🚀 Deploying escrow-factory contract..."
FACTORY_ID=$(soroban contract deploy \
  --wasm $FACTORY_WASM \
  --network testnet \
  --source $STELLAR_DEPLOYER_KEY)
echo "  Factory Contract ID: $FACTORY_ID"

echo "⚙️  Initializing factory..."
soroban contract invoke \
  --id $FACTORY_ID \
  --network testnet \
  --source $STELLAR_DEPLOYER_KEY \
  -- initialize \
  --admin $STELLAR_ADMIN_ADDRESS \
  --escrow_wasm_hash $INSTANCE_HASH

echo ""
echo "✅ Deployment complete!"
echo "   FACTORY_CONTRACT_ID=$FACTORY_ID"
echo ""
echo "Add to backend/.env:"
echo "   FACTORY_CONTRACT_ID=$FACTORY_ID"
echo "Add to frontend/.env.local:"
echo "   NEXT_PUBLIC_FACTORY_ID=$FACTORY_ID"
