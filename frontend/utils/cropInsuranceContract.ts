import { aptosClient } from './aptosClient';
import { Account, Aptos, TypeTag } from "@aptos-labs/ts-sdk";
import { CONTRACT_ADDRESS } from '@/constants';

export class CropInsuranceContract {
  private client: Aptos;

  constructor() {
    this.client = aptosClient();
  }

  private async buildAndSubmitTransaction(
    account: Account,
    functionName: string,
    args: any[]
  ) {
    const transaction = await this.client.transaction.build.simple({
      sender: account.accountAddress,
      data: {
        function: `${CONTRACT_ADDRESS}::CropInsurance::${functionName}`,
        typeArguments: [],
        functionArguments: args
      }
    });

    const pendingTx = await this.client.transaction.submit.simple({ 
      sender: account, 
      transaction 
    });

    await this.client.waitForTransaction({ transactionHash: pendingTx.hash });
    return pendingTx;
  }

  async registerFarmer(
    account: Account,
    name: string,
    location: string,
    contact: string,
    farmSizeHectares: number
  ) {
    try {
      return await this.buildAndSubmitTransaction(
        account,
        'register_farmer',
        [name, location, contact, farmSizeHectares]
      );
    } catch (error) {
      console.error('Error registering farmer:', error);
      throw error;
    }
  }

  async createPolicy(
    account: Account,
    cropType: string,
    coverageAmount: number,
    premiumAmount: number,
    durationDays: number,
    farmSize: number
  ) {
    try {
      return await this.buildAndSubmitTransaction(
        account,
        'create_policy',
        [cropType, coverageAmount, premiumAmount, durationDays, farmSize]
      );
    } catch (error) {
      console.error('Error creating policy:', error);
      throw error;
    }
  }

  async getFarmerInfo(farmerAddress: string) {
    try {
      const result = await this.client.view({
        payload: {
          function: `${CONTRACT_ADDRESS}::CropInsurance::get_farmer_info`,
          typeArguments: [],
          functionArguments: [farmerAddress]
        }
      });

      const [name, location, farmSizeHectares, totalPolicies, isVerified] = result;
      
      return {
        name,
        location,
        farmSizeHectares: Number(farmSizeHectares),
        totalPolicies: Number(totalPolicies),
        isVerified
      };
    } catch (error) {
      console.error('Error getting farmer info:', error);
      throw error;
    }
  }

  async getPolicyInfo(farmerAddress: string, policyId: string) {
    try {
      const result = await this.client.view({
        payload: {
          function: `${CONTRACT_ADDRESS}::CropInsurance::get_policy_info`,
          typeArguments: [],
          functionArguments: [farmerAddress, policyId]
        }
      });

      const [id, cropType, coverageAmount, premiumPaid, status, payoutAmount] = result;
      
      return {
        id,
        cropType,
        coverageAmount: Number(coverageAmount),
        premiumPaid: Number(premiumPaid),
        status: Number(status),
        payoutAmount: Number(payoutAmount)
      };
    } catch (error) {
      console.error('Error getting policy info:', error);
      throw error;
    }
  }

  async getFarmerPolicies(farmerAddress: string) {
    try {
      const result = await this.client.view({
        payload: {
          function: `${CONTRACT_ADDRESS}::CropInsurance::get_farmer_policies`,
          typeArguments: [],
          functionArguments: [farmerAddress]
        }
      });

      return result;
    } catch (error) {
      console.error('Error getting farmer policies:', error);
      throw error;
    }
  }

  async getLatestWeather(farmerAddress: string, policyId: string) {
    try {
      const result = await this.client.view({
        payload: {
          function: `${CONTRACT_ADDRESS}::CropInsurance::get_latest_weather`,
          typeArguments: [],
          functionArguments: [farmerAddress, policyId]
        }
      });

      const [temperature, rainfall, humidity, timestamp] = result;
      
      return {
        temperature: Number(temperature),
        rainfall: Number(rainfall),
        humidity: Number(humidity),
        timestamp: Number(timestamp)
      };
    } catch (error) {
      console.error('Error getting latest weather:', error);
      throw error;
    }
  }

  async getPoolStats() {
    try {
      const result = await this.client.view({
        payload: {
          function: `${CONTRACT_ADDRESS}::CropInsurance::get_pool_stats`,
          typeArguments: [],
          functionArguments: []
        }
      });

      const [totalPremium, totalPayouts, activePolicies] = result;
      
      return {
        totalPremium: Number(totalPremium),
        totalPayouts: Number(totalPayouts),
        activePolicies: Number(activePolicies)
      };
    } catch (error) {
      console.error('Error getting pool stats:', error);
      throw error;
    }
  }
}
