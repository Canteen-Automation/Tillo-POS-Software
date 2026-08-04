import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  Wallet, 
  ChevronRight, 
  AlertCircle,
  ShieldCheck,
  PlusCircle,
  CreditCard
} from 'lucide-react';
import tokenImage from '../assets/display_ritz.webp';
import { motion, AnimatePresence } from 'framer-motion';
import Header from '../components/Header';
import StockConflictModal from '../components/StockConflictModal';
import { useCart } from '../contexts/CartContext';
import { useAuth } from '../contexts/AuthContext';
import { useFood } from '../contexts/FoodContext';
import { payAndVerify, authHeaders } from '../utils/razorpay';
import { getApiBaseUrl } from '../utils/api';
import './CheckoutScreen.css';

type PaymentMethod = 'RITZ_TOKEN' | 'RAZORPAY';

const CheckoutScreen: React.FC = () => {
  const navigate = useNavigate();
  const { cart, totalPrice, clearCart, removeFromCart, updateQuantity } = useCart();
  const { user } = useAuth();
  const { refreshData } = useFood();
  const [isProcessing, setIsProcessing] = useState(false);
  const [currentBalance, setCurrentBalance] = useState<number>(user?.ritzTokenBalance || 0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('RAZORPAY');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  
  // Conflict state
  const [stockConflicts, setStockConflicts] = useState<any[]>([]);
  const [showConflictModal, setShowConflictModal] = useState(false);

  useEffect(() => {
    fetchBalance();
  }, [user]);

  useEffect(() => {
    // Prefer Ritz when balance is enough; otherwise default to online pay
    if (user && currentBalance >= totalPrice && totalPrice > 0) {
      setPaymentMethod('RITZ_TOKEN');
    } else {
      setPaymentMethod('RAZORPAY');
    }
  }, [currentBalance, totalPrice, user]);

  const fetchBalance = async () => {
    if (!user) return;
    try {
      const response = await fetch(`${getApiBaseUrl()}/api/wallet/balance/${user.id}`, {
        headers: authHeaders()
      });
      const data = await response.json();
      setCurrentBalance(data.balance || 0);
    } catch (error) {
      console.error('Error fetching balance:', error);
    }
  };

  const isInsufficient = currentBalance < totalPrice;
  const canPayWithRitz = !isInsufficient && totalPrice > 0;

  const buildOrderItems = () =>
    cart.map(item => ({
      productId: Number(item.id),
      productName: item.isParcel ? `${item.name} (Parcel)` : item.name,
      price: item.price + (item.isParcel ? 5 : 0),
      quantity: item.quantity,
      stallId: item.stallId ? Number(item.stallId) : null,
      stallName: item.stallName || null
    }));

  const goToSuccess = (orderNumber: string, displayOrderId: string) => {
    clearCart();
    navigate('/success', {
      state: {
        orderNumber,
        displayOrderId,
        status: 'PAID',
        paymentMethod: paymentMethod
      }
    });
  };

  const handleRitzOrder = async () => {
    if (!user) return;
    if (isInsufficient) {
      setStatusMessage('Insufficient Ritz Tokens. Please top up or pay online.');
      return;
    }

    const orderData = {
      userId: user.id,
      totalAmount: totalPrice,
      paymentMethod: 'RITZ_TOKEN',
      orderType: 'MY_ORDER',
      items: buildOrderItems(),
      user: { id: user.id }
    };

    const response = await fetch(`${getApiBaseUrl()}/api/orders`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(orderData),
    });

    const data = await response.json();
    if (data.success) {
      await refreshData();
      goToSuccess(data.orderNumber, data.displayOrderId);
    } else if (data.errorType === 'STOCK_ERROR') {
      setStockConflicts(data.conflicts || []);
      setShowConflictModal(true);
      await refreshData(true);
    } else if (data.errorType === 'TOKEN_ERROR') {
      setStatusMessage(data.message || 'Insufficient Tokens');
      fetchBalance();
    } else {
      setStatusMessage(data.message || 'Failed to place order');
    }
  };

  const handleRazorpayOrder = async () => {
    if (!user) return;

    setStatusMessage('Opening secure payment…');

    try {
      const result = await payAndVerify({
        purpose: 'ORDER',
        order: {
          userId: user.id,
          totalAmount: totalPrice,
          orderType: 'MY_ORDER',
          items: buildOrderItems()
        }
      });

      if (result.type === 'ORDER' && result.orderNumber) {
        await refreshData();
        // Only show QR after backend confirms payment + order placement
        goToSuccess(result.orderNumber, result.displayOrderId || '000');
        return;
      }

      if (result.type === 'WALLET_CREDIT_FALLBACK') {
        await refreshData();
        setStatusMessage(
          result.message ||
            'Payment received, but items became unavailable. Amount credited to your Ritz wallet.'
        );
        fetchBalance();
        return;
      }

      setStatusMessage(result.message || 'Payment completed but order was not confirmed. Contact support with your payment ID.');
    } catch (err: any) {
      if (err?.errorType === 'STOCK_ERROR') {
        setStockConflicts(err.conflicts || []);
        setShowConflictModal(true);
        await refreshData(true);
        return;
      }
      if (err?.message === 'Payment cancelled') {
        setStatusMessage('Payment was cancelled. Your order was not placed.');
        return;
      }
      setStatusMessage(err?.message || 'Payment failed. Please try again.');
    }
  };

  const handlePlaceOrder = async () => {
    if (!user) return;
    if (cart.length === 0) {
      setStatusMessage('Your cart is empty.');
      return;
    }
    if (paymentMethod === 'RITZ_TOKEN' && isInsufficient) {
      setStatusMessage('Insufficient Ritz Tokens. Switch to online payment or top up.');
      return;
    }

    setIsProcessing(true);
    setStatusMessage(null);

    try {
      if (paymentMethod === 'RITZ_TOKEN') {
        await handleRitzOrder();
      } else {
        await handleRazorpayOrder();
      }
    } catch (error) {
      console.error('Order error:', error);
      setStatusMessage('Error connecting to server. Please try again.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRemoveConflictItem = (productId: number) => {
    removeFromCart(productId.toString());
    const remaining = stockConflicts.filter(c => c.productId !== productId);
    setStockConflicts(remaining);
    if (remaining.length === 0) setShowConflictModal(false);
  };

  const handleAdjustConflictQuantity = (productId: number, newQty: number) => {
    const item = cart.find(i => i.id === productId.toString());
    if (item) {
      const delta = newQty - item.quantity;
      updateQuantity(productId.toString(), delta);
    }
    const remaining = stockConflicts.filter(c => c.productId !== productId);
    setStockConflicts(remaining);
    if (remaining.length === 0) setShowConflictModal(false);
  };

  const payLabel = () => {
    if (isProcessing) return <div className="loading-spinner-small" />;
    if (paymentMethod === 'RITZ_TOKEN') {
      if (isInsufficient) return 'Insufficient Tokens';
      return `Pay 🅡${totalPrice.toLocaleString()} & Place Order`;
    }
    return `Pay ₹${totalPrice.toLocaleString()} Online`;
  };

  return (
    <div className="container checkout-page">
      <Header title="Checkout" showCart={false} />
      
      <main className="safe-area-bottom">
        <section className="checkout-section">
          <div className="section-header">
            <h2 className="section-title">Payment Method</h2>
            <p className="section-subtitle">Pay online with UPI / cards, or use Ritz Tokens</p>
          </div>
          
          <div className="payment-options">
            {/* Razorpay */}
            <div
              className={`payment-card ${paymentMethod === 'RAZORPAY' ? 'selected' : ''}`}
              onClick={() => setPaymentMethod('RAZORPAY')}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && setPaymentMethod('RAZORPAY')}
            >
              <div className="payment-icon" style={{ background: 'rgba(0, 184, 148, 0.12)', color: '#00B894' }}>
                <CreditCard size={22} />
              </div>
              <div className="payment-info">
                <div className="payment-name-row">
                  <span className="payment-name">Pay Online (Razorpay)</span>
                  <span className="status-badge-premium" style={{ background: '#00B894', color: '#fff' }}>
                    UPI / Card
                  </span>
                </div>
                <div className="wallet-balance-info">
                  <span>Secure payment · Order &amp; QR only after success</span>
                </div>
              </div>
              {paymentMethod === 'RAZORPAY' && (
                <div className="selection-radio">
                  <div className="radio-inner" />
                </div>
              )}
            </div>

            {/* Ritz Tokens */}
            <div
              className={`payment-card ritz-payment-card ${
                paymentMethod === 'RITZ_TOKEN' ? 'selected' : ''
              } ${isInsufficient ? 'insufficient-state' : ''}`}
              onClick={() => canPayWithRitz && setPaymentMethod('RITZ_TOKEN')}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && canPayWithRitz && setPaymentMethod('RITZ_TOKEN')}
              style={{ cursor: canPayWithRitz ? 'pointer' : 'default' }}
            >
              <div className="payment-icon ritz-token-avatar">
                <img src={tokenImage} alt="Ritz Token" className="token-image-main" />
              </div>
              <div className="payment-info">
                <div className="payment-name-row">
                  <span className="payment-name">Pay with Ritz Tokens</span>
                  {isInsufficient && (
                    <motion.span 
                      initial={{ scale: 0.9, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      className="status-badge-premium error"
                    >
                      Insufficient
                    </motion.span>
                  )}
                </div>
                <div className="wallet-balance-info">
                  <Wallet size={14} className={isInsufficient ? 'text-rose-400' : ''} />
                  <span>Your Balance: </span>
                  <span className={`balance-val ${isInsufficient ? 'insufficient-val' : ''}`}>
                    🅡{currentBalance.toLocaleString()}
                  </span>
                </div>
              </div>
              {paymentMethod === 'RITZ_TOKEN' && !isInsufficient && (
                <div className="selection-radio">
                  <div className="radio-inner" />
                </div>
              )}
            </div>

            {isInsufficient && (
              <motion.button 
                className="add-tokens-checkout-btn"
                onClick={() => navigate('/topup')}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
              >
                <div className="btn-content">
                  <PlusCircle size={20} />
                  <span>Top up Ritz Tokens</span>
                </div>
                <ChevronRight size={18} />
              </motion.button>
            )}
          </div>

          <div className="payment-security-note">
            <ShieldCheck size={14} />
            <span>
              {paymentMethod === 'RAZORPAY'
                ? 'Secured by Razorpay. Order is placed only after payment succeeds.'
                : 'Secured by Ritz Token Protocol. 1 Token = 🅡1.00'}
            </span>
          </div>
        </section>

        <div className="checkout-summary-container-desktop">
          <div className="order-summary-mini">
            <div className="summary-row">
              <span>{paymentMethod === 'RAZORPAY' ? 'Amount payable' : 'Tokens to be deducted'}</span>
              <span className="summary-price ritz-text">
                {paymentMethod === 'RAZORPAY' ? '₹' : '🅡'}{totalPrice.toLocaleString()}
              </span>
            </div>
            <p className="tax-info">Inclusive of applicable item prices · No extra platform fee</p>
          </div>

          {statusMessage && (
            <motion.div
              className="insufficient-warning-premium"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              style={{ margin: '0 16px 12px' }}
            >
              <div className="warning-icon-wrapper">
                <AlertCircle size={18} />
              </div>
              <div className="warning-content">
                <p className="warning-instruction" style={{ margin: 0 }}>{statusMessage}</p>
              </div>
            </motion.div>
          )}

          {isInsufficient && paymentMethod === 'RITZ_TOKEN' && (
            <motion.div 
              className="insufficient-warning-premium"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
            >
              <div className="warning-icon-wrapper token-warning-visual">
                <img src={tokenImage} alt="" className="token-image-mini" />
                <div className="warning-icon-overlay">
                  <AlertCircle size={16} />
                </div>
              </div>
              <div className="warning-content">
                <div className="shortfall-amount">
                  Short by <span className="highlight">🅡{(totalPrice - currentBalance).toLocaleString()}</span>
                </div>
                <p className="warning-instruction">Top up tokens, or pay online with Razorpay instead.</p>
              </div>
            </motion.div>
          )}

          <div className="desktop-checkout-action">
            <button 
              className="place-order-button ritz-order-btn"
              onClick={handlePlaceOrder}
              disabled={isProcessing || cart.length === 0 || (paymentMethod === 'RITZ_TOKEN' && isInsufficient)}
            >
              {payLabel()}
            </button>
          </div>
        </div>
      </main>

      <div className="checkout-footer">
        <button 
          className="place-order-button ritz-order-btn"
          onClick={handlePlaceOrder}
          disabled={isProcessing || cart.length === 0 || (paymentMethod === 'RITZ_TOKEN' && isInsufficient)}
        >
          {payLabel()}
        </button>
      </div>

      <AnimatePresence>
        {showConflictModal && (
          <StockConflictModal 
            conflicts={stockConflicts}
            onRemoveItem={handleRemoveConflictItem}
            onAdjustQuantity={handleAdjustConflictQuantity}
            onClose={() => navigate('/cart')}
          />
        )}
      </AnimatePresence>
    </div>
  );
};

export default CheckoutScreen;
