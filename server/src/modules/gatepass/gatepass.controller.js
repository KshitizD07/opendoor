import { gatepassService } from './gatepass.service.js';
import { sendSuccess, sendCreated } from '../../utils/response.js';

class GatepassController {
  async create(req, res, next) {
    try {
      const data = await gatepassService.createGatepass({
        student: req.user,
        ...req.body,
      });
      return sendCreated(res, data, 'GatePass request submitted');
    } catch (error) {
      next(error);
    }
  }

  async listMine(req, res, next) {
    try {
      const data = await gatepassService.getMyGatepasses(req.user.id);
      return sendSuccess(res, data, 'GatePasses retrieved successfully');
    } catch (error) {
      next(error);
    }
  }

  async getQr(req, res, next) {
    try {
      const data = await gatepassService.getQrToken({
        id: req.params.id,
        user: req.user,
      });
      return sendSuccess(res, data, 'GatePass QR token generated');
    } catch (error) {
      next(error);
    }
  }

  async cancel(req, res, next) {
    try {
      const data = await gatepassService.cancelGatepass({
        id: req.params.id,
        student: req.user,
        req,
      });
      return sendSuccess(res, data, 'GatePass cancelled');
    } catch (error) {
      next(error);
    }
  }

  async getQueue(req, res, next) {
    try {
      const data = await gatepassService.getQueue({
        status: req.query.status,
        hostelId: req.query.hostelId,
      });
      return sendSuccess(res, data, 'GatePass queue retrieved');
    } catch (error) {
      next(error);
    }
  }

  async decide(req, res, next) {
    try {
      const data = await gatepassService.decideGatepass({
        id: req.params.id,
        warden: req.user,
        decision: req.body.decision,
        approvedReturnAt: req.body.approvedReturnAt,
        note: req.body.note,
        req,
      });
      return sendSuccess(res, data, `GatePass ${req.body.decision}d successfully`);
    } catch (error) {
      next(error);
    }
  }

  async requestExtension(req, res, next) {
    try {
      const data = await gatepassService.requestExtension({
        id: req.params.id,
        student: req.user,
        newReturnAt: req.body.newReturnAt,
        reason: req.body.reason,
      });
      return sendSuccess(res, data, 'Extension request submitted');
    } catch (error) {
      next(error);
    }
  }

  async decideExtension(req, res, next) {
    try {
      const data = await gatepassService.decideExtension({
        id: req.params.id,
        warden: req.user,
        decision: req.body.decision,
        newReturnAt: req.body.newReturnAt,
        note: req.body.note,
        req,
      });
      return sendSuccess(res, data, `Extension ${req.body.decision}d`);
    } catch (error) {
      next(error);
    }
  }

  async getRules(req, res, next) {
    try {
      const data = await gatepassService.getRules();
      return sendSuccess(res, data, 'GatePass rules retrieved');
    } catch (error) {
      next(error);
    }
  }

  async updateRule(req, res, next) {
    try {
      const data = await gatepassService.updateRule({
        ...req.body,
        admin: req.user,
        req,
      });
      return sendSuccess(res, data, 'GatePass rule updated');
    } catch (error) {
      next(error);
    }
  }

  async updateWardenAlertPrefs(req, res, next) {
    try {
      const data = await gatepassService.updateWardenAlertPrefs({
        warden: req.user,
        graceMinutes: req.body.graceMinutes,
        criteria: req.body.criteria,
      });
      return sendSuccess(res, data, 'Warden alert preferences updated');
    } catch (error) {
      next(error);
    }
  }
}

export const gatepassController = new GatepassController();
export { GatepassController };
