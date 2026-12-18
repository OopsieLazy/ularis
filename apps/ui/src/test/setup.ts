import { configure } from '@testing-library/dom';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// The full app renders 365 keyboard-focusable day buttons plus axe-core scans
// in parallel test workers. Give async queries a little more headroom so a
// busy CI CPU does not turn a fast local promise into a false timeout.
configure({ asyncUtilTimeout: 4000 });

// React Testing Library does not unmount automatically without test globals,
// so register cleanup explicitly for every test file.
afterEach(() => {
  cleanup();
});
