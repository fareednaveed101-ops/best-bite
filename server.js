// Vercel entrypoint. Keep the Express import here so Vercel detects this as an Express app.
import express from 'express';
import { app } from './backend/src/server.js';

// The backend module owns the actual Express app. This reference also keeps
// the direct Express import explicit for Vercel's framework detection.
void express;

export default app;
