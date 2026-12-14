import React from 'react';
import { InvestigationProvider, useInvestigation } from './context/InvestigationContext';
import { OnboardingProvider } from './context/OnboardingContext';
import { AppShell } from './components/layout/AppShell';

const AppWithOnboarding: React.FC = () => {
  const { navigate } = useInvestigation();
  return (
    <OnboardingProvider onNavigate={navigate}>
      <AppShell />
    </OnboardingProvider>
  );
};

export const App: React.FC = () => (
  <InvestigationProvider>
    <AppWithOnboarding />
  </InvestigationProvider>
);

export default App;
