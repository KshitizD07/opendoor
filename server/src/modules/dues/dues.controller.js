import { duesService } from './dues.service.js';
import { sendSuccess, sendCreated } from '../../utils/response.js';

class DuesController {
  async listMine(req, res, next) {
    try {
      const data = await duesService.getMyDues(req.user.id);
      return sendSuccess(res, data, 'Dues retrieved successfully');
    } catch (error) {
      next(error);
    }
  }

  async levyDue(req, res, next) {
    try {
      const data = await duesService.levyDue({
        actor: req.user,
        ...req.body,
        req,
      });
      return sendCreated(res, data, 'Due levied successfully');
    } catch (error) {
      next(error);
    }
  }

  async dispute(req, res, next) {
    try {
      const data = await duesService.disputeDue({
        id: req.params.id,
        student: req.user,
        reason: req.body.reason,
      });
      return sendSuccess(res, data, 'Dispute submitted');
    } catch (error) {
      next(error);
    }
  }

  async waive(req, res, next) {
    try {
      const data = await duesService.waiveDue({
        id: req.params.id,
        admin: req.user,
        req,
      });
      return sendSuccess(res, data, 'Due waived successfully');
    } catch (error) {
      next(error);
    }
  }

  async respondDispute(req, res, next) {
    try {
      const data = await duesService.respondDispute({
        id: req.params.id,
        actor: req.user,
        ...req.body,
        req,
      });
      return sendSuccess(res, data, 'Dispute resolved');
    } catch (error) {
      next(error);
    }
  }
}

export const duesController = new DuesController();
export { DuesController };
