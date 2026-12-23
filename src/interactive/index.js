import { exposePortfolioMotion, initHeroKpiCounters, initAccountingScrollReveal } from './motion';
import { mountAccountingLab } from './accountingLab';

function boot() {
  exposePortfolioMotion();
  initHeroKpiCounters();
  const labRoot = document.getElementById('accounting-lab-root');
  if (labRoot) {
    mountAccountingLab(labRoot);
    initAccountingScrollReveal(labRoot);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
