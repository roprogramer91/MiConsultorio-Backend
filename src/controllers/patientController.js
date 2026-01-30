import prisma from '../config/database.js';

/**
 * Get all patients for the authenticated user with optional filters
 */
export const getPatients = async (req, res) => {
  try {
    const userId = req.user.id;
    const { search, dni, minAge, maxAge, chronicIllness } = req.query;

    const where = { userId };

    // Build filter conditions
    if (search) {
      where.OR = [
        { firstName: { contains: search, mode: 'insensitive' } },
        { lastName: { contains: search, mode: 'insensitive' } }
      ];
    }

    if (dni) {
      where.dni = { contains: dni };
    }

    if (minAge || maxAge) {
      where.age = {};
      if (minAge) where.age.gte = parseInt(minAge);
      if (maxAge) where.age.lte = parseInt(maxAge);
    }

    if (chronicIllness) {
      where.chronicIllness = { contains: chronicIllness, mode: 'insensitive' };
    }

    const patients = await prisma.patient.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        dni: true,
        age: true,
        chronicIllness: true,
        createdAt: true,
        updatedAt: true
      }
    });

    res.json(patients);
  } catch (error) {
    console.error('Get patients error:', error);
    res.status(500).json({ error: 'Failed to retrieve patients' });
  }
};

/**
 * Get single patient by ID with medical history
 */
export const getPatientById = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    const patient = await prisma.patient.findFirst({
      where: { id, userId },
      include: {
        medicalHistory: {
          orderBy: { date: 'desc' }
        },
        appointments: {
          where: { dateTime: { gte: new Date() } },
          orderBy: { dateTime: 'asc' },
          take: 5
        }
      }
    });

    if (!patient) {
      return res.status(404).json({ error: 'Patient not found' });
    }

    res.json(patient);
  } catch (error) {
    console.error('Get patient error:', error);
    res.status(500).json({ error: 'Failed to retrieve patient' });
  }
};

/**
 * Create new patient
 */
export const createPatient = async (req, res) => {
  try {
    const userId = req.user.id;
    const { firstName, lastName, dni, age, chronicIllness, medicalBackground } = req.body;

    // Validation
    if (!firstName || !lastName || !dni || !age) {
      return res.status(400).json({ error: 'First name, last name, DNI, and age are required' });
    }

    // Check for duplicate DNI
    const existingPatient = await prisma.patient.findUnique({ where: { dni } });
    if (existingPatient) {
      return res.status(400).json({ error: 'Patient with this DNI already exists' });
    }

    const patient = await prisma.patient.create({
      data: {
        firstName,
        lastName,
        dni,
        age: parseInt(age),
        chronicIllness,
        medicalBackground,
        userId
      }
    });

    res.status(201).json(patient);
  } catch (error) {
    console.error('Create patient error:', error);
    res.status(500).json({ error: 'Failed to create patient' });
  }
};

/**
 * Update patient
 */
export const updatePatient = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;
    const { firstName, lastName, dni, age, chronicIllness, medicalBackground } = req.body;

    // Verify patient belongs to user
    const existingPatient = await prisma.patient.findFirst({
      where: { id, userId }
    });

    if (!existingPatient) {
      return res.status(404).json({ error: 'Patient not found' });
    }

    // If DNI is being changed, check for duplicates
    if (dni && dni !== existingPatient.dni) {
      const duplicateDNI = await prisma.patient.findUnique({ where: { dni } });
      if (duplicateDNI) {
        return res.status(400).json({ error: 'Patient with this DNI already exists' });
      }
    }

    const patient = await prisma.patient.update({
      where: { id },
      data: {
        firstName,
        lastName,
        dni,
        age: age ? parseInt(age) : undefined,
        chronicIllness,
        medicalBackground
      }
    });

    res.json(patient);
  } catch (error) {
    console.error('Update patient error:', error);
    res.status(500).json({ error: 'Failed to update patient' });
  }
};

/**
 * Delete patient (soft delete recommended in production)
 */
export const deletePatient = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    // Verify patient belongs to user
    const patient = await prisma.patient.findFirst({
      where: { id, userId }
    });

    if (!patient) {
      return res.status(404).json({ error: 'Patient not found' });
    }

    // Hard delete (cascade will remove related records)
    await prisma.patient.delete({ where: { id } });

    res.json({ message: 'Patient deleted successfully' });
  } catch (error) {
    console.error('Delete patient error:', error);
    res.status(500).json({ error: 'Failed to delete patient' });
  }
};
