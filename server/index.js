import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import { config, isSarvamConfigured } from './config.js';
import apiRouter from './routes/api.js';

const app = express();

app.use(cors());
app.use(express.json({ limit: '2mb' }));

app.use('/api', apiRouter);

const distDir = path.join(config.rootDir, 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(config.port, () => {
  console.log(
    `SkillSaathi API listening on http://localhost:${config.port} (Sarvam mode: ${
      isSarvamConfigured() ? 'LIVE' : 'DEMO — set SARVAM_API_KEY in .env'
    })`
  );
});
