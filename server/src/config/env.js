const path = require('path');
const dotenv = require('dotenv');
const { z } = require('zod');

dotenv.config({ path: path.resolve(__dirname, '../../.env'), quiet: true });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  CLIENT_URLS: z.string().default('http://localhost:5173'),
  MONGODB_URI: z.string().optional(),
  JWT_ACCESS_SECRET: z.string().min(32).optional(),
  JWT_REFRESH_SECRET: z.string().min(32).optional(),
  JWT_ACCESS_EXPIRES_IN: z.string().regex(/^\d+[smhd]$/, 'Use a duration like 15m or 7d').default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().regex(/^\d+[smhd]$/, 'Use a duration like 15m or 7d').default('7d'),
  COOKIE_DOMAIN: z.string().optional(),
  CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_API_KEY: z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional(),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  EMAIL_FROM: z.string().default('FindIt <no-reply@example.com>'),
  BREVO_API_KEY: z.string().optional(),
  MAIL_FROM: z.string().optional(),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

if (parsed.data.NODE_ENV === 'production') {
  const required = [
    'MONGODB_URI',
    'JWT_ACCESS_SECRET',
    'JWT_REFRESH_SECRET',
    'CLOUDINARY_CLOUD_NAME',
    'CLOUDINARY_API_KEY',
    'CLOUDINARY_API_SECRET',
  ];
  const missing = required.filter((key) => !parsed.data[key]);
  if (missing.length) {
    console.error(`Missing required production environment variables: ${missing.join(', ')}`);
    process.exit(1);
  }
}

if (
  parsed.data.JWT_ACCESS_SECRET &&
  parsed.data.JWT_ACCESS_SECRET === parsed.data.JWT_REFRESH_SECRET
) {
  console.error('JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be different');
  process.exit(1);
}
for (const url of parsed.data.CLIENT_URLS.split(',')
  .map((value) => value.trim())
  .filter(Boolean)) {
  try {
    const parsedUrl = new URL(url);
    if (!['http:', 'https:'].includes(parsedUrl.protocol) || parsedUrl.origin !== url)
      throw new Error();
  } catch {
    console.error('CLIENT_URLS must contain exact http(s) origins without paths');
    process.exit(1);
  }
}
function durationMs(value) {
  const amount = Number(value.slice(0, -1));
  const unit = value.at(-1);
  return amount * { s: 1000, m: 60000, h: 3600000, d: 86400000 }[unit];
}
const env = {
  ...parsed.data,
  JWT_ACCESS_EXPIRES_MS: durationMs(parsed.data.JWT_ACCESS_EXPIRES_IN),
  JWT_REFRESH_EXPIRES_MS: durationMs(parsed.data.JWT_REFRESH_EXPIRES_IN),
  clientUrls: parsed.data.CLIENT_URLS.split(',')
    .map((url) => url.trim())
    .filter(Boolean),
  isProduction: parsed.data.NODE_ENV === 'production',
};

module.exports = env;
