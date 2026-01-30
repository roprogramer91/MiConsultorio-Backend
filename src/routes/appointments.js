import express from 'express';
import {
  getAppointments,
  getUpcomingAppointment,
  getCalendarData,
  createAppointment,
  updateAppointment,
  updatePaymentStatus,
  deleteAppointment,
  getRevenue
} from '../controllers/appointmentController.js';
import { authenticateToken } from '../middleware/auth.js';

const router = express.Router();

// All appointment routes require authentication
router.use(authenticateToken);

router.get('/', getAppointments);
router.get('/upcoming', getUpcomingAppointment);
router.get('/calendar/:month/:year', getCalendarData);
router.get('/revenue', getRevenue);
router.post('/', createAppointment);
router.put('/:id', updateAppointment);
router.put('/:id/payment', updatePaymentStatus);
router.delete('/:id', deleteAppointment);

export default router;
