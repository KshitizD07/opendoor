import { usersService } from './users.service.js';
import { sendSuccess } from '../../utils/response.js';

class UsersController {
  /**
   * Get authenticated user profile
   * Route: GET /api/v1/users/profile
   */
  async getProfile(req, res, next) {
    try {
      const user = await usersService.getProfile(req.user.id);
      return sendSuccess(res, { user }, 'User profile retrieved successfully');
    } catch (error) {
      next(error);
    }
  }

  /**
   * Update authenticated user profile
   * Route: PUT /api/v1/users/profile
   */
  async updateProfile(req, res, next) {
    try {
      const user = await usersService.updateProfile(req.user.id, req.body);
      return sendSuccess(res, { user }, 'User profile updated successfully');
    } catch (error) {
      next(error);
    }
  }
}

export const usersController = new UsersController();
export { UsersController };
