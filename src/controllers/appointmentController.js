import prisma from '../config/database.js';
import { scheduleAppointmentNotifications, cancelAppointmentNotifications } from '../services/notificationService.js';

/**
 * Get appointments with filters
 */
export const getAppointments = async (req, res) => {
  try {
    const userId = req.user.id;
    const { startDate, endDate, patientId, status, paymentStatus } = req.query;

    const where = {
      userId
    };

    // Date range filter
    if (startDate || endDate) {
      where.dateTime = {};
      if (startDate) where.dateTime.gte = new Date(startDate);
      if (endDate) where.dateTime.lte = new Date(endDate);
    }

    if (patientId) {
      where.patientId = patientId;
    }

    if (status) {
      where.status = status;
    }

    if (paymentStatus) {
      where.paymentStatus = paymentStatus;
    }

    const appointments = await prisma.appointment.findMany({
      where,
      include: {
        patient: {
          select: {
            firstName: true,
            lastName: true,
            dni: true
          }
        }
      },
      orderBy: { dateTime: 'asc' }
    });

    res.json(appointments);
  } catch (error) {
    console.error('Get appointments error:', error);
    res.status(500).json({ error: 'Failed to retrieve appointments' });
  }
};

/**
 * Get next upcoming appointment
 */
export const getUpcomingAppointment = async (req, res) => {
  try {
    const userId = req.user.id;

    const appointment = await prisma.appointment.findFirst({
      where: {
        userId,
        dateTime: { gte: new Date() },
        status: 'SCHEDULED'
      },
      include: {
        patient: {
          select: {
            firstName: true,
            lastName: true,
            dni: true,
            chronicIllness: true
          }
        }
      },
      orderBy: { dateTime: 'asc' }
    });

    if (!appointment) {
      return res.json(null);
    }

    res.json(appointment);
  } catch (error) {
    console.error('Get upcoming appointment error:', error);
    res.status(500).json({ error: 'Failed to retrieve upcoming appointment' });
  }
};

/**
 * Get calendar data for a specific month
 */
export const getCalendarData = async (req, res) => {
  try {
    const { month, year } = req.params;
    const userId = req.user.id;

    // Calculate start and end of month
    const startDate = new Date(parseInt(year), parseInt(month) - 1, 1);
    const endDate = new Date(parseInt(year), parseInt(month), 0, 23, 59, 59);

    const appointments = await prisma.appointment.findMany({
      where: {
        userId,
        dateTime: {
          gte: startDate,
          lte: endDate
        }
      },
      include: {
        patient: {
          select: {
            firstName: true,
            lastName: true
          }
        }
      },
      orderBy: { dateTime: 'asc' }
    });

    // Group appointments by day
    const calendarData = {};
    appointments.forEach(apt => {
      const day = apt.dateTime.getDate();
      if (!calendarData[day]) {
        calendarData[day] = [];
      }
      calendarData[day].push(apt);
    });

    res.json(calendarData);
  } catch (error) {
    console.error('Get calendar data error:', error);
    res.status(500).json({ error: 'Failed to retrieve calendar data' });
  }
};

/**
 * Create appointment
 */
export const createAppointment = async (req, res) => {
  try {
    const userId = req.user.id;
    const { patientId, dateTime, notes, price } = req.body;

    if (!patientId || !dateTime) {
      return res.status(400).json({ error: 'Patient and date/time are required' });
    }

    // Verify patient belongs to user
    const patient = await prisma.patient.findFirst({
      where: { id: patientId, userId }
    });

    if (!patient) {
      return res.status(404).json({ error: 'Patient not found' });
    }

    const appointment = await prisma.appointment.create({
      data: {
        patientId,
        userId,
        dateTime: new Date(dateTime),
        notes,
        price: price ? parseFloat(price) : null,
        status: 'SCHEDULED',
        paymentStatus: 'PENDING'
      },
      include: {
        patient: true
      }
    });

    // Schedule push notifications
    try {
      await scheduleAppointmentNotifications(appointment, userId);
    } catch (notifError) {
      console.error('Failed to schedule notifications:', notifError);
      // Don't fail the appointment creation if notifications fail
    }

    res.status(201).json(appointment);
  } catch (error) {
    console.error('Create appointment error:', error);
    res.status(500).json({ error: 'Failed to create appointment' });
  }
};

/**
 * Update appointment
 */
export const updateAppointment = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;
    const { dateTime, notes, price, status } = req.body;

    // Verify appointment belongs to user
    const existingAppointment = await prisma.appointment.findFirst({
      where: { id, userId },
      include: { patient: true }
    });

    if (!existingAppointment) {
      return res.status(404).json({ error: 'Appointment not found' });
    }

    const appointment = await prisma.appointment.update({
      where: { id },
      data: {
        dateTime: dateTime ? new Date(dateTime) : undefined,
        notes,
        price: price ? parseFloat(price) : undefined,
        status
      },
      include: {
        patient: true
      }
    });

    // If date/time changed, reschedule notifications
    if (dateTime && dateTime !== existingAppointment.dateTime.toISOString()) {
      try {
        await cancelAppointmentNotifications(id);
        await scheduleAppointmentNotifications(appointment, userId);
      } catch (notifError) {
        console.error('Failed to reschedule notifications:', notifError);
      }
    }

    res.json(appointment);
  } catch (error) {
    console.error('Update appointment error:', error);
    res.status(500).json({ error: 'Failed to update appointment' });
  }
};

/**
 * Update payment status
 */
export const updatePaymentStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;
    const { paymentStatus, price } = req.body;

    const appointment = await prisma.appointment.findFirst({
      where: { id, userId }
    });

    if (!appointment) {
      return res.status(404).json({ error: 'Appointment not found' });
    }

    const updated = await prisma.appointment.update({
      where: { id },
      data: {
        paymentStatus,
        price: price ? parseFloat(price) : undefined
      },
      include: {
        patient: true
      }
    });

    res.json(updated);
  } catch (error) {
    console.error('Update payment status error:', error);
    res.status(500).json({ error: 'Failed to update payment status' });
  }
};

/**
 * Delete/Cancel appointment
 */
export const deleteAppointment = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    const appointment = await prisma.appointment.findFirst({
      where: { id, userId }
    });

    if (!appointment) {
      return res.status(404).json({ error: 'Appointment not found' });
    }

    // Cancel notifications
    try {
      await cancelAppointmentNotifications(id);
    } catch (notifError) {
      console.error('Failed to cancel notifications:', notifError);
    }

    await prisma.appointment.delete({ where: { id } });

    res.json({ message: 'Appointment cancelled successfully' });
  } catch (error) {
    console.error('Delete appointment error:', error);
    res.status(500).json({ error: 'Failed to cancel appointment' });
  }
};

/**
 * Get revenue statistics
 */
export const getRevenue = async (req, res) => {
  try {
    const userId = req.user.id;
    const { startDate, endDate } = req.query;

    const where = { userId };

    if (startDate || endDate) {
      where.dateTime = {};
      if (startDate) where.dateTime.gte = new Date(startDate);
      if (endDate) where.dateTime.lte = new Date(endDate);
    }

    const appointments = await prisma.appointment.findMany({
      where,
      select: {
        id: true,
        dateTime: true,
        price: true,
        paymentStatus: true,
        patient: {
          select: {
            firstName: true,
            lastName: true
          }
        }
      }
    });

    const totalPaid = appointments
      .filter(apt => apt.paymentStatus === 'PAID' && apt.price)
      .reduce((sum, apt) => sum + apt.price, 0);

    const totalPending = appointments
      .filter(apt => apt.paymentStatus === 'PENDING' && apt.price)
      .reduce((sum, apt) => sum + apt.price, 0);

    res.json({
      totalPaid,
      totalPending,
      total: totalPaid + totalPending,
      appointments
    });
  } catch (error) {
    console.error('Get revenue error:', error);
    res.status(500).json({ error: 'Failed to retrieve revenue data' });
  }
};
