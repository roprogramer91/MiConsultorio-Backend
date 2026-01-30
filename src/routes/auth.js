import express from 'express';
import {
  register,
  login,
  googleAuth,
  refreshAccessToken,
  registerPushToken,
  verifyToken,
  logout
} from '../controllers/authController.js';
import { authenticateToken } from '../middleware/auth.js';

const router = express.Router();

// Public routes
router.post('/register', register);
router.post('/login', login);
router.post('/google', googleAuth);
router.post('/refresh', refreshAccessToken);

// Protected routes
router.post('/register-push-token', authenticateToken, registerPushToken);
router.post('/verify-token', authenticateToken, verifyToken);
router.post('/logout', authenticateToken, logout);

export default router;
