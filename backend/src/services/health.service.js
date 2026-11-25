// Services hold the business logic and know nothing about HTTP.
export function getHealth() {
  return {
    status: 'ok',
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  };
}
