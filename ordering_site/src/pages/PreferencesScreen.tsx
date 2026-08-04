import React from 'react';
import Header from '../components/Header';
import BottomNav from '../components/BottomNav';
import { useTheme } from '../contexts/ThemeContext';
import { Moon, Sun, Globe, ChevronRight } from 'lucide-react';

const PreferencesScreen: React.FC = () => {
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="container preferences-page">
      <Header title="Preferences" showCart={false} />
      <main className="safe-area-bottom">
        <div style={{ padding: '20px' }}>
          <div 
            className="preference-item" 
            onClick={toggleTheme} 
            style={{ 
              display: 'flex', 
              justifyContent: 'space-between', 
              alignItems: 'center', 
              padding: '16px', 
              backgroundColor: 'var(--surface)', 
              borderRadius: '12px', 
              marginBottom: '16px', 
              cursor: 'pointer', 
              boxShadow: 'var(--shadow)' 
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              {theme === 'dark' ? <Moon size={20} color="var(--primary)" /> : <Sun size={20} color="var(--primary)" />}
              <div>
                <div style={{ fontWeight: 600, color: 'var(--text-dark)' }}>Dark Mode</div>
                <div style={{ fontSize: '0.85rem', color: 'var(--text-light)' }}>
                  {theme === 'dark' ? 'Enabled' : 'Disabled'}
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center' }}>
              <span style={{ fontSize: '0.9rem', color: 'var(--text-light)', marginRight: '8px' }}>
                {theme === 'dark' ? 'On' : 'Off'}
              </span>
              <ChevronRight size={18} color="var(--text-light)" />
            </div>
          </div>

          <div 
            className="preference-item" 
            style={{ 
              display: 'flex', 
              justifyContent: 'space-between', 
              alignItems: 'center', 
              padding: '16px', 
              backgroundColor: 'var(--surface)', 
              borderRadius: '12px', 
              marginBottom: '16px', 
              boxShadow: 'var(--shadow)' 
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <Globe size={20} color="var(--primary)" />
              <div>
                <div style={{ fontWeight: 600, color: 'var(--text-dark)' }}>Language</div>
                <div style={{ fontSize: '0.85rem', color: 'var(--text-light)' }}>Change application language</div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center' }}>
              <span style={{ fontSize: '0.9rem', color: 'var(--text-light)', marginRight: '8px' }}>English</span>
              <ChevronRight size={18} color="var(--text-light)" />
            </div>
          </div>
        </div>
      </main>
      <BottomNav />
    </div>
  );
};

export default PreferencesScreen;
