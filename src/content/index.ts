import { createChromeBridge } from './bridge';
import { mountClearWrite } from './controller';

// Avoid duplicate initialization if injected more than once
declare global {
  interface Window {
    __CLEARWRITE_INITIALIZED__?: boolean;
  }
}

if (!window.__CLEARWRITE_INITIALIZED__) {
  window.__CLEARWRITE_INITIALIZED__ = true;
  mountClearWrite(createChromeBridge());
}
