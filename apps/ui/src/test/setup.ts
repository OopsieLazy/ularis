import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// React Testing Library does not unmount automatically without test globals,
// so register cleanup explicitly for every test file.
afterEach(() => {
  cleanup();
});
