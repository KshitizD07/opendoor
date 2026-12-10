import { hostelsService } from './hostels.service.js';
import { sendSuccess } from '../../utils/response.js';

class HostelsController {
  async listHostels(req, res, next) {
    try {
      const hostels = await hostelsService.listHostels();
      return sendSuccess(res, { hostels }, 'Hostels retrieved successfully');
    } catch (error) {
      next(error);
    }
  }

  async getBedsAvailability(req, res, next) {
    try {
      const payload = await hostelsService.getBedsAvailability(req.query);
      return sendSuccess(res, payload, 'Bed availability retrieved successfully');
    } catch (error) {
      next(error);
    }
  }
}

export const hostelsController = new HostelsController();
export { HostelsController };
