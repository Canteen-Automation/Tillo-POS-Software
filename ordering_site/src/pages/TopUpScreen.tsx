import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Wallet, ShieldCheck, CheckCircle, CreditCard, Zap } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import Header from '../components/Header';
import { payAndVerify } from '../utils/razorpay';
import './TopUpScreen.css';

const TopUpScreen: React.FC = () => {
  const navigate = useNavigate();
  const { user, refreshUser } = useAuth();
  const [amount, setAmount] = useState<string>('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [creditedAmount, setCreditedAmount] = useState<number>(0);

  const presets = [50, 100, 200, 500];

  const handleTopUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    
    const parsedAmount = parseFloat(amount);
    if (isNaN(parsedAmount) || parsedAmount < 50) {
      setError('Minimum top up amount is ₹50.');
      return;
    }

    if (parsedAmount > 5000) {
      setError('Maximum top up limit per transaction is ₹5,000.');
      return;
    }

    if (!Number.isInteger(parsedAmount)) {
      setError('Please enter a whole number amount (no paise).');
      return;
    }

    setIsProcessing(true);
    setError(null);

    try {
      const result = await payAndVerify({
        purpose: 'WALLET_TOPUP',
        amount: parsedAmount
      });

      if (result.success && (result.type === 'WALLET_TOPUP' || result.purpose === 'WALLET_TOPUP')) {
        setCreditedAmount(parsedAmount);
        setSuccess(true);
        await refreshUser();
        setTimeout(() => {
          navigate('/wallet');
        }, 2200);
      } else {
        setError(result.message || 'Payment succeeded but wallet was not credited. Contact support with your payment ID.');
      }
    } catch (err: any) {
      console.error('Top up error:', err);
      if (err?.message === 'Payment cancelled') {
        setError('Payment was cancelled. No tokens were added.');
      } else {
        setError(err?.message || 'Connection error. Please try again.');
      }
    } finally {
      setIsProcessing(false);
    }
  };

  if (success) {
    return (
      <div className="container topup-page">
        <div className="topup-success-overlay">
          <div className="topup-success-icon">
            <CheckCircle size={64} color="var(--primary)" />
          </div>
          <h2 className="topup-success-title">
            Top Up Successful!
          </h2>
          <p className="topup-success-amount">
            🅡{creditedAmount.toLocaleString()} Ritz tokens have been added to your wallet.
          </p>
          <div className="topup-success-redirect">
            Redirecting to your wallet...
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container topup-page">
      <Header title="Top Up Tokens" showCart={false} />
      
      <main style={{ padding: '20px' }}>
        <button 
          onClick={() => navigate(-1)} 
          className="topup-back-btn"
        >
          <ArrowLeft size={16} />
          <span>Back</span>
        </button>

        {/* Balance Card */}
        <div className="topup-balance-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
            <div className="balance-label">Current Balance</div>
            <Wallet size={20} style={{ opacity: 0.7 }} />
          </div>
          <div className="balance-amount">🅡{(user?.ritzTokenBalance || 0).toLocaleString()}</div>
        </div>

        {/* Razorpay Info */}
        <div className="razorpay-info-banner">
          <CreditCard size={20} className="banner-icon" />
          <div className="banner-text">
            <strong>Pay securely with Razorpay</strong>
            UPI, cards &amp; netbanking. Tokens are credited only after payment succeeds.
          </div>
        </div>

        <form onSubmit={handleTopUp} className="topup-form">
          <div>
            <label>Enter Top Up Amount (₹)</label>
            <div className="amount-input-wrapper">
              <span className="currency-symbol">₹</span>
              <input 
                type="number"
                value={amount}
                onChange={(e) => {
                  setAmount(e.target.value);
                  setError(null);
                }}
                placeholder="0"
                min="50"
                max="5000"
                step="1"
                required
              />
            </div>
            {amount && Number(amount) > 0 && (
              <div className="conversion-hint">
                <Zap size={12} />
                <span>₹{Number(amount).toLocaleString()}</span>
                <span className="equals-sign">=</span>
                <span>🅡{Number(amount).toLocaleString()} Ritz Tokens</span>
              </div>
            )}
          </div>

          <div>
            <span className="presets-label">Quick Add Presets</span>
            <div className="presets-grid">
              {presets.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setAmount(preset.toString());
                    setError(null);
                  }}
                  className={`preset-btn ${amount === preset.toString() ? 'active' : ''}`}
                >
                  +₹{preset}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div className="topup-error">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={isProcessing || !amount}
            className={`topup-submit-btn ${isProcessing ? 'processing' : ''}`}
          >
            {isProcessing ? 'Processing Payment...' : `Pay ₹${amount || '0'} & Top Up`}
          </button>
        </form>

        <div className="topup-security-footer">
          <ShieldCheck size={14} />
          <span>Secured by Razorpay · 1 Ritz Token = ₹1.00</span>
        </div>
      </main>
    </div>
  );
};

export default TopUpScreen;
