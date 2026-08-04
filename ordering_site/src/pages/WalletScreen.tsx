import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Wallet, PlusCircle, ArrowUpRight, ArrowDownLeft, Calendar } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { authHeaders } from '../utils/razorpay';
import Header from '../components/Header';
import BottomNav from '../components/BottomNav';
import tokenImage from '../assets/display_ritz.webp';
import './WalletScreen.css';

interface Transaction {
  id: number;
  amount: number;
  type: 'TOPUP' | 'SPEND' | 'REFUND';
  description: string;
  timestamp: string;
  referenceId: string;
}

const WalletScreen: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [balance, setBalance] = useState<number>(user?.ritzTokenBalance || 0);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Coupon States
  const [couponCode, setCouponCode] = useState('');
  const [redeemStatus, setRedeemStatus] = useState<{ type: 'success' | 'error' | null; message: string }>({ type: null, message: '' });
  const [isRedeeming, setIsRedeeming] = useState(false);

  useEffect(() => {
    if (user) {
      fetchWalletData();
    }
  }, [user]);

  const fetchWalletData = async () => {
    if (!user) return;
    try {
      setIsLoading(true);
      // Fetch balance
      const balanceRes = await fetch(`http://${window.location.hostname}:8080/api/wallet/balance/${user.id}`, {
        headers: authHeaders()
      });
      if (balanceRes.ok) {
        const balanceData = await balanceRes.json();
        setBalance(balanceData.balance || 0);
      }

      // Fetch transactions
      const txRes = await fetch(`http://${window.location.hostname}:8080/api/wallet/transactions/${user.id}`, {
        headers: authHeaders()
      });
      if (txRes.ok) {
        const txData = await txRes.json();
        setTransactions(txData || []);
      }
    } catch (error) {
      console.error('Error fetching wallet data:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleRedeemCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!couponCode.trim()) return;

    try {
      setIsRedeeming(true);
      setRedeemStatus({ type: null, message: '' });

      const response = await fetch(`http://${window.location.hostname}:8080/api/coupons/redeem`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          code: couponCode.trim(),
          userId: user?.id
        })
      });

      const data = await response.json();
      if (response.ok && data.success) {
        setRedeemStatus({
          type: 'success',
          message: data.message || `Successfully redeemed coupon code!`
        });
        setCouponCode('');
        // Refresh balance and transactions
        fetchWalletData();
      } else {
        setRedeemStatus({
          type: 'error',
          message: data.message || 'Failed to redeem coupon.'
        });
      }
    } catch (error) {
      console.error('Error redeeming coupon:', error);
      setRedeemStatus({
        type: 'error',
        message: 'Something went wrong. Please try again.'
      });
    } finally {
      setIsRedeeming(false);
    }
  };

  return (
    <div className="container wallet-page">
      <Header title="My Wallet" showCart={false} />
      
      <main className="safe-area-bottom" style={{ padding: '20px' }}>
        {/* Balance Card */}
        <div className="wallet-balance-card">
          <div className="wallet-balance-header">
            <span className="wallet-balance-label">Ritz Token Balance</span>
            <Wallet size={20} className="wallet-balance-icon" />
          </div>
          
          <div className="wallet-balance-display">
            <img src={tokenImage} alt="Ritz Token" className="wallet-token-image" />
            <span className="wallet-balance-value">
              🅡{balance.toLocaleString()}
            </span>
          </div>

          <button 
            onClick={() => navigate('/topup')}
            className="wallet-topup-btn"
          >
            <PlusCircle size={18} />
            <span>Top Up Tokens via Razorpay</span>
          </button>
        </div>

        {/* Redeem Coupon Card */}
        <div className="wallet-coupon-card">
          <h4>Redeem Coupon Code</h4>
          <p>Claim promo codes or reward vouchers to instantly credit tokens to your wallet.</p>

          <form onSubmit={handleRedeemCoupon} className="coupon-form">
            <div className="coupon-input-row">
              <input 
                type="text" 
                placeholder="Enter Coupon Code" 
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value)}
                disabled={isRedeeming}
                className="coupon-input"
              />
              <button
                type="submit"
                disabled={isRedeeming || !couponCode.trim()}
                className="coupon-apply-btn"
              >
                {isRedeeming ? 'Redeeming...' : 'Apply'}
              </button>
            </div>

            {redeemStatus.type && (
              <div className={`coupon-status ${redeemStatus.type}`}>
                {redeemStatus.message}
              </div>
            )}
          </form>
        </div>

        {/* Transactions Section */}
        <div>
          <h3 className="wallet-transactions-header">
            Transaction History
          </h3>

          {isLoading ? (
            <div className="wallet-loading-state">
              Loading transactions...
            </div>
          ) : transactions.length === 0 ? (
            <div className="wallet-empty-state">
              No transactions yet. Top up your wallet to get started!
            </div>
          ) : (
            <div className="wallet-transactions-list">
              {transactions.map((tx) => {
                const isCredit = tx.type === 'TOPUP' || tx.type === 'REFUND';
                return (
                  <div key={tx.id} className="wallet-tx-card">
                    <div className="wallet-tx-left">
                      <div className={`wallet-tx-icon ${isCredit ? 'credit' : 'debit'}`}>
                        {isCredit ? <ArrowDownLeft size={20} /> : <ArrowUpRight size={20} />}
                      </div>
                      <div>
                        <div className="wallet-tx-description">
                          {tx.description || (tx.type === 'TOPUP' ? 'Wallet Top Up' : tx.type === 'REFUND' ? 'Refund' : 'Order Payment')}
                        </div>
                        <div className="wallet-tx-meta">
                          <Calendar size={12} />
                          <span>{new Date(tx.timestamp).toLocaleString()}</span>
                          {tx.referenceId && <span className="wallet-tx-ref">• {tx.referenceId}</span>}
                        </div>
                      </div>
                    </div>

                    <div className={`wallet-tx-amount ${isCredit ? 'credit' : 'debit'}`}>
                      {isCredit ? '+' : '-'}🅡{tx.amount.toLocaleString()}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </main>

      <BottomNav />
    </div>
  );
};

export default WalletScreen;
