import app from './api/app';

const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

app.listen(PORT, () => {
  console.log(`TRON OCR Verify API running on port ${PORT}`);
});
