import express from 'express';
import authRoutes from './auth.js';
import patientRoutes from './patients.js';
import medicalHistoryRoutes from './medicalHistory.js';
import appointmentRoutes from './appointments.js';

const router = express.Router();

// Mount routes
router.use('/auth', authRoutes);
router.use('/patients', patientRoutes);
router.use('/medical-history', medicalHistoryRoutes);
router.use('/appointments', appointmentRoutes);

// Health check
router.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

export default router;
