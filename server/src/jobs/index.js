import cron from 'node-cron';
import logger from '../utils/logger.js';
import { runLockExpiryJob } from './lockExpiry.js';
import { runVerificationSweepJob } from './verificationSweep.js';
import { runLateAlertJob } from './lateAlert.js';
import { runPaymentSweepJob } from './paymentSweep.js';
import { runQrExpiryJob } from './qrExpiry.js';
import { runPurgeJob } from './purge.js';
import { runRemindersJob } from './reminders.js';

const scheduledTasks = [];

function safeRun(name, fn) {
  return async () => {
    try {
      await fn();
    } catch (err) {
      logger.error(`Background job [${name}] failed:`, err.message);
    }
  };
}

export function startBackgroundJobs() {
  if (scheduledTasks.length > 0) return scheduledTasks;

  scheduledTasks.push(
    cron.schedule('*/30 * * * * *', safeRun('lockExpiry', runLockExpiryJob)),
    cron.schedule('0 * * * *', safeRun('verificationSweep', runVerificationSweepJob)),
    cron.schedule('* * * * *', safeRun('lateAlert', runLateAlertJob)),
    cron.schedule('*/5 * * * *', safeRun('paymentSweep', runPaymentSweepJob)),
    cron.schedule('0 * * * *', safeRun('qrExpiry', runQrExpiryJob)),
    cron.schedule('0 2 * * *', safeRun('purge', runPurgeJob)),
    cron.schedule('0 9 * * *', safeRun('reminders', runRemindersJob))
  );

  logger.info(`Started ${scheduledTasks.length} background cron jobs.`);
  return scheduledTasks;
}

export function stopBackgroundJobs() {
  while (scheduledTasks.length > 0) {
    const task = scheduledTasks.pop();
    task.stop();
  }
}

export {
  runLockExpiryJob,
  runVerificationSweepJob,
  runLateAlertJob,
  runPaymentSweepJob,
  runQrExpiryJob,
  runPurgeJob,
  runRemindersJob,
};
