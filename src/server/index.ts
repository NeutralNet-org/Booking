import { app } from './app';
import dotenv from 'dotenv';

dotenv.config();

const PORT = Number(process.env.PORT || 5000);

app.listen(PORT, () => {
  console.log(
    `🚀 Have Your Business Online™ BWC API Server running on http://localhost:${PORT}`
  );
});
