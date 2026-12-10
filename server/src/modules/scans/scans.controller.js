import { scansService } from './scans.service.js';
import { sendSuccess, sendCreated } from '../../utils/response.js';

class ScansController {
  async syncScans(req, res, next) {
    try {
      const items = req.body.scans || [
        {
          clientScanId: req.body.clientScanId,
          gatepassJwt: req.body.gatepassJwt,
          qrJti: req.body.qrJti,
          direction: req.body.direction,
          scannedAt: req.body.scannedAt,
          gateName: req.body.gateName || 'Main Gate',
        },
      ];
      const data = await scansService.processBatchSync({
        guard: req.user,
        deviceId: req.body.deviceId,
        items,
      });
      return sendSuccess(res, data, 'Scan batch processed');
    } catch (error) {
      next(error);
    }
  }

  async lookup(req, res, next) {
    try {
      const data = await scansService.lookupStudent(req.params.rollNumber);
      return sendSuccess(res, data, 'Student gate lookup retrieved');
    } catch (error) {
      next(error);
    }
  }

  async manualEntry(req, res, next) {
    try {
      const data = await scansService.manualEntry({
        guard: req.user,
        ...req.body,
        req,
      });
      return sendCreated(res, data, 'Manual gate entry recorded and warden notified');
    } catch (error) {
      next(error);
    }
  }

  async syncStatus(req, res, next) {
    try {
      const data = await scansService.getSyncStatus({ deviceId: req.query.deviceId });
      return sendSuccess(res, data, 'Guard sync status retrieved');
    } catch (error) {
      next(error);
    }
  }
}

export const scansController = new ScansController();
export { ScansController };
