const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const env = require('./config/env');
const sanitize = require('./middleware/sanitize');
const csrfProtection = require('./middleware/csrf');
const { writeLimiter } = require('./middleware/rateLimit');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const path = require('path');
const routes = require('./routes');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', env.isProduction ? 1 : false);
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        imgSrc: ["'self'", 'data:', 'blob:', 'https://res.cloudinary.com'],
      },
    },
  }),
);
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || env.clientUrls.includes(origin)) return callback(null, true);
      const error = new Error('Origin is not allowed by CORS');
      error.statusCode = 403;
      return callback(error);
    },
    credentials: true,
  }),
);
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));
app.use(cookieParser());
app.use(sanitize);
app.use(csrfProtection);
app.use('/api/v1', (req, res, next) =>
  ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) ? writeLimiter(req, res, next) : next(),
);
app.use(
  '/uploads/items',
  express.static(path.resolve(__dirname, '../uploads/items'), { fallthrough: true, maxAge: '7d' }),
  (req, res) => res.status(404).json({ success: false, message: 'Image not found' }),
);
app.use('/api/v1', routes);

if (env.isProduction) {
  const clientDist = path.resolve(__dirname, '../../client/dist');
  app.use(express.static(clientDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) return next();
    if (path.extname(req.path)) {
      return res.status(404).json({ success: false, message: 'Asset not found' });
    }
    return res.sendFile(path.join(clientDist, 'index.html'));
  });
}
app.use(notFound);
app.use(errorHandler);
module.exports = app;
