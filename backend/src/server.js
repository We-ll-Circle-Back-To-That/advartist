import app from './app.js';
import config from './config/index.js';

app.listen(config.port, () => {
  console.log(`Advartist API listening on port ${config.port} (${config.env})`);
});
