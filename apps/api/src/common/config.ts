export function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required`);
  return value;
}

export function validateEnvironment(): void {
  requiredEnv('DATABASE_URL');
  for (const name of ['JWT_SECRET', 'JWT_REFRESH_SECRET']) {
    if (requiredEnv(name).length < 32) throw new Error(`${name} must be at least 32 characters`);
  }
}
