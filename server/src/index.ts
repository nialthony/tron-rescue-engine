import { config } from './config/index.js';
import { createApp } from './app.js';

const app = createApp();
app.listen(config.port, '0.0.0.0', () => {
  // eslint-disable-next-line no-console
  console.log(`TRON Rescue Engine API listening on http://0.0.0.0:${config.port} (${config.appEnv})`);
});