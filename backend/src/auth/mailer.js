// Email sending is not built yet. In development we print the link in the
// terminal so you can click it. In production we never print tokens.
export function createMailer({
  env = process.env.NODE_ENV,
  baseUrl = 'http://localhost:3000',
} = {}) {
  return {
    async sendVerificationEmail({ to, token }) {
      if (env === 'production') {
        console.warn(
          'No email provider configured: verification email not sent',
        );
        return;
      }
      console.log(`[dev email] To: ${to}`);
      console.log(`[dev email] Verify: ${baseUrl}/verify-email?token=${token}`);
    },
  };
}
