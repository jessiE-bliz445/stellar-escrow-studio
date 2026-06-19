#![no_std]

use soroban_sdk::{
    contract, contractimpl, contracttype, symbol_short,
    Address, Bytes, BytesN, Env, Map, String, Vec,
};

// ─── Storage Keys ────────────────────────────────────────────────────────────

const ADMIN: soroban_sdk::Symbol = symbol_short!("ADMIN");
const ESCROW_WASM: soroban_sdk::Symbol = symbol_short!("WASM");
const ESCROWS: soroban_sdk::Symbol = symbol_short!("ESCROWS");
const COUNT: soroban_sdk::Symbol = symbol_short!("COUNT");

// ─── Types ───────────────────────────────────────────────────────────────────

#[contracttype]
#[derive(Clone, Debug)]
pub struct EscrowRecord {
    pub id: u64,
    pub contract_id: Address,
    pub depositor: Address,
    pub beneficiary: Address,
    pub created_at: u64,
    pub metadata: String,
}

#[contracttype]
#[derive(Clone, Debug)]
pub struct CreateEscrowParams {
    pub beneficiary: Address,
    /// USDC amount in stroops
    pub amount: i128,
    /// JSON string describing milestones
    pub milestones: String,
    /// Abitrators for dispute resolution (min 3, max 5)
    pub arbitrators: Vec<Address>,
    pub metadata: String,
}

// ─── Contract ────────────────────────────────────────────────────────────────

#[contract]
pub struct EscrowFactory;

#[contractimpl]
impl EscrowFactory {
    /// Initialize the factory. Called once after deployment.
    pub fn initialize(env: Env, admin: Address, escrow_wasm_hash: BytesN<32>) {
        if env.storage().instance().has(&ADMIN) {
            panic!("already initialized");
        }
        env.storage().instance().set(&ADMIN, &admin);
        env.storage().instance().set(&ESCROW_WASM, &escrow_wasm_hash);
        env.storage().instance().set(&COUNT, &0u64);
    }

    /// Deploy a new escrow instance. Depositor must be the caller.
    pub fn create_escrow(env: Env, depositor: Address, params: CreateEscrowParams) -> Address {
        depositor.require_auth();

        // Validate arbitrators count
        let arb_count = params.arbitrators.len();
        if arb_count < 3 || arb_count > 5 {
            panic!("arbitrators must be between 3 and 5");
        }

        let wasm_hash: BytesN<32> = env.storage().instance().get(&ESCROW_WASM).unwrap();

        // Deploy escrow instance via uploading wasm
        let salt = env.crypto().sha256(&Bytes::from_slice(
            &env,
            &env.ledger().sequence().to_be_bytes(),
        ));

        let escrow_contract_id = env
            .deployer()
            .with_current_contract(salt)
            .deploy_v2(wasm_hash, ());

        // Track the new escrow
        let id: u64 = env.storage().instance().get(&COUNT).unwrap_or(0);
        let record = EscrowRecord {
            id,
            contract_id: escrow_contract_id.clone(),
            depositor: depositor.clone(),
            beneficiary: params.beneficiary.clone(),
            created_at: env.ledger().timestamp(),
            metadata: params.metadata,
        };

        let mut escrows: Map<u64, EscrowRecord> = env
            .storage()
            .instance()
            .get(&ESCROWS)
            .unwrap_or(Map::new(&env));

        escrows.set(id, record);
        env.storage().instance().set(&ESCROWS, &escrows);
        env.storage().instance().set(&COUNT, &(id + 1));

        // Emit creation event
        env.events().publish(
            (symbol_short!("CREATED"), depositor),
            (id, escrow_contract_id.clone()),
        );

        escrow_contract_id
    }

    /// Get all escrows for a depositor
    pub fn get_escrows_by_depositor(env: Env, depositor: Address) -> Vec<EscrowRecord> {
        let escrows: Map<u64, EscrowRecord> = env
            .storage()
            .instance()
            .get(&ESCROWS)
            .unwrap_or(Map::new(&env));

        let mut result = Vec::new(&env);
        for (_, record) in escrows.iter() {
            if record.depositor == depositor {
                result.push_back(record);
            }
        }
        result
    }

    /// Get a single escrow record by ID
    pub fn get_escrow(env: Env, id: u64) -> Option<EscrowRecord> {
        let escrows: Map<u64, EscrowRecord> = env
            .storage()
            .instance()
            .get(&ESCROWS)
            .unwrap_or(Map::new(&env));
        escrows.get(id)
    }

    /// Total number of escrows ever created
    pub fn escrow_count(env: Env) -> u64 {
        env.storage().instance().get(&COUNT).unwrap_or(0)
    }

    /// Admin: upgrade the escrow wasm hash used for new deployments
    pub fn upgrade_escrow_wasm(env: Env, new_wasm_hash: BytesN<32>) {
        let admin: Address = env.storage().instance().get(&ADMIN).unwrap();
        admin.require_auth();
        env.storage().instance().set(&ESCROW_WASM, &new_wasm_hash);
    }
}

// ─── Tests ───────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;
    use soroban_sdk::testutils::{Address as _, Ledger};
    use soroban_sdk::Env;

    #[test]
    fn test_initialize() {
        let env = Env::default();
        let contract_id = env.register_contract(None, EscrowFactory);
        let client = EscrowFactoryClient::new(&env, &contract_id);

        let admin = Address::generate(&env);
        let wasm_hash = BytesN::from_array(&env, &[0u8; 32]);

        client.initialize(&admin, &wasm_hash);
        assert_eq!(client.escrow_count(), 0);
    }
}
