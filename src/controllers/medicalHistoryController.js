import prisma from '../config/database.js';

/**
 * Get medical history for a patient
 */
export const getPatientHistory = async (req, res) => {
  try {
    const { patientId } = req.params;
    const userId = req.user.id;

    // Verify patient belongs to user
    const patient = await prisma.patient.findFirst({
      where: { id: patientId, userId }
    });

    if (!patient) {
      return res.status(404).json({ error: 'Patient not found' });
    }

    const history = await prisma.medicalHistory.findMany({
      where: { patientId },
      orderBy: { date: 'desc' }
    });

    res.json(history);
  } catch (error) {
    console.error('Get medical history error:', error);
    res.status(500).json({ error: 'Failed to retrieve medical history' });
  }
};

/**
 * Add medical record to patient history
 */
export const addMedicalRecord = async (req, res) => {
  try {
    const { patientId } = req.params;
    const userId = req.user.id;
    const { diagnosis, treatment, notes, date } = req.body;

    if (!diagnosis) {
      return res.status(400).json({ error: 'Diagnosis is required' });
    }

    // Verify patient belongs to user
    const patient = await prisma.patient.findFirst({
      where: { id: patientId, userId }
    });

    if (!patient) {
      return res.status(404).json({ error: 'Patient not found' });
    }

    const record = await prisma.medicalHistory.create({
      data: {
        patientId,
        diagnosis,
        treatment,
        notes,
        date: date ? new Date(date) : new Date()
      }
    });

    res.status(201).json(record);
  } catch (error) {
    console.error('Add medical record error:', error);
    res.status(500).json({ error: 'Failed to add medical record' });
  }
};

/**
 * Update medical record
 */
export const updateMedicalRecord = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;
    const { diagnosis, treatment, notes, date } = req.body;

    // Verify record belongs to user's patient
    const record = await prisma.medicalHistory.findFirst({
      where: { 
        id,
        patient: { userId }
      }
    });

    if (!record) {
      return res.status(404).json({ error: 'Medical record not found' });
    }

    const updated = await prisma.medicalHistory.update({
      where: { id },
      data: {
        diagnosis,
        treatment,
        notes,
        date: date ? new Date(date) : undefined
      }
    });

    res.json(updated);
  } catch (error) {
    console.error('Update medical record error:', error);
    res.status(500).json({ error: 'Failed to update medical record' });
  }
};

/**
 * Delete medical record
 */
export const deleteMedicalRecord = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    // Verify record belongs to user's patient
    const record = await prisma.medicalHistory.findFirst({
      where: { 
        id,
        patient: { userId }
      }
    });

    if (!record) {
      return res.status(404).json({ error: 'Medical record not found' });
    }

    await prisma.medicalHistory.delete({ where: { id } });

    res.json({ message: 'Medical record deleted successfully' });
  } catch (error) {
    console.error('Delete medical record error:', error);
    res.status(500).json({ error: 'Failed to delete medical record' });
  }
};
