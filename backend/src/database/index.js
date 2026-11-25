import config from '../config/index.js';

// Placeholder: the database choice has not been made yet.
// Once it has, create the client/pool here and export it so services
// import it from one place.
export function getDatabaseUrl() {
  return config.databaseUrl;
}
