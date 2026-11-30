/**
 * Runs before every test file: tests must never see real credentials or reach real services,
 * even if the shell or an .env file provides them.
 */
import { ENV_GROUPS } from './env';

for (const group of Object.values(ENV_GROUPS)) {
  for (const key of Object.keys(group.shape)) Reflect.deleteProperty(process.env, key);
}
