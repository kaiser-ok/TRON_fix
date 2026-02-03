import express from 'express';
import verifyRouter from './routes/verify';

const app = express();

app.use(express.json());

// Health check
app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

// API routes
app.use('/api/v1', verifyRouter);

export default app;
