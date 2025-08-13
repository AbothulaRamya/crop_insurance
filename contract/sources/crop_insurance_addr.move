module crop_insurance_addr::CropInsurance {
    use aptos_framework::signer;
    use aptos_framework::coin;
    use aptos_framework::aptos_coin::AptosCoin;
    use aptos_framework::timestamp;
    use std::error;
    use std::vector;
    use std::string::{Self, String};
    use std::option;

    // Error codes
    const E_FARMER_NOT_FOUND: u64 = 1;
    const E_FARMER_ALREADY_EXISTS: u64 = 2;
    const E_POLICY_NOT_FOUND: u64 = 3;
    const E_POLICY_ALREADY_EXISTS: u64 = 4;
    const E_INSUFFICIENT_PREMIUM: u64 = 5;
    const E_POLICY_EXPIRED: u64 = 6;
    const E_POLICY_ALREADY_CLAIMED: u64 = 7;
    const E_NOT_AUTHORIZED: u64 = 8;
    const E_INVALID_WEATHER_DATA: u64 = 9;
    const E_POLICY_NOT_ACTIVE: u64 = 10;
    const E_INSUFFICIENT_FUNDS: u64 = 11;

    // Weather risk thresholds
    const DROUGHT_THRESHOLD_MM: u64 = 50; // Less than 50mm in 30 days triggers drought payout
    const FLOOD_THRESHOLD_MM: u64 = 200; // More than 200mm in 7 days triggers flood payout
    const MIN_TEMP_THRESHOLD: u64 = 5; // Below 5°C triggers frost payout
    const MAX_TEMP_THRESHOLD: u64 = 45; // Above 45°C triggers heat damage payout

    // Policy status
    const STATUS_ACTIVE: u8 = 1;
    const STATUS_CLAIMED: u8 = 2;
    const STATUS_EXPIRED: u8 = 3;

    /// Farmer profile struct
    struct Farmer has key, store {
        name: String,
        location: String,
        contact: String,
        farm_size_hectares: u64,
        registration_date: u64,
        total_policies: u64,
        is_verified: bool,
    }

    /// Weather data struct from oracle
    struct WeatherData has store, drop {
        temperature_celsius: u64,
        rainfall_mm: u64,
        humidity_percent: u64,
        timestamp: u64,
        location: String,
    }

    /// Crop insurance policy
    struct Policy has store, drop {
        policy_id: String,
        farmer: address,
        crop_type: String,
        coverage_amount: u64,
        premium_paid: u64,
        start_date: u64,
        end_date: u64,
        location: String,
        farm_size: u64,
        status: u8,
        weather_conditions: vector<WeatherData>,
        payout_amount: u64,
        risk_score: u64, // 1-100 scale
    }

    /// Policy registry to handle multiple policies per farmer
    struct PolicyRegistry has key {
        policies: vector<Policy>,
        next_policy_id: u64,
    }

    /// Global insurance pool
    struct InsurancePool has key {
        total_premium_collected: u64,
        total_payouts_made: u64,
        active_policies: u64,
        admin_address: address,
    }

    /// Oracle permissions
    struct OracleCapability has key {
        authorized_oracles: vector<address>,
    }

    /// Initialize the insurance platform
    public entry fun initialize(admin: &signer) {
        let admin_addr = signer::address_of(admin);
        
        // Create insurance pool
        let pool = InsurancePool {
            total_premium_collected: 0,
            total_payouts_made: 0,
            active_policies: 0,
            admin_address: admin_addr,
        };
        move_to(admin, pool);

        // Initialize oracle capabilities
        let oracle_cap = OracleCapability {
            authorized_oracles: vector::singleton(admin_addr),
        };
        move_to(admin, oracle_cap);
    }

    /// Register a new farmer
    public entry fun register_farmer(
        farmer_signer: &signer,
        name: String,
        location: String,
        contact: String,
        farm_size_hectares: u64
    ) {
        let farmer_addr = signer::address_of(farmer_signer);
        assert!(!exists<Farmer>(farmer_addr), error::already_exists(E_FARMER_ALREADY_EXISTS));

        let farmer = Farmer {
            name,
            location,
            contact,
            farm_size_hectares,
            registration_date: timestamp::now_seconds(),
            total_policies: 0,
            is_verified: false,
        };

        // Initialize policy registry for the farmer
        let policy_registry = PolicyRegistry {
            policies: vector::empty<Policy>(),
            next_policy_id: 1,
        };

        move_to(farmer_signer, farmer);
        move_to(farmer_signer, policy_registry);
    }

    /// Create a new crop insurance policy
    public entry fun create_policy(
        farmer_signer: &signer,
        crop_type: String,
        coverage_amount: u64,
        premium_amount: u64,
        duration_days: u64,
        farm_size: u64
    ) acquires Farmer, InsurancePool, PolicyRegistry {
        let farmer_addr = signer::address_of(farmer_signer);
        assert!(exists<Farmer>(farmer_addr), error::not_found(E_FARMER_NOT_FOUND));

        // Check if farmer has sufficient balance for premium
        assert!(coin::balance<AptosCoin>(farmer_addr) >= premium_amount, 
                error::invalid_argument(E_INSUFFICIENT_PREMIUM));

        let farmer = borrow_global_mut<Farmer>(farmer_addr);
        let pool = borrow_global_mut<InsurancePool>(@crop_insurance_addr);
        let policy_registry = borrow_global_mut<PolicyRegistry>(farmer_addr);

        // Transfer premium to admin (insurance pool)
        let premium_coins = coin::withdraw<AptosCoin>(farmer_signer, premium_amount);
        coin::deposit<AptosCoin>(@crop_insurance_addr, premium_coins);

        // Generate unique policy ID
        let policy_id = string::utf8(b"POLICY_");
        let id_str = u64_to_string(policy_registry.next_policy_id);
        string::append(&mut policy_id, id_str);

        // Calculate risk score (simplified - in real implementation would use AI)
        let risk_score = calculate_risk_score(crop_type, farmer.location, farm_size);

        let current_time = timestamp::now_seconds();
        let policy = Policy {
            policy_id,
            farmer: farmer_addr,
            crop_type,
            coverage_amount,
            premium_paid: premium_amount,
            start_date: current_time,
            end_date: current_time + (duration_days * 24 * 60 * 60),
            location: farmer.location,
            farm_size,
            status: STATUS_ACTIVE,
            weather_conditions: vector::empty<WeatherData>(),
            payout_amount: 0,
            risk_score,
        };

        // Add policy to registry
        vector::push_back(&mut policy_registry.policies, policy);
        policy_registry.next_policy_id = policy_registry.next_policy_id + 1;

        // Update farmer and pool statistics
        farmer.total_policies = farmer.total_policies + 1;
        pool.total_premium_collected = pool.total_premium_collected + premium_amount;
        pool.active_policies = pool.active_policies + 1;
    }

    /// Oracle function to submit weather data and trigger payouts
    public entry fun submit_weather_data(
        oracle: &signer,
        farmer_addr: address,
        policy_id: String,
        temperature_celsius: u64,
        rainfall_mm: u64,
        humidity_percent: u64,
        location: String
    ) acquires PolicyRegistry, OracleCapability {
        let oracle_addr = signer::address_of(oracle);
        let oracle_cap = borrow_global<OracleCapability>(@crop_insurance_addr);
        
        // Verify oracle is authorized
        assert!(vector::contains(&oracle_cap.authorized_oracles, &oracle_addr), 
                error::permission_denied(E_NOT_AUTHORIZED));

        assert!(exists<PolicyRegistry>(farmer_addr), error::not_found(E_POLICY_NOT_FOUND));

        let policy_registry = borrow_global_mut<PolicyRegistry>(farmer_addr);
        let policy_index = find_policy_by_id(&policy_registry.policies, &policy_id);
        assert!(policy_index < vector::length(&policy_registry.policies), error::not_found(E_POLICY_NOT_FOUND));

        let policy = vector::borrow_mut(&mut policy_registry.policies, policy_index);
        assert!(policy.status == STATUS_ACTIVE, error::invalid_state(E_POLICY_NOT_ACTIVE));
        assert!(timestamp::now_seconds() <= policy.end_date, error::invalid_state(E_POLICY_EXPIRED));

        // Add weather data
        let weather_data = WeatherData {
            temperature_celsius,
            rainfall_mm,
            humidity_percent,
            timestamp: timestamp::now_seconds(),
            location,
        };
        vector::push_back(&mut policy.weather_conditions, weather_data);

        // Check if conditions trigger a payout
        // if (should_trigger_payout(policy)) {
        //     execute_payout(farmer_addr, policy);
        // };
    }

    /// Separate admin function to process payouts (to handle signer requirements)
    public entry fun process_payout(
        admin: &signer,
        farmer_addr: address,
        policy_id: String
    ) acquires PolicyRegistry, InsurancePool {
        let admin_addr = signer::address_of(admin);
        assert!(admin_addr == @crop_insurance_addr, error::permission_denied(E_NOT_AUTHORIZED));

        assert!(exists<PolicyRegistry>(farmer_addr), error::not_found(E_POLICY_NOT_FOUND));
        let policy_registry = borrow_global_mut<PolicyRegistry>(farmer_addr);
        let policy_index = find_policy_by_id(&policy_registry.policies, &policy_id);
        assert!(policy_index < vector::length(&policy_registry.policies), error::not_found(E_POLICY_NOT_FOUND));

        let policy = vector::borrow_mut(&mut policy_registry.policies, policy_index);
        assert!(policy.status == STATUS_ACTIVE, error::invalid_state(E_POLICY_NOT_ACTIVE));

        // Check if conditions warrant payout
        if (should_trigger_payout(policy)) {
            let pool = borrow_global_mut<InsurancePool>(@crop_insurance_addr);
            let payout_amount = calculate_payout_amount(policy);
            
            // Ensure admin has sufficient funds
            assert!(coin::balance<AptosCoin>(@crop_insurance_addr) >= payout_amount, 
                    error::invalid_state(E_INSUFFICIENT_FUNDS));

            // Transfer payout to farmer
            let payout_coins = coin::withdraw<AptosCoin>(admin, payout_amount);
            coin::deposit<AptosCoin>(farmer_addr, payout_coins);

            // Update policy and pool
            policy.status = STATUS_CLAIMED;
            policy.payout_amount = payout_amount;
            pool.total_payouts_made = pool.total_payouts_made + payout_amount;
            pool.active_policies = pool.active_policies - 1;
        };
    }

    /// Helper function to find policy by ID
    fun find_policy_by_id(policies: &vector<Policy>, policy_id: &String): u64 {
        let i = 0;
        let len = vector::length(policies);
        while (i < len) {
            let policy = vector::borrow(policies, i);
            if (policy.policy_id == *policy_id) {
                return i
            };
            i = i + 1;
        };
        len // Return length if not found (invalid index)
    }

    /// Convert u64 to string - Helper function
    fun u64_to_string(value: u64): String {
        if (value == 0) {
            return string::utf8(b"0")
        };
        
        let bytes = vector::empty<u8>();
        let temp = value;
        
        while (temp > 0) {
            let digit = ((temp % 10) as u8) + 48; // ASCII '0' is 48
            vector::push_back(&mut bytes, digit);
            temp = temp / 10;
        };
        
        vector::reverse(&mut bytes);
        string::utf8(bytes)
    }

    /// Check if weather conditions warrant a payout
    fun should_trigger_payout(policy: &Policy): bool {
        let weather_len = vector::length(&policy.weather_conditions);
        if (weather_len == 0) return false;

        let latest_weather = vector::borrow(&policy.weather_conditions, weather_len - 1);

        // Check for various weather risks
        let drought_risk = check_drought_condition(policy);
        let flood_risk = latest_weather.rainfall_mm > FLOOD_THRESHOLD_MM;
        let frost_risk = latest_weather.temperature_celsius < MIN_TEMP_THRESHOLD;
        let heat_risk = latest_weather.temperature_celsius > MAX_TEMP_THRESHOLD;

        drought_risk || flood_risk || frost_risk || heat_risk
    }

    /// Check for drought conditions (simplified - checks last 30 days)
    fun check_drought_condition(policy: &Policy): bool {
        let weather_len = vector::length(&policy.weather_conditions);
        if (weather_len < 30) return false;

        let total_rainfall = 0u64;
        let i = if (weather_len >= 30) weather_len - 30 else 0;
        
        while (i < weather_len) {
            let weather = vector::borrow(&policy.weather_conditions, i);
            total_rainfall = total_rainfall + weather.rainfall_mm;
            i = i + 1;
        };

        total_rainfall < DROUGHT_THRESHOLD_MM
    }

    /// Calculate payout amount (simplified logic)
    fun calculate_payout_amount(policy: &Policy): u64 {
        // Base payout is 80% of coverage amount
        // Could be enhanced with more sophisticated risk models
        (policy.coverage_amount * 80) / 100
    }

    /// Calculate risk score for a farm (simplified)
    fun calculate_risk_score(crop_type: String, location: String, farm_size: u64): u64 {
        // Simplified risk calculation - in real implementation would use AI/ML
        let base_risk = 50u64;
        
        // Adjust based on crop type (simplified)
        if (crop_type == string::utf8(b"rice")) {
            base_risk = base_risk + 10;
        } else if (crop_type == string::utf8(b"wheat")) {
            base_risk = base_risk + 5;
        };

        // Adjust based on farm size
        if (farm_size > 100) {
            base_risk = base_risk - 5;
        };

        if (base_risk > 100) base_risk = 100;
        base_risk
    }

    // View functions
    #[view]
    public fun get_farmer_info(farmer_addr: address): (String, String, u64, u64, bool) acquires Farmer {
        assert!(exists<Farmer>(farmer_addr), error::not_found(E_FARMER_NOT_FOUND));
        let farmer = borrow_global<Farmer>(farmer_addr);
        (farmer.name, farmer.location, farmer.farm_size_hectares, farmer.total_policies, farmer.is_verified)
    }

    #[view]
    public fun get_policy_info(farmer_addr: address, policy_id: String): (String, String, u64, u64, u8, u64) acquires PolicyRegistry {
        assert!(exists<PolicyRegistry>(farmer_addr), error::not_found(E_POLICY_NOT_FOUND));
        let policy_registry = borrow_global<PolicyRegistry>(farmer_addr);
        let policy_index = find_policy_by_id(&policy_registry.policies, &policy_id);
        assert!(policy_index < vector::length(&policy_registry.policies), error::not_found(E_POLICY_NOT_FOUND));
        
        let policy = vector::borrow(&policy_registry.policies, policy_index);
        (policy.policy_id, policy.crop_type, policy.coverage_amount, policy.premium_paid, policy.status, policy.payout_amount)
    }

    #[view]
    public fun get_pool_stats(): (u64, u64, u64) acquires InsurancePool {
        let pool = borrow_global<InsurancePool>(@crop_insurance_addr);
        (pool.total_premium_collected, pool.total_payouts_made, pool.active_policies)
    }

    #[view]
    public fun get_latest_weather(farmer_addr: address, policy_id: String): (u64, u64, u64, u64) acquires PolicyRegistry {
        assert!(exists<PolicyRegistry>(farmer_addr), error::not_found(E_POLICY_NOT_FOUND));
        let policy_registry = borrow_global<PolicyRegistry>(farmer_addr);
        let policy_index = find_policy_by_id(&policy_registry.policies, &policy_id);
        assert!(policy_index < vector::length(&policy_registry.policies), error::not_found(E_POLICY_NOT_FOUND));
        
        let policy = vector::borrow(&policy_registry.policies, policy_index);
        let weather_len = vector::length(&policy.weather_conditions);
        
        if (weather_len == 0) {
            return (0, 0, 0, 0)
        };

        let latest_weather = vector::borrow(&policy.weather_conditions, weather_len - 1);
        (latest_weather.temperature_celsius, latest_weather.rainfall_mm, latest_weather.humidity_percent, latest_weather.timestamp)
    }

    #[view]
    public fun get_farmer_policies(farmer_addr: address): vector<String> acquires PolicyRegistry {
        assert!(exists<PolicyRegistry>(farmer_addr), error::not_found(E_FARMER_NOT_FOUND));
        let policy_registry = borrow_global<PolicyRegistry>(farmer_addr);
        let policy_ids = vector::empty<String>();
        
        let i = 0;
        let len = vector::length(&policy_registry.policies);
        while (i < len) {
            let policy = vector::borrow(&policy_registry.policies, i);
            vector::push_back(&mut policy_ids, policy.policy_id);
            i = i + 1;
        };
        
        policy_ids
    }

    /// Admin function to add authorized oracle
    public entry fun add_oracle(admin: &signer, oracle_addr: address) acquires OracleCapability {
        assert!(signer::address_of(admin) == @crop_insurance_addr, error::permission_denied(E_NOT_AUTHORIZED));
        let oracle_cap = borrow_global_mut<OracleCapability>(@crop_insurance_addr);
        if (!vector::contains(&oracle_cap.authorized_oracles, &oracle_addr)) {
            vector::push_back(&mut oracle_cap.authorized_oracles, oracle_addr);
        };
    }

    /// Admin function to verify farmer
    public entry fun verify_farmer(admin: &signer, farmer_addr: address) acquires Farmer {
        assert!(signer::address_of(admin) == @crop_insurance_addr, error::permission_denied(E_NOT_AUTHORIZED));
        assert!(exists<Farmer>(farmer_addr), error::not_found(E_FARMER_NOT_FOUND));
        let farmer = borrow_global_mut<Farmer>(farmer_addr);
        farmer.is_verified = true;
    }
}