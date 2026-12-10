import { app } from './app';
import dotenv from 'dotenv';

dotenv.config();

const PORT = Number(process.env.PORT || 5000);
const HOST = process.env.HOST || '0.0.0.0';

app.listen(PORT, HOST, () => {
  console.log(
    `🚀 Have Your Business Online™ BWC API Server running on http://${HOST}:${PORT}`
  );
});
