import React from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Home } from 'lucide-react';

const NotFoundScreen: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="container" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', padding: '20px', textAlign: 'center' }}>
      <div style={{ width: '80px', height: '80px', borderRadius: '50%', backgroundColor: 'var(--primary-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--primary)', marginBottom: '24px' }}>
        <AlertTriangle size={40} />
      </div>
      
      <h1 style={{ fontSize: '2rem', fontWeight: 900, color: 'var(--text-dark)', marginBottom: '12px' }}>
        Page Not Found
      </h1>
      
      <p style={{ color: 'var(--text-light)', fontSize: '0.95rem', maxWidth: '320px', marginBottom: '32px' }}>
        The page you are looking for doesn't exist or has been moved to another URL.
      </p>
      
      <button
        onClick={() => navigate('/')}
        style={{
          backgroundColor: 'var(--primary)',
          color: '#ffffff',
          padding: '12px 24px',
          borderRadius: '12px',
          fontWeight: 700,
          fontSize: '0.95rem',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          border: 'none',
          cursor: 'pointer',
          boxShadow: '0 4px 12px rgba(35, 22, 81, 0.15)'
        }}
      >
        <Home size={18} />
        <span>Go to Home</span>
      </button>
    </div>
  );
};

export default NotFoundScreen;
