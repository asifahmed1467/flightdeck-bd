/** Node (Vitest) setup: `server.listen()`, `server.resetHandlers()`, `server.close()`. */
import { setupServer } from 'msw/node';

import { handlers } from './handlers';

export const server = setupServer(...handlers);
export { DEMO_USER, LOGIN_ATTEMPT_LIMIT, mockControls, RATE_LIMITED_EMAIL, type MockScenario } from './db';
