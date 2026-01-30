import { Expo } from 'expo-server-sdk';
import cron from 'node-cron';
import prisma from '../config/database.js';

// Create Expo SDK client
const expo = new Expo();

/**
 * Send push notification to user
 */
export const sendPushNotification = async (userId, title, body, data = {}) => {
  try {
    // Get all push tokens for the user
    const pushTokens = await prisma.pushToken.findMany({
      where: { userId },
      select: { token: true }
    });

    if (pushTokens.length === 0) {
      console.log(`No push tokens found for user ${userId}`);
      return;
    }

    // Create messages array
    const messages = [];
    for (const { token } of pushTokens) {
      // Check if token is valid Expo push token
      if (!Expo.isExpoPushToken(token)) {
        console.error(`Invalid Expo push token: ${token}`);
        continue;
      }

      messages.push({
        to: token,
        sound: 'default',
        title,
        body,
        data
      });
    }

    if (messages.length === 0) {
      return;
    }

    // Send notifications in chunks
    const chunks = expo.chunkPushNotifications(messages);
    const tickets = [];

    for (const chunk of chunks) {
      try {
        const ticketChunk = await expo.sendPushNotificationsAsync(chunk);
        tickets.push(...ticketChunk);
      } catch (error) {
        console.error('Error sending push notification chunk:', error);
      }
    }

    // Handle receipts (optional - for production you'd want to store these)
    const receiptIds = tickets
      .filter(ticket => ticket.status === 'ok')
      .map(ticket => ticket.id);

    if (receiptIds.length > 0) {
      console.log(`Sent ${receiptIds.length} notifications successfully`);
    }

    return tickets;
  } catch (error) {
    console.error('Send push notification error:', error);
    throw error;
  }
};

/**
 * Schedule notifications for an appointment
 */
export const scheduleAppointmentNotifications = async (appointment, userId) => {
  try {
    const appointmentDate = new Date(appointment.dateTime);
    const patientName = `${appointment.patient.firstName} ${appointment.patient.lastName}`;

    // We'll store the notification scheduling in the database
    // The cron job will check for pending notifications periodically

    // 24 hours before notification
    const dayBeforeDate = new Date(appointmentDate);
    dayBeforeDate.setHours(dayBeforeDate.getHours() - 24);

    if (dayBeforeDate > new Date()) {
      await prisma.notificationLog.create({
        data: {
          appointmentId: appointment.id,
          type: 'DAY_BEFORE',
          status: 'pending',
          sentAt: dayBeforeDate
        }
      });
    }

    // 30 minutes before notification
    const halfHourBeforeDate = new Date(appointmentDate);
    halfHourBeforeDate.setMinutes(halfHourBeforeDate.getMinutes() - 30);

    if (halfHourBeforeDate > new Date()) {
      await prisma.notificationLog.create({
        data: {
          appointmentId: appointment.id,
          type: 'HALF_HOUR',
          status: 'pending',
          sentAt: halfHourBeforeDate
        }
      });
    }

    console.log(`Scheduled notifications for appointment ${appointment.id}`);
  } catch (error) {
    console.error('Schedule notifications error:', error);
    throw error;
  }
};

/**
 * Cancel notifications for an appointment
 */
export const cancelAppointmentNotifications = async (appointmentId) => {
  try {
    // Delete pending notifications
    await prisma.notificationLog.deleteMany({
      where: {
        appointmentId,
        status: 'pending'
      }
    });

    console.log(`Cancelled notifications for appointment ${appointmentId}`);
  } catch (error) {
    console.error('Cancel notifications error:', error);
    throw error;
  }
};

/**
 * Process pending notifications (called by cron job)
 */
export const processPendingNotifications = async () => {
  try {
    const now = new Date();
    const fiveMinutesAgo = new Date(now.getTime() - 5 * 60 * 1000);

    // Find notifications that should be sent (within the last 5 minutes to now)
    const pendingNotifications = await prisma.notificationLog.findMany({
      where: {
        status: 'pending',
        sentAt: {
          lte: now,
          gte: fiveMinutesAgo
        }
      },
      include: {
        appointment: {
          include: {
            patient: true
          }
        }
      }
    });

    console.log(`Found ${pendingNotifications.length} pending notifications to process`);

    for (const notification of pendingNotifications) {
      try {
        const { appointment } = notification;
        const patientName = `${appointment.patient.firstName} ${appointment.patient.lastName}`;
        const appointmentTime = new Date(appointment.dateTime).toLocaleString('es-AR', {
          dateStyle: 'medium',
          timeStyle: 'short'
        });

        let title, body;
        if (notification.type === 'DAY_BEFORE') {
          title = 'Turno mañana';
          body = `Recordatorio: ${patientName} tiene turno mañana a las ${appointmentTime}`;
        } else {
          title = 'Turno en 30 minutos';
          body = `${patientName} tiene turno en 30 minutos`;
        }

        // Send notification
        await sendPushNotification(
          appointment.userId,
          title,
          body,
          { appointmentId: appointment.id, patientId: appointment.patientId }
        );

        // Mark as sent
        await prisma.notificationLog.update({
          where: { id: notification.id },
          data: { status: 'sent', sentAt: new Date() }
        });

        console.log(`Sent ${notification.type} notification for appointment ${appointment.id}`);
      } catch (error) {
        console.error(`Failed to send notification ${notification.id}:`, error);
        
        // Mark as failed
        await prisma.notificationLog.update({
          where: { id: notification.id },
          data: {
            status: 'failed',
            errorMessage: error.message
          }
        });
      }
    }
  } catch (error) {
    console.error('Process pending notifications error:', error);
  }
};

/**
 * Start notification cron job (runs every minute)
 */
export const startNotificationCron = () => {
  // Run every minute to check for pending notifications
  cron.schedule('* * * * *', async () => {
    await processPendingNotifications();
  });

  console.log('Notification cron job started - running every minute');
};
