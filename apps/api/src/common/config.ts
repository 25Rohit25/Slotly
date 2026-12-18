export function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required`);
  return value;
}

export function validateEnvironment(): void {
  requiredEnv('DATABASE_URL');
  const accessSecret = requiredEnv('JWT_SECRET');
  const refreshSecret = requiredEnv('JWT_REFRESH_SECRET');
  for (const [name, value] of [['JWT_SECRET', accessSecret], ['JWT_REFRESH_SECRET', refreshSecret]] as const) {
    if (value.length < 32) throw new Error(`${name} must be at least 32 characters`);
  }
  if (accessSecret === refreshSecret) {
    throw new Error('JWT_SECRET and JWT_REFRESH_SECRET must be different');
  }
}
