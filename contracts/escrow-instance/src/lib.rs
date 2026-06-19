#![no_std]

use soroban_sdk::{
    contract, contractimpl, contracttype, symbol_short,
    token, Address, Env, String, Vec,
};

// ─── Types ───────────────────────────────────────────────────────────────────

#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub enum MilestoneStatus {
    Pending,
    Submitted,
    Approved,
    Disputed,
    Released,
}

#[contracttype]
#[derive(Clone, Debug)]
pub struct Milestone {
    pub id: u32,
    pub description: String,
    /// Percentage of total escrow (must sum to 100)
    pub pct: u32,
    pub status: MilestoneStatus,
    pub submitted_at: Option<u64>,
    pub released_at: Option<u64>,
}

#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub enum EscrowStatus {
    Active,
    Completed,
    Cancelled,
    Disputed,
}

#[contracttype]
#[derive(Clone, Debug)]
pub struct EscrowState {
    pub depositor: Address,
    pub beneficiary: Address,
    pub token: Address,
    pub total_amount: i128,
    pub released_amount: i128,
    pub status: EscrowStatus,
    pub milestones: Vec<Milestone>,
    pub arbitrators: Vec<Address>,
    pub dispute_votes: u32,
    pub created_at: u64,
}

// Storage keys
const STATE: soroban_sdk::Symbol = symbol_short!("STATE");

// ─── Contract ────────────────────────────────────────────────────────────────

#[contract]
pub struct EscrowInstance;

#[contractimpl]
impl EscrowInstance {
    /// Called once by the factory after deployment
    pub fn initialize(
        env: Env,
        depositor: Address,
        beneficiary: Address,
        token: Address,
        total_amount: i128,
        milestones: Vec<Milestone>,
        arbitrators: Vec<Address>,
    ) {
        if env.storage().instance().has(&STATE) {
            panic!("already initialized");
        }

        // Validate milestones sum to 100%
        let sum: u32 = milestones.iter().map(|m| m.pct).sum();
        if sum != 100 {
            panic!("milestone percentages must sum to 100");
        }

        // Pull funds from depositor into this contract
        depositor.require_auth();
        let token_client = token::Client::new(&env, &token);
        token_client.transfer(&depositor, &env.current_contract_address(), &total_amount);

        let state = EscrowState {
            depositor,
            beneficiary,
            token,
            total_amount,
            released_amount: 0,
            status: EscrowStatus::Active,
            milestones,
            arbitrators,
            dispute_votes: 0,
            created_at: env.ledger().timestamp(),
        };

        env.storage().instance().set(&STATE, &state);
    }

    /// Beneficiary submits proof for a milestone
    pub fn submit_milestone(env: Env, milestone_id: u32) {
        let mut state: EscrowState = env.storage().instance().get(&STATE).unwrap();
        state.beneficiary.require_auth();

        if state.status != EscrowStatus::Active {
            panic!("escrow is not active");
        }

        let mut milestones = state.milestones.clone();
        let milestone = milestones.get(milestone_id).expect("milestone not found");

        if milestone.status != MilestoneStatus::Pending {
            panic!("milestone is not pending");
        }

        let mut updated = milestone.clone();
        updated.status = MilestoneStatus::Submitted;
        updated.submitted_at = Some(env.ledger().timestamp());
        milestones.set(milestone_id, updated);

        state.milestones = milestones;
        env.storage().instance().set(&STATE, &state);

        env.events().publish(
            (symbol_short!("SUBMITTED"), state.beneficiary),
            milestone_id,
        );
    }

    /// Depositor approves a submitted milestone → releases funds
    pub fn approve_milestone(env: Env, milestone_id: u32) {
        let mut state: EscrowState = env.storage().instance().get(&STATE).unwrap();
        state.depositor.require_auth();

        let mut milestones = state.milestones.clone();
        let milestone = milestones.get(milestone_id).expect("milestone not found");

        if milestone.status != MilestoneStatus::Submitted {
            panic!("milestone not submitted yet");
        }

        // Calculate payout
        let payout = (state.total_amount * milestone.pct as i128) / 100;

        // Transfer to beneficiary
        let token_client = token::Client::new(&env, &state.token);
        token_client.transfer(
            &env.current_contract_address(),
            &state.beneficiary,
            &payout,
        );

        let mut updated = milestone.clone();
        updated.status = MilestoneStatus::Released;
        updated.released_at = Some(env.ledger().timestamp());
        milestones.set(milestone_id, updated);

        state.milestones = milestones;
        state.released_amount += payout;

        // Check if all milestones are released
        let all_done = state
            .milestones
            .iter()
            .all(|m| m.status == MilestoneStatus::Released);
        if all_done {
            state.status = EscrowStatus::Completed;
        }

        env.storage().instance().set(&STATE, &state);

        env.events().publish(
            (symbol_short!("RELEASED"), state.depositor),
            (milestone_id, payout),
        );
    }

    /// Either party opens a dispute on a milestone
    pub fn raise_dispute(env: Env, caller: Address, milestone_id: u32) {
        caller.require_auth();
        let mut state: EscrowState = env.storage().instance().get(&STATE).unwrap();

        if caller != state.depositor && caller != state.beneficiary {
            panic!("only depositor or beneficiary can raise dispute");
        }

        let mut milestones = state.milestones.clone();
        let milestone = milestones.get(milestone_id).expect("milestone not found");

        if milestone.status != MilestoneStatus::Submitted {
            panic!("can only dispute submitted milestones");
        }

        let mut updated = milestone.clone();
        updated.status = MilestoneStatus::Disputed;
        milestones.set(milestone_id, updated);

        state.milestones = milestones;
        state.status = EscrowStatus::Disputed;
        env.storage().instance().set(&STATE, &state);
    }

    /// Arbitrator votes to resolve a dispute (3-of-5 majority releases funds)
    pub fn arbitrate(env: Env, arbitrator: Address, milestone_id: u32, release: bool) {
        arbitrator.require_auth();
        let mut state: EscrowState = env.storage().instance().get(&STATE).unwrap();

        // Verify caller is an approved arbitrator
        if !state.arbitrators.contains(&arbitrator) {
            panic!("not an approved arbitrator");
        }

        if release {
            state.dispute_votes += 1;
            // 3-of-5 majority
            if state.dispute_votes >= 3 {
                let milestone = state.milestones.get(milestone_id).unwrap();
                let payout = (state.total_amount * milestone.pct as i128) / 100;

                let token_client = token::Client::new(&env, &state.token);
                token_client.transfer(
                    &env.current_contract_address(),
                    &state.beneficiary,
                    &payout,
                );

                let mut milestones = state.milestones.clone();
                let mut updated = milestone.clone();
                updated.status = MilestoneStatus::Released;
                updated.released_at = Some(env.ledger().timestamp());
                milestones.set(milestone_id, updated);

                state.milestones = milestones;
                state.released_amount += payout;
                state.status = EscrowStatus::Active;
                state.dispute_votes = 0;
            }
        }

        env.storage().instance().set(&STATE, &state);
    }

    /// Read escrow state
    pub fn get_state(env: Env) -> EscrowState {
        env.storage().instance().get(&STATE).unwrap()
    }

    /// Depositor cancels (only if no milestones submitted yet)
    pub fn cancel(env: Env) {
        let mut state: EscrowState = env.storage().instance().get(&STATE).unwrap();
        state.depositor.require_auth();

        let any_submitted = state
            .milestones
            .iter()
            .any(|m| m.status != MilestoneStatus::Pending);

        if any_submitted {
            panic!("cannot cancel after work has begun");
        }

        // Refund depositor
        let refund = state.total_amount - state.released_amount;
        let token_client = token::Client::new(&env, &state.token);
        token_client.transfer(&env.current_contract_address(), &state.depositor, &refund);

        state.status = EscrowStatus::Cancelled;
        env.storage().instance().set(&STATE, &state);
    }
}
