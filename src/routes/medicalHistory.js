import express from 'express';
import {
  getPatientHistory,
  addMedicalRecord,
  updateMedicalRecord,
  deleteMedicalRecord
} from '../controllers/medicalHistoryController.js';
import { authenticateToken } from '../middleware/auth.js';

const router = express.Router();

// All medical history routes require authentication
router.use(authenticateToken);

router.get('/patients/:patientId/history', getPatientHistory);
router.post('/patients/:patientId/history', addMedicalRecord);
router.put('/:id', updateMedicalRecord);
router.delete('/:id', deleteMedicalRecord);

export default router;
