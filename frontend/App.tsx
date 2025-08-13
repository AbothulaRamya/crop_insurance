import React, { useState, useEffect } from 'react';
import { 
  Cloud, 
  Droplets, 
  Thermometer, 
  Shield, 
  Wallet, 
  Calendar, 
  MapPin, 
  TrendingUp,
  AlertTriangle,
  CheckCircle,
  Clock,
  DollarSign,
  Leaf,
  Sun,
  CloudRain,
  Activity
} from 'lucide-react';
import { CropInsuranceContract } from './utils/cropInsuranceContract';
import { useWallet } from '@aptos-labs/wallet-adapter-react';
import { POLICY_STATUS, CONTRACT } from './constants';
import { WeatherData, Policy, Farmer, PoolStats } from './types';

// Initialize contract instance
const contract = new CropInsuranceContract();
// Default forecast data for display purposes
const DEFAULT_FORECAST = [
  { day: 'Mon', temp: 26, rain: 80 },
  { day: 'Tue', temp: 29, rain: 20 },
  { day: 'Wed', temp: 31, rain: 10 },
  { day: 'Thu', temp: 28, rain: 60 },
  { day: 'Fri', temp: 27, rain: 90 }
];

const mockPolicies = [
  {
    id: 'POL001',
    crop: 'Rice',
    area: '5.2 acres',
    premium: '0.5 APT',
    coverage: '10 APT',
    status: 'Active',
    expiry: '2024-12-15',
    riskLevel: 'Low'
  },
  {
    id: 'POL002',
    crop: 'Wheat',
    area: '3.8 acres',
    premium: '0.3 APT',
    coverage: '8 APT',
    status: 'Pending Payout',
    expiry: '2024-11-30',
    riskLevel: 'High'
  }
];

const CropInsuranceApp = () => {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [newPolicy, setNewPolicy] = useState({
    crop: '',
    area: '',
    location: '',
    coverage: '',
    premiumAmount: 0,
    durationDays: 365
  });
  const [weatherData, setWeatherData] = useState<WeatherData>({
    temperature: 0,
    humidity: 0,
    rainfall: 0,
    windSpeed: 0,
    forecast: []
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [farmer, setFarmer] = useState<Farmer | null>(null);
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [poolStats, setPoolStats] = useState<PoolStats | null>({
    totalPremium: 0,
    totalPayouts: 0,
    activePolicies: 0
  });

  const { account, connect, disconnect, connected, signAndSubmitTransaction } = useWallet();
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    if (connected && account) {
      // Check if current account is admin
      const checkAdmin = async () => {
        setIsAdmin(account.address.toString() === CONTRACT.ADDRESS);
      };
      checkAdmin();
      loadFarmerData();
      loadPoolStats();
    }
  }, [connected, account]);

  const loadFarmerData = async () => {
    if (!account?.address) return;

    try {
      setLoading(true);
      const addr = account.address.toString();
      
      // Try to load farmer info, if not registered, show error
      try {
        const farmerInfo = await contract.getFarmerInfo(addr);
        if (farmerInfo) {
          setFarmer({
            name: farmerInfo.name?.toString() || '',
            location: farmerInfo.location?.toString() || '',
            farmSizeHectares: farmerInfo.farmSizeHectares,
            totalPolicies: farmerInfo.totalPolicies,
            isVerified: !!farmerInfo.isVerified
          });
        }
      } catch (err) {
        console.log('Farmer not registered yet');
        return;
      }

      const farmerPolicies = await contract.getFarmerPolicies(addr);
      
      if (farmerPolicies && Array.isArray(farmerPolicies)) {
        // Load detailed policy info for each policy
        const policyDetails = await Promise.all(
          farmerPolicies.map(async (policyId: any) => {
            try {
              const p = await contract.getPolicyInfo(addr, policyId?.toString() || '');
              return {
                id: p?.id?.toString() || '',
                cropType: p?.cropType?.toString() || '',
                coverageAmount: p?.coverageAmount || 0,
                premiumPaid: p?.premiumPaid || 0,
                status: p?.status || 0,
                payoutAmount: p?.payoutAmount || 0
              };
            } catch (e) {
              console.error('Error loading policy:', e);
              return null;
            }
          })
        );

        setPolicies(policyDetails.filter((p): p is Policy => p !== null));

        // Load weather data for active policies
        const weatherPromises = policyDetails
          .filter((p): p is Policy => p !== null && p.status === POLICY_STATUS.ACTIVE)
          .map(policy => contract.getLatestWeather(addr, policy.id));
        
        try {
          const weatherData = await Promise.all(weatherPromises);
          if (weatherData.length > 0) {
            setWeatherData(prev => ({
              ...prev,
              temperature: weatherData[0].temperature || 0,
              humidity: weatherData[0].humidity || 0,
              rainfall: weatherData[0].rainfall || 0,
              forecast: DEFAULT_FORECAST // Use default forecast for now
            }));
          }
        } catch (e) {
          console.error('Error loading weather data:', e);
        }
      }
    } catch (err) {
      console.error('Error loading farmer data:', err);
      setError('Failed to load farmer data');
    } finally {
      setLoading(false);
    }
  };

  const loadPoolStats = async () => {
    try {
      const stats = await contract.getPoolStats();
      setPoolStats(stats);
    } catch (err) {
      console.error('Error loading pool stats:', err);
    }
  };

  const handleRegisterFarmer = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!account) return;
    
    try {
      setLoading(true);
      await signAndSubmitTransaction({
        sender: account.address,
        data: {
          function: `${CONTRACT.FULL_MODULE}::register_farmer`,
          typeArguments: [],
          functionArguments: [
            'Test Farmer', // TODO: Add form for farmer registration
            'Test Location',
            'test@email.com',
            10
          ]
        }
      });
      await loadFarmerData();
    } catch (err) {
      console.error('Error registering farmer:', err);
      setError('Failed to register farmer');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyPolicy = async (policyId: string) => {
    if (!account || !isAdmin) return;
    
    try {
      setLoading(true);
      await signAndSubmitTransaction({
        sender: account.address,
        data: {
          function: `${CONTRACT.FULL_MODULE}::verify_policy`,
          typeArguments: [],
          functionArguments: [policyId]
        }
      });
      await loadFarmerData();
    } catch (err) {
      console.error('Error verifying policy:', err);
      setError('Failed to verify policy');
    } finally {
      setLoading(false);
    }
  };

  const handleProcessPayout = async (policyId: string) => {
    if (!account || !isAdmin) return;
    
    try {
      setLoading(true);
      await signAndSubmitTransaction({
        sender: account.address,
        data: {
          function: `${CONTRACT.FULL_MODULE}::process_payout`,
          typeArguments: [],
          functionArguments: [account.address, policyId]
        }
      });
      await loadFarmerData();
    } catch (err) {
      console.error('Error processing payout:', err);
      setError('Failed to process payout');
    } finally {
      setLoading(false);
    }
  };

  const handleBuyPolicy = async (policyId: string) => {
    if (!account || !connected) return;
    
    try {
      setLoading(true);
      // Get policy details first
      const policyDetails = await contract.getPolicyInfo(account.address.toString(), policyId);
      
      // Create policy transaction
      await signAndSubmitTransaction({
        sender: account.address,
        data: {
          function: `${CONTRACT.FULL_MODULE}::create_policy`,
          typeArguments: [],
          functionArguments: [
            String(policyDetails.cropType),
            Number(policyDetails.coverageAmount),
            Number(policyDetails.premiumPaid),
            365, // Duration in days
            10 // Farm size in acres
          ]
        }
      });
      
      await loadFarmerData();
      setError('');
    } catch (err) {
      console.error('Error buying policy:', err);
      setError('Failed to buy policy. Make sure you have sufficient APT for the premium.');
    } finally {
      setLoading(false);
    }
  };

  const handleNewPolicySubmit = async (e: React.FormEvent<HTMLButtonElement | HTMLFormElement>) => {
    e.preventDefault();
    if (!account || !connected) return;

    try {
      setLoading(true);
      // Calculate premium as 5% of coverage amount
      const coverageAmount = Number(newPolicy.coverage);
      const premiumAmount = Math.floor(coverageAmount * 0.05);
      const farmSize = Number(newPolicy.area);
      
      await signAndSubmitTransaction({
        sender: account.address,
        data: {
          function: `${CONTRACT.FULL_MODULE}::create_policy`,
          typeArguments: [],
          functionArguments: [
            newPolicy.crop,
            coverageAmount,
            premiumAmount,
            newPolicy.durationDays,
            farmSize
          ]
        }
      });

      setNewPolicy({
        crop: '',
        area: '',
        location: '',
        coverage: '',
        premiumAmount: 0,
        durationDays: 365
      });
      
      await loadFarmerData();
      setError('');
    } catch (err) {
      console.error('Error creating policy:', err);
      setError('Failed to create policy. Make sure you have sufficient APT for the premium.');
    } finally {
      setLoading(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Active': return 'text-green-600 bg-green-100';
      case 'Pending Payout': return 'text-orange-600 bg-orange-100';
      case 'Expired': return 'text-gray-600 bg-gray-100';
      default: return 'text-blue-600 bg-blue-100';
    }
  };

  const getRiskColor = (risk: string) => {
    switch (risk) {
      case 'Low': return 'text-green-600';
      case 'Medium': return 'text-yellow-600';
      case 'High': return 'text-red-600';
      default: return 'text-gray-600';
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-green-50 via-blue-50 to-emerald-50">
      {/* Header */}
      <header className="bg-white/80 backdrop-blur-md border-b border-green-200 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center space-x-3">
              <div className="bg-gradient-to-r from-green-500 to-emerald-500 p-2 rounded-lg">
                <Leaf className="h-6 w-6 text-white" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-gray-900">CropShield</h1>
                <p className="text-xs text-gray-500">Decentralized Insurance</p>
              </div>
            </div>
            
            <nav className="hidden md:flex space-x-8">
              {['dashboard', 'policies', 'weather', 'create'].map((tab) => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={`capitalize px-3 py-2 rounded-lg transition-all ${
                    activeTab === tab 
                      ? 'bg-green-100 text-green-700 font-medium' 
                      : 'text-gray-600 hover:text-green-600'
                  }`}
                >
                  {tab === 'create' ? 'New Policy' : tab}
                </button>
              ))}
            </nav>

            <div className="flex items-center space-x-4">
              {connected ? (
                <div className="flex items-center space-x-3">
                  <div className="text-right">
                    <p className="text-sm font-medium text-gray-900">{account?.address.toString().slice(0, 6)}...{account?.address.toString().slice(-4)}</p>
                    <p className="text-xs text-gray-500">{/* TODO: Add APT balance */}0 APT</p>
                  </div>
                  <button
                    onClick={disconnect}
                    className="bg-red-500 hover:bg-red-600 text-white px-4 py-2 rounded-lg text-sm transition-colors"
                  >
                    Disconnect
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => connect("Petra")}
                  className="bg-gradient-to-r from-green-500 to-emerald-500 hover:from-green-600 hover:to-emerald-600 text-white px-6 py-2 rounded-lg flex items-center space-x-2 transition-all transform hover:scale-105"
                >
                  <Wallet className="h-4 w-4" />
                  <span>Connect Wallet</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {loading && (
          <div className="fixed inset-0 bg-black/20 backdrop-blur-sm flex items-center justify-center z-50">
            <div className="bg-white p-6 rounded-lg shadow-xl">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-green-500 mx-auto"></div>
              <p className="mt-4 text-gray-600">Loading...</p>
            </div>
          </div>
        )}
        
        {error && (
          <div className="mb-6 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded relative" role="alert">
            <strong className="font-bold">Error: </strong>
            <span className="block sm:inline">{error}</span>
            <button
              className="absolute top-0 bottom-0 right-0 px-4 py-3"
              onClick={() => setError('')}
            >
              <span className="sr-only">Dismiss</span>
              <svg className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
              </svg>
            </button>
          </div>
        )}
        {/* Mobile Navigation */}
        <div className="md:hidden mb-6">
          <div className="flex space-x-1 bg-white rounded-lg p-1">
            {['dashboard', 'policies', 'weather', 'create'].map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`flex-1 capitalize px-3 py-2 rounded-md text-sm transition-all ${
                  activeTab === tab 
                    ? 'bg-green-100 text-green-700 font-medium' 
                    : 'text-gray-600'
                }`}
              >
                {tab === 'create' ? 'New' : tab}
              </button>
            ))}
          </div>
        </div>

        {/* Dashboard Tab */}
        {activeTab === 'dashboard' && (
          <div className="space-y-6">
            {/* Stats Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              <div className="bg-white rounded-2xl p-6 shadow-lg border border-green-100 hover:shadow-xl transition-shadow">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-gray-500 text-sm">Total Coverage</p>
                    <p className="text-2xl font-bold text-gray-900">18 APT</p>
                  </div>
                  <Shield className="h-10 w-10 text-green-500" />
                </div>
              </div>
              
              <div className="bg-white rounded-2xl p-6 shadow-lg border border-blue-100 hover:shadow-xl transition-shadow">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-gray-500 text-sm">Active Policies</p>
                    <p className="text-2xl font-bold text-gray-900">2</p>
                  </div>
                  <Calendar className="h-10 w-10 text-blue-500" />
                </div>
              </div>
              
              <div className="bg-white rounded-2xl p-6 shadow-lg border border-orange-100 hover:shadow-xl transition-shadow">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-gray-500 text-sm">Pending Payouts</p>
                    <p className="text-2xl font-bold text-gray-900">1</p>
                  </div>
                  <Clock className="h-10 w-10 text-orange-500" />
                </div>
              </div>
              
              <div className="bg-white rounded-2xl p-6 shadow-lg border border-purple-100 hover:shadow-xl transition-shadow">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-gray-500 text-sm">Total Farm Area</p>
                    <p className="text-2xl font-bold text-gray-900">9.0 acres</p>
                  </div>
                  <MapPin className="h-10 w-10 text-purple-500" />
                </div>
              </div>
            </div>

            {/* Weather Alert */}
            <div className="bg-gradient-to-r from-orange-500 to-red-500 text-white rounded-2xl p-6 shadow-lg">
              <div className="flex items-center space-x-4">
                <AlertTriangle className="h-8 w-8" />
                <div>
                  <h3 className="text-lg font-semibold">Weather Alert</h3>
                  <p className="opacity-90">Low rainfall detected for wheat crop. Payout conditions may be triggered soon.</p>
                </div>
              </div>
            </div>

            {/* Recent Activity */}
            <div className="bg-white rounded-2xl p-6 shadow-lg border border-gray-100">
              <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
                <Activity className="h-5 w-5 mr-2 text-green-500" />
                Recent Activity
              </h3>
              <div className="space-y-4">
                <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                  <div className="flex items-center space-x-3">
                    <CheckCircle className="h-5 w-5 text-green-500" />
                    <div>
                      <p className="font-medium text-gray-900">Policy POL001 Premium Paid</p>
                      <p className="text-sm text-gray-500">2 hours ago</p>
                    </div>
                  </div>
                  <span className="text-green-600 font-medium">0.5 APT</span>
                </div>
                
                <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                  <div className="flex items-center space-x-3">
                    <AlertTriangle className="h-5 w-5 text-orange-500" />
                    <div>
                      <p className="font-medium text-gray-900">Weather Threshold Alert</p>
                      <p className="text-sm text-gray-500">6 hours ago</p>
                    </div>
                  </div>
                  <span className="text-orange-600 font-medium">Wheat Farm</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Policies Tab */}
        {activeTab === 'policies' && (
          <div className="space-y-6">
            <div className="flex justify-between items-center">
              <h2 className="text-2xl font-bold text-gray-900">My Insurance Policies</h2>
              <button 
                onClick={() => setActiveTab('create')}
                className="bg-gradient-to-r from-green-500 to-emerald-500 text-white px-6 py-2 rounded-lg hover:from-green-600 hover:to-emerald-600 transition-all"
              >
                Create New Policy
              </button>
            </div>

            <div className="grid gap-6">
              {mockPolicies.map((policy) => (
                <div key={policy.id} className="bg-white rounded-2xl p-6 shadow-lg border border-gray-100 hover:shadow-xl transition-shadow">
                  <div className="flex justify-between items-start mb-4">
                    <div className="flex items-center space-x-3">
                      <div className="bg-green-100 p-2 rounded-lg">
                        <Leaf className="h-6 w-6 text-green-600" />
                      </div>
                      <div>
                        <h3 className="text-lg font-semibold text-gray-900">{policy.crop} Insurance</h3>
                        <p className="text-gray-500">Policy #{policy.id}</p>
                      </div>
                    </div>
                    <span className={`px-3 py-1 rounded-full text-sm font-medium ${getStatusColor(policy.status)}`}>{policy.status}</span>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
                    <div>
                      <p className="text-gray-500 text-sm">Farm Area</p>
                      <p className="font-semibold text-gray-900">{policy.area}</p>
                    </div>
                    <div>
                      <p className="text-gray-500 text-sm">Premium</p>
                      <p className="font-semibold text-gray-900">{policy.premium}</p>
                    </div>
                    <div>
                      <p className="text-gray-500 text-sm">Coverage</p>
                      <p className="font-semibold text-gray-900">{policy.coverage}</p>
                    </div>
                    <div>
                      <p className="text-gray-500 text-sm">Risk Level</p>
                      <p className={`font-semibold ${getRiskColor(policy.riskLevel)}`}>{policy.riskLevel}</p>
                    </div>
                  </div>

                  <div className="flex justify-between items-center pt-4 border-t border-gray-100">
                    <p className="text-gray-500 text-sm">Expires: {policy.expiry}</p>
                    <div className="flex space-x-2">
                      {isAdmin ? (
                        <>
                          <button 
                            onClick={() => handleVerifyPolicy(policy.id)}
                            className="bg-green-100 text-green-600 hover:bg-green-200 px-3 py-1 rounded-lg text-sm font-medium"
                          >
                            Verify Policy
                          </button>
                          <button 
                            onClick={() => handleProcessPayout(policy.id)}
                            className="bg-blue-100 text-blue-600 hover:bg-blue-200 px-3 py-1 rounded-lg text-sm font-medium"
                          >
                            Process Payout
                          </button>
                        </>
                      ) : policy.status === 'Active' ? (
                        <>
                          <button className="text-green-600 hover:text-green-700 text-sm font-medium">View Details</button>
                          <button className="text-blue-600 hover:text-blue-700 text-sm font-medium">Download NFT</button>
                        </>
                      ) : (
                        <button 
                          onClick={() => handleBuyPolicy(policy.id)}
                          className="bg-green-500 hover:bg-green-600 text-white px-4 py-1 rounded-lg text-sm font-medium"
                        >
                          Buy Now
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Weather Tab */}
        {activeTab === 'weather' && (
          <div className="space-y-6">
            <h2 className="text-2xl font-bold text-gray-900">Weather Data & Predictions</h2>

            {/* Current Weather */}
            <div className="bg-gradient-to-r from-blue-500 to-cyan-500 text-white rounded-2xl p-6 shadow-lg">
              <div className="flex justify-between items-center mb-6">
                <div>
                  <h3 className="text-xl font-semibold">Current Weather</h3>
                  <p className="opacity-90">Vijayawada, Andhra Pradesh</p>
                </div>
                <Sun className="h-12 w-12 opacity-80" />
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="text-center">
                  <Thermometer className="h-6 w-6 mx-auto mb-2 opacity-80" />
                  <p className="text-2xl font-bold">{weatherData.temperature}°C</p>
                  <p className="text-sm opacity-80">Temperature</p>
                </div>
                <div className="text-center">
                  <Droplets className="h-6 w-6 mx-auto mb-2 opacity-80" />
                  <p className="text-2xl font-bold">{weatherData.humidity}%</p>
                  <p className="text-sm opacity-80">Humidity</p>
                </div>
                <div className="text-center">
                  <CloudRain className="h-6 w-6 mx-auto mb-2 opacity-80" />
                  <p className="text-2xl font-bold">{weatherData.rainfall}mm</p>
                  <p className="text-sm opacity-80">Rainfall (24h)</p>
                </div>
                <div className="text-center">
                  <Cloud className="h-6 w-6 mx-auto mb-2 opacity-80" />
                  <p className="text-2xl font-bold">{weatherData.windSpeed} km/h</p>
                  <p className="text-sm opacity-80">Wind Speed</p>
                </div>
              </div>
            </div>

            {/* Weather Forecast */}
            <div className="bg-white rounded-2xl p-6 shadow-lg border border-gray-100">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">5-Day Forecast</h3>
              <div className="grid grid-cols-5 gap-4">
                {weatherData.forecast.map((day, index: number) => (
                  <div key={index} className="text-center p-4 bg-gray-50 rounded-lg">
                    <p className="font-medium text-gray-900 mb-2">{day.day}</p>
                    <Sun className="h-6 w-6 mx-auto mb-2 text-yellow-500" />
                    <p className="text-lg font-bold text-gray-900">{day.temp}°C</p>
                    <p className="text-sm text-blue-600">{day.rain}% rain</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Risk Analysis */}
            <div className="bg-white rounded-2xl p-6 shadow-lg border border-gray-100">
              <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
                <TrendingUp className="h-5 w-5 mr-2 text-purple-500" />
                AI Risk Analysis
              </h3>
              <div className="space-y-4">
                <div className="flex justify-between items-center p-4 bg-green-50 rounded-lg border border-green-200">
                  <div>
                    <p className="font-medium text-gray-900">Rice Crop - Field A</p>
                    <p className="text-sm text-gray-500">Next 30 days prediction</p>
                  </div>
                  <div className="text-right">
                    <span className="text-green-600 font-bold text-lg">Low Risk</span>
                    <p className="text-sm text-gray-500">12% chance of loss</p>
                  </div>
                </div>
                
                <div className="flex justify-between items-center p-4 bg-red-50 rounded-lg border border-red-200">
                  <div>
                    <p className="font-medium text-gray-900">Wheat Crop - Field B</p>
                    <p className="text-sm text-gray-500">Next 30 days prediction</p>
                  </div>
                  <div className="text-right">
                    <span className="text-red-600 font-bold text-lg">High Risk</span>
                    <p className="text-sm text-gray-500">78% chance of loss</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Create Policy Tab */}
        {activeTab === 'create' && (
          <div className="max-w-2xl mx-auto">
            <div className="bg-white rounded-2xl p-8 shadow-lg border border-gray-100">
              <div className="text-center mb-8">
                <div className="bg-gradient-to-r from-green-500 to-emerald-500 p-3 rounded-full w-16 h-16 mx-auto mb-4">
                  <Shield className="h-10 w-10 text-white" />
                </div>
                <h2 className="text-2xl font-bold text-gray-900 mb-2">Create New Insurance Policy</h2>
                <p className="text-gray-500">Protect your crops with blockchain-powered insurance</p>
              </div>

              <div className="space-y-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Crop Type</label>
                  <select 
                    value={newPolicy.crop}
                    onChange={(e) => setNewPolicy({...newPolicy, crop: e.target.value})}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
                    required
                  >
                    <option value="">Select crop type</option>
                    <option value="Rice">Rice</option>
                    <option value="Wheat">Wheat</option>
                    <option value="Cotton">Cotton</option>
                    <option value="Sugarcane">Sugarcane</option>
                    <option value="Maize">Maize</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Farm Area (acres)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={newPolicy.area}
                    onChange={(e) => setNewPolicy({...newPolicy, area: e.target.value})}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
                    placeholder="Enter farm area"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Location</label>
                  <input
                    type="text"
                    value={newPolicy.location}
                    onChange={(e) => setNewPolicy({...newPolicy, location: e.target.value})}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
                    placeholder="Village, District, State"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Coverage Amount (APT)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={newPolicy.coverage}
                    onChange={(e) => setNewPolicy({...newPolicy, coverage: e.target.value})}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
                    placeholder="Enter coverage amount"
                    required
                  />
                </div>

                <div className="bg-gray-50 p-4 rounded-lg">
                  <div className="flex justify-between items-center mb-2">
                    <span className="text-gray-700">Estimated Premium:</span>
                    <span className="font-bold text-gray-900">
                      {newPolicy.coverage ? (parseFloat(newPolicy.coverage) * 0.05).toFixed(2) : '0.00'} APT
                    </span>
                  </div>
                  <p className="text-sm text-gray-500">5% of coverage amount</p>
                </div>

                <button
                  onClick={handleNewPolicySubmit}
                  disabled={!connected}
                  className="w-full bg-gradient-to-r from-green-500 to-emerald-500 hover:from-green-600 hover:to-emerald-600 disabled:from-gray-300 disabled:to-gray-400 text-white font-medium py-3 px-6 rounded-lg transition-all transform hover:scale-105 disabled:transform-none flex items-center justify-center space-x-2"
                >
                  <DollarSign className="h-5 w-5" />
                  <span>{connected ? 'Create Policy & Pay Premium' : 'Connect Wallet First'}</span>
                </button>
              </div>

              <div className="mt-6 p-4 bg-blue-50 rounded-lg border border-blue-200">
                <div className="flex items-start space-x-3">
                  <CheckCircle className="h-5 w-5 text-blue-600 mt-0.5" />
                  <div>
                    <p className="text-sm font-medium text-blue-900">Policy Benefits:</p>
                    <ul className="text-sm text-blue-700 mt-1 space-y-1">
                      <li>• Automatic payouts based on weather data</li>
                      <li>• NFT certificate as proof of insurance</li>
                      <li>• No manual claim process required</li>
                      <li>• Transparent blockchain execution</li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

export default CropInsuranceApp;